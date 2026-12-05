import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Variant from '@/models/Variant';
import StockTransaction from '@/models/StockTransaction';
import { handleApiError } from '@/lib/api-utils';
import { invalidateInventoryCache } from '@/lib/server-data';

export async function GET(request: Request) {
  try {
    await connectDB();
    const { searchParams } = new URL(request.url);
    const variantId = searchParams.get('variantId')?.trim();
    const type = searchParams.get('type')?.trim();
    const limit = Math.min(Number(searchParams.get('limit') || 200), 500);

    const query: Record<string, unknown> = {};
    if (variantId) {
      query.variantId = variantId;
    }
    if (type && (type === 'IN' || type === 'OUT' || type === 'RETURN')) {
      query.type = type;
    }

    const transactions = await StockTransaction.find(query)
      .select('variantId type quantity previousStock newStock stockAdjusted date note invoiceNumber customerName createdAt')
      .sort({ date: -1, createdAt: -1 })
      .limit(limit)
      .lean();

    return NextResponse.json(transactions);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await connectDB();
    const body = await request.json();
    const { variantId, type, quantity, date, note, invoiceNumber, customerName } = body;

    if (type !== 'IN' && type !== 'OUT') {
      return NextResponse.json({ error: 'Transaction type must be IN or OUT.' }, { status: 400 });
    }

    const qty = Number(quantity);
    if (Number.isNaN(qty) || qty <= 0) {
      return NextResponse.json({ error: 'Quantity must be greater than 0.' }, { status: 400 });
    }

    const txDate = String(date || new Date().toISOString().slice(0, 10)).trim();
    if (!txDate) {
      return NextResponse.json({ error: 'Date is required.' }, { status: 400 });
    }

    const cleanNote = String(note || (type === 'IN' ? invoiceNumber : customerName) || '').trim();
    if (!cleanNote) {
      return NextResponse.json(
        {
          error:
            type === 'IN'
              ? 'Note (Supplier / invoice) is required for Stock In.'
              : 'Note (Sold / used) is required for Stock Out.',
        },
        { status: 400 }
      );
    }

    const variant = await Variant.findById(variantId);
    if (!variant) {
      console.log('[API][variants] POST /api/transactions -> Variant.findById', {
        variantId,
        found: false,
      });
      return NextResponse.json({ error: 'Size / model not found.' }, { status: 404 });
    }

    const previousStock = variant.currentStock;
    let newStock = previousStock;

    if (type === 'IN') {
      newStock = previousStock + qty;
    } else {
      if (qty > previousStock) {
        return NextResponse.json(
          { error: `Insufficient stock. Available: ${previousStock}.` },
          { status: 400 }
        );
      }
      newStock = previousStock - qty;
    }

    variant.currentStock = newStock;
    await variant.save();
    console.log('[API][variants] POST /api/transactions -> variant.save', {
      variantId: String(variant._id),
      type,
      quantity: qty,
      previousStock,
      newStock,
    });

    const transaction = await StockTransaction.create({
      variantId: variant._id,
      type,
      quantity: qty,
      previousStock,
      newStock,
      date: txDate,
      note: cleanNote,
      invoiceNumber: type === 'IN' ? String(invoiceNumber || cleanNote).trim() : '',
      customerName: type === 'OUT' ? String(customerName || cleanNote).trim() : '',
    });

    invalidateInventoryCache();
    return NextResponse.json(
      {
        transaction,
        variant: variant.toObject(),
        isLowStock: variant.currentStock <= variant.minStockCount,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
