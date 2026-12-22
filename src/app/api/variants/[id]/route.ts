import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Variant from '@/models/Variant';
import StockTransaction from '@/models/StockTransaction';
import '@/models/Category';
import '@/models/Subcategory';
import { handleApiError } from '@/lib/api-utils';
import { invalidateInventoryCache } from '@/lib/server-data';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();
    const { id } = await params;
    const variant = await Variant.findById(id)
      .populate('categoryId', 'name imageUrl color')
      .populate('subcategoryId', 'name')
      .lean();
    console.log('[API][variants] GET /api/variants/[id] -> Variant.findById', {
      id,
      found: Boolean(variant),
    });

    if (!variant) {
      return NextResponse.json({ error: 'Size / variant not found.' }, { status: 404 });
    }

    return NextResponse.json({
      ...variant,
      category: variant.categoryId,
      categoryId:
        typeof variant.categoryId === 'object' && variant.categoryId !== null
          ? String((variant.categoryId as { _id: unknown })._id)
          : String(variant.categoryId),
      subcategory:
        typeof variant.subcategoryId === 'object' && variant.subcategoryId !== null
          ? variant.subcategoryId
          : null,
      subcategoryId:
        typeof variant.subcategoryId === 'object' && variant.subcategoryId !== null
          ? String((variant.subcategoryId as { _id: unknown })._id)
          : variant.subcategoryId
          ? String(variant.subcategoryId)
          : null,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();
    const { id } = await params;
    const body = await request.json();

    const update: Record<string, unknown> = {};
    if (body.sizeName !== undefined) {
      update.sizeName = String(body.sizeName).trim();
    }
    if (body.partNumber !== undefined) {
      update.partNumber = String(body.partNumber).trim().toUpperCase();
    }
    if (body.barcode !== undefined) {
      update.barcode = String(body.barcode).trim();
    }
    if (body.location !== undefined) {
      update.location = String(body.location).trim().toUpperCase();
    }
    if (body.brand !== undefined) {
      update.brand = String(body.brand).trim();
    }
    if (body.subcategoryId !== undefined) {
      update.subcategoryId = body.subcategoryId || null;
    }
    if (body.unitPrice !== undefined) {
      const priceVal = Number(body.unitPrice);
      if (Number.isNaN(priceVal) || priceVal < 0) {
        return NextResponse.json({ error: 'Unit price must be 0 or greater.' }, { status: 400 });
      }
      update.unitPrice = priceVal;
    }
    if (body.minStockCount !== undefined) {
      const minVal = Number(body.minStockCount);
      if (Number.isNaN(minVal) || minVal < 0) {
        return NextResponse.json(
          { error: 'Minimum stock limit must be 0 or greater.' },
          { status: 400 }
        );
      }
      update.minStockCount = minVal;
    }

    const updated = await Variant.findByIdAndUpdate(id, update, {
      new: true,
      runValidators: true,
    }).lean();
    console.log('[API][variants] PATCH /api/variants/[id] -> Variant.findByIdAndUpdate', {
      id,
      fields: Object.keys(update),
      found: Boolean(updated),
    });

    if (!updated) {
      return NextResponse.json({ error: 'Size / variant not found.' }, { status: 404 });
    }

    invalidateInventoryCache();
    return NextResponse.json({
      variant: updated,
      isLowStock: updated.currentStock <= updated.minStockCount,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();
    const { id } = await params;

    const deleted = await Variant.findByIdAndDelete(id).lean();
    console.log('[API][variants] DELETE /api/variants/[id] -> Variant.findByIdAndDelete', {
      id,
      deleted: Boolean(deleted),
    });
    if (!deleted) {
      return NextResponse.json({ error: 'Size / variant not found.' }, { status: 404 });
    }

    await StockTransaction.deleteMany({ variantId: id });
    invalidateInventoryCache();
    return NextResponse.json({ message: 'Size / variant and its history deleted.' });
  } catch (error) {
    return handleApiError(error);
  }
}
