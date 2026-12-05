import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import ReturnRecord from '@/models/ReturnRecord';
import Variant from '@/models/Variant';
import StockTransaction from '@/models/StockTransaction';
import '@/models/Category';
import { handleApiError } from '@/lib/api-utils';
import {
  getCachedReturns,
  invalidateInventoryCache,
  invalidateReturnsCache,
} from '@/lib/server-data';

export async function GET() {
  try {
    const returns = await getCachedReturns();
    return NextResponse.json(returns);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await connectDB();
    const body = await request.json();

    const returnDate = String(
      body.returnDate || new Date().toISOString().slice(0, 10)
    ).trim();
    const stockReduced = Boolean(body.stockReduced);
    const note = String(body.note || '').trim();
    const incomingItems = Array.isArray(body.items) ? body.items : [];

    if (incomingItems.length === 0) {
      return NextResponse.json(
        { error: 'Select at least one item to return.' },
        { status: 400 }
      );
    }

    const variantIds = incomingItems.map((i: { variantId: string }) => i.variantId);
    const variants = await Variant.find({ _id: { $in: variantIds } }).populate(
      'categoryId',
      'name'
    );
    console.log('[API][variants] POST /api/returns -> Variant.find', {
      requestedCount: variantIds.length,
      foundCount: variants.length,
      stockReduced,
    });
    const variantMap = new Map(variants.map((v) => [String(v._id), v]));

    // Validate all quantities before making updates
    for (const item of incomingItems) {
      const qty = Number(item.quantity);
      if (Number.isNaN(qty) || qty <= 0) {
        return NextResponse.json(
          { error: 'Return quantity must be greater than 0.' },
          { status: 400 }
        );
      }
      const variant = variantMap.get(String(item.variantId));
      if (!variant) {
        return NextResponse.json({ error: 'Selected item not found.' }, { status: 404 });
      }
      if (stockReduced && qty > variant.currentStock) {
        return NextResponse.json(
          {
            error: `Insufficient stock for ${variant.sizeName}. Available: ${variant.currentStock}.`,
          },
          { status: 400 }
        );
      }
    }

    const recordItems = [];
    const txNote = note || (stockReduced ? 'Return (stock reduced)' : 'Return (no stock change)');

    for (const item of incomingItems) {
      const qty = Number(item.quantity);
      const variant = variantMap.get(String(item.variantId))!;
      const cat = variant.categoryId as unknown as { _id: unknown; name: string } | null;
      const previousStock = variant.currentStock;
      const newStock = stockReduced ? previousStock - qty : previousStock;

      if (stockReduced) {
        variant.currentStock = newStock;
        await variant.save();
        console.log('[API][variants] POST /api/returns -> variant.save', {
          variantId: String(variant._id),
          previousStock,
          newStock,
        });
      }

      await StockTransaction.create({
        variantId: variant._id,
        type: 'RETURN',
        quantity: qty,
        previousStock,
        newStock,
        stockAdjusted: stockReduced,
        date: returnDate,
        note: txNote,
      });

      recordItems.push({
        variantId: variant._id,
        categoryId: cat ? String(cat._id) : String(variant.categoryId),
        categoryName: cat?.name || 'Unknown',
        sizeName: variant.sizeName,
        partNumber: variant.partNumber || '',
        brand: variant.brand || '',
        quantity: qty,
        previousStock,
        newStock,
      });
    }

    const returnRecord = await ReturnRecord.create({
      returnDate,
      stockReduced,
      note,
      items: recordItems,
    });

    invalidateReturnsCache();
    invalidateInventoryCache();

    return NextResponse.json(returnRecord.toObject(), { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
