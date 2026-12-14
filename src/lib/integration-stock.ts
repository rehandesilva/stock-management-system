import crypto from 'crypto';
import mongoose from 'mongoose';
import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Variant from '@/models/Variant';
import StockTransaction from '@/models/StockTransaction';
import { handleApiError } from '@/lib/api-utils';
import { isValidObjectId } from '@/lib/integration-auth';
import { invalidateInventoryCache } from '@/lib/server-data';

export type IntegrationOperationType = 'ISSUE' | 'RETURN' | 'ADJUST';

export interface StockChangeItem {
  productId: string;
  delta: number; // positive = deduct stock, negative = restore stock
}

export interface StockOperationInput {
  externalBillId: string;
  operationKey: string;
  operationType: IntegrationOperationType;
  billVersion: number;
  billNumber?: string;
  customerName?: string;
  reason?: string;
  items: StockChangeItem[];
}

class IntegrationHttpError extends Error {
  status: number;
  details?: Record<string, unknown>;

  constructor(status: number, message: string, details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function computeRequestHash(
  externalBillId: string,
  operationType: IntegrationOperationType,
  billVersion: number,
  items: StockChangeItem[]
): string {
  const canonicalItems = [...items]
    .sort((a, b) => a.productId.localeCompare(b.productId))
    .map((i) => ({ productId: i.productId, delta: i.delta }));

  return crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        externalBillId,
        operationType,
        billVersion,
        items: canonicalItems,
      })
    )
    .digest('hex');
}

export function aggregateItems(
  rawItems: Array<{ productId?: unknown; quantity?: unknown; delta?: unknown }>,
  mode: 'ISSUE' | 'RETURN' | 'ADJUST'
): StockChangeItem[] {
  const map = new Map<string, number>();

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') {
      throw new IntegrationHttpError(400, 'Each item must be an object.');
    }
    const productId = String(raw.productId || '').trim();
    if (!isValidObjectId(productId)) {
      throw new IntegrationHttpError(400, `Invalid productId: ${productId || '(empty)'}`);
    }

    let delta: number;
    if (mode === 'ADJUST') {
      const val = Number(raw.delta);
      if (!Number.isInteger(val) || val === 0) {
        throw new IntegrationHttpError(
          400,
          `Adjustment delta for product ${productId} must be a non-zero integer.`
        );
      }
      delta = val;
    } else {
      const qty = Number(raw.quantity);
      if (!Number.isInteger(qty) || qty <= 0) {
        throw new IntegrationHttpError(
          400,
          `Quantity for product ${productId} must be a positive integer.`
        );
      }
      delta = mode === 'ISSUE' ? qty : -qty;
    }

    map.set(productId, (map.get(productId) || 0) + delta);
  }

  const aggregated: StockChangeItem[] = [];
  for (const [productId, delta] of map.entries()) {
    if (delta !== 0) {
      aggregated.push({ productId, delta });
    }
  }
  return aggregated;
}

function formatExistingMovements(txs: Array<Record<string, unknown>>) {
  return txs.map((tx) => ({
    productId: String(tx.variantId),
    movementType: tx.movementType || (tx.type === 'RETURN' ? 'RETURN' : 'SALE'),
    quantity: Number(tx.quantity),
    previousStock: Number(tx.previousStock),
    newStock: Number(tx.newStock),
  }));
}

function matchesExistingOperation(
  existingTxs: Array<Record<string, unknown>>,
  externalBillId: string,
  operationType: IntegrationOperationType,
  billVersion: number,
  requestHash: string
): boolean {
  const first = existingTxs[0];
  if (!first) return false;
  return (
    first.externalBillId === externalBillId &&
    first.operationType === operationType &&
    Number(first.billVersion) === billVersion &&
    first.requestHash === requestHash
  );
}

export async function executeTransactionalStockOperation(input: StockOperationInput) {
  try {
    await connectDB();

    const externalBillId = String(input.externalBillId || '').trim();
    const operationKey = String(input.operationKey || '').trim();
    const billVersion = Number(input.billVersion);

    if (!externalBillId) {
      return NextResponse.json({ error: 'externalBillId is required.' }, { status: 400 });
    }
    if (!operationKey) {
      return NextResponse.json({ error: 'operationKey is required.' }, { status: 400 });
    }
    if (!Number.isInteger(billVersion) || billVersion < 0) {
      return NextResponse.json(
        { error: 'billVersion must be a non-negative integer.' },
        { status: 400 }
      );
    }
    if (!Array.isArray(input.items) || input.items.length === 0) {
      return NextResponse.json(
        { error: 'At least one valid stock item is required.' },
        { status: 400 }
      );
    }

    const requestHash = computeRequestHash(
      externalBillId,
      input.operationType,
      billVersion,
      input.items
    );

    // 1. Fast-path idempotency & conflict checks
    const existingByKey = (await StockTransaction.find({
      operationKey,
    }).lean()) as unknown as Array<Record<string, unknown>>;

    if (existingByKey.length > 0) {
      if (
        !matchesExistingOperation(
          existingByKey,
          externalBillId,
          input.operationType,
          billVersion,
          requestHash
        )
      ) {
        return NextResponse.json(
          {
            error:
              'operationKey has already been used with a different payload, bill, or operation type.',
          },
          { status: 409 }
        );
      }

      return NextResponse.json({
        success: true,
        idempotent: true,
        externalBillId,
        operationKey,
        operationType: input.operationType,
        billVersion,
        movements: formatExistingMovements(existingByKey),
      });
    }

    const existingByBillOp = (await StockTransaction.find({
      referenceType: 'BILLING',
      externalBillId,
      operationType: input.operationType,
      billVersion,
    }).lean()) as unknown as Array<Record<string, unknown>>;

    if (existingByBillOp.length > 0) {
      if (
        !matchesExistingOperation(
          existingByBillOp,
          externalBillId,
          input.operationType,
          billVersion,
          requestHash
        )
      ) {
        return NextResponse.json(
          {
            error: `${input.operationType} for bill ${externalBillId} version ${billVersion} already exists with different items.`,
          },
          { status: 409 }
        );
      }

      return NextResponse.json({
        success: true,
        idempotent: true,
        externalBillId,
        operationKey,
        operationType: input.operationType,
        billVersion,
        movements: formatExistingMovements(existingByBillOp),
      });
    }

    // 2. Execute all updates inside one MongoDB transaction
    const session = await mongoose.startSession();
    const movements: Array<Record<string, unknown>> = [];
    const today = new Date().toISOString().slice(0, 10);

    try {
      session.startTransaction();

      for (const item of input.items) {
        const isDeduction = item.delta > 0;
        const absQty = Math.abs(item.delta);

        // Enforce return cap: cannot return more than net issued for this bill
        if (!isDeduction) {
          const priorTxs = await StockTransaction.find({
            referenceType: 'BILLING',
            externalBillId,
            variantId: item.productId,
          })
            .select('type movementType quantity')
            .session(session)
            .lean();

          let netIssued = 0;
          for (const tx of priorTxs) {
            if (tx.movementType === 'SALE' || tx.type === 'OUT') {
              netIssued += Number(tx.quantity || 0);
            } else if (tx.movementType === 'RETURN' || tx.type === 'RETURN') {
              netIssued -= Number(tx.quantity || 0);
            }
          }

          if (absQty > netIssued) {
            throw new IntegrationHttpError(
              409,
              `Cannot return ${absQty} unit(s) for product ${item.productId}: only ${Math.max(0, netIssued)} net issued for bill ${externalBillId}.`,
              {
                productId: item.productId,
                requestedReturn: absQty,
                netIssued: Math.max(0, netIssued),
              }
            );
          }
        }

        let updatedVariant;
        if (isDeduction) {
          updatedVariant = await Variant.findOneAndUpdate(
            {
              _id: item.productId,
              isActive: { $ne: false },
              currentStock: { $gte: absQty },
            },
            { $inc: { currentStock: -absQty } },
            { returnDocument: 'after', session }
          ).lean();

          if (!updatedVariant) {
            const existing = await Variant.findById(item.productId)
              .session(session)
              .lean();
            if (
              !existing ||
              (existing as unknown as { isActive?: boolean }).isActive === false
            ) {
              throw new IntegrationHttpError(
                404,
                `Spare part ${item.productId} not found or inactive.`,
                { productId: item.productId }
              );
            }
            throw new IntegrationHttpError(
              409,
              `Insufficient stock for ${existing.sizeName}. Available: ${existing.currentStock}, requested: ${absQty}.`,
              {
                productId: item.productId,
                name: existing.sizeName,
                sku: existing.partNumber || '',
                available: existing.currentStock,
                requested: absQty,
              }
            );
          }
        } else {
          updatedVariant = await Variant.findOneAndUpdate(
            { _id: item.productId },
            { $inc: { currentStock: absQty } },
            { returnDocument: 'after', session }
          ).lean();

          if (!updatedVariant) {
            throw new IntegrationHttpError(
              404,
              `Spare part ${item.productId} not found.`,
              { productId: item.productId }
            );
          }
        }

        const newStock = Number(updatedVariant.currentStock);
        const previousStock = isDeduction ? newStock + absQty : newStock - absQty;
        const movementType = isDeduction ? 'SALE' : 'RETURN';
        const txType = isDeduction ? 'OUT' : 'RETURN';

        await StockTransaction.create(
          [
            {
              variantId: updatedVariant._id,
              type: txType,
              movementType,
              referenceType: 'BILLING',
              referenceId: externalBillId,
              externalBillId,
              operationKey,
              operationType: input.operationType,
              billVersion,
              requestHash,
              quantity: absQty,
              previousStock,
              newStock,
              stockAdjusted: true,
              date: today,
              note:
                input.reason ||
                `Billing ${input.operationType} (${input.billNumber || externalBillId})`,
              invoiceNumber: input.billNumber || externalBillId,
              customerName: input.customerName || '',
            },
          ],
          { session }
        );

        movements.push({
          productId: String(updatedVariant._id),
          name: updatedVariant.sizeName,
          sku: updatedVariant.partNumber || '',
          brand: updatedVariant.brand || '',
          unitPrice: Number(updatedVariant.unitPrice || 0),
          movementType,
          quantity: absQty,
          previousStock,
          newStock,
        });
      }

      await session.commitTransaction();
    } catch (txError: unknown) {
      if (session.inTransaction()) {
        await session.abortTransaction();
      }

      // Handle concurrent duplicate-key race safely
      const mongoErr = txError as { code?: number };
      if (mongoErr && mongoErr.code === 11000) {
        const committed = (await StockTransaction.find({
          $or: [
            { operationKey },
            {
              referenceType: 'BILLING',
              externalBillId,
              operationType: input.operationType,
              billVersion,
            },
          ],
        }).lean()) as unknown as Array<Record<string, unknown>>;

        if (committed.length > 0) {
          if (
            !matchesExistingOperation(
              committed,
              externalBillId,
              input.operationType,
              billVersion,
              requestHash
            )
          ) {
            return NextResponse.json(
              {
                error:
                  'operationKey or bill operation already exists with a different payload.',
              },
              { status: 409 }
            );
          }

          return NextResponse.json({
            success: true,
            idempotent: true,
            externalBillId,
            operationKey,
            operationType: input.operationType,
            billVersion,
            movements: formatExistingMovements(committed),
          });
        }
      }

      throw txError;
    } finally {
      await session.endSession();
    }

    invalidateInventoryCache();

    return NextResponse.json({
      success: true,
      idempotent: false,
      externalBillId,
      operationKey,
      operationType: input.operationType,
      billVersion,
      movements,
    });
  } catch (error) {
    if (error instanceof IntegrationHttpError) {
      return NextResponse.json(
        { error: error.message, ...(error.details || {}) },
        { status: error.status }
      );
    }
    return handleApiError(error);
  }
}
