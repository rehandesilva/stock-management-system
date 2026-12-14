import { NextResponse } from 'next/server';
import { verifyIntegrationAuth } from '@/lib/integration-auth';
import {
  aggregateItems,
  executeTransactionalStockOperation,
} from '@/lib/integration-stock';

export async function POST(request: Request) {
  const authError = verifyIntegrationAuth(request);
  if (authError) return authError;

  try {
    const body = await request.json();
    const externalBillId = String(body?.externalBillId || '').trim();
    const billVersion =
      body?.billVersion !== undefined ? Number(body.billVersion) : 1;
    const operationKey = String(
      body?.operationKey || `ADJUST:${externalBillId}:v${billVersion}`
    ).trim();

    const rawAdjustments = Array.isArray(body?.adjustments)
      ? body.adjustments
      : body?.items;

    if (!Array.isArray(rawAdjustments) || rawAdjustments.length === 0) {
      return NextResponse.json(
        { error: 'adjustments array is required and cannot be empty.' },
        { status: 400 }
      );
    }

    const items = aggregateItems(rawAdjustments, 'ADJUST');
    if (items.length === 0) {
      return NextResponse.json({
        success: true,
        idempotent: false,
        externalBillId,
        operationKey,
        operationType: 'ADJUST',
        billVersion,
        movements: [],
      });
    }

    return await executeTransactionalStockOperation({
      externalBillId,
      operationKey,
      operationType: 'ADJUST',
      billVersion,
      billNumber: body?.billNumber ? String(body.billNumber).trim() : undefined,
      customerName: body?.customerName ? String(body.customerName).trim() : undefined,
      reason: body?.reason ? String(body.reason).trim() : 'BILL_EDITED',
      items,
    });
  } catch (error) {
    const err = error as { status?: number; message?: string; details?: Record<string, unknown> };
    if (err.status) {
      return NextResponse.json(
        { error: err.message, ...(err.details || {}) },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: err.message || 'Invalid request payload.' },
      { status: 400 }
    );
  }
}
