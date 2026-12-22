import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Variant from '@/models/Variant';
import Category from '@/models/Category';
import StockTransaction from '@/models/StockTransaction';
import { handleApiError } from '@/lib/api-utils';
import { getCachedVariants, invalidateInventoryCache } from '@/lib/server-data';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const categoryId = searchParams.get('categoryId')?.trim() || '';
    const search = searchParams.get('search')?.trim() || '';
    const limit = Number(searchParams.get('limit') || 200);

    const variants = await getCachedVariants({ categoryId, search, limit });
    console.log('[API][variants] GET /api/variants', {
      categoryId: categoryId || null,
      search: search || null,
      limit,
      count: variants.length,
    });
    return NextResponse.json(variants);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await connectDB();
    const body = await request.json();

    const categoryExists = await Category.exists({ _id: body.categoryId });
    if (!categoryExists) {
      return NextResponse.json({ error: 'Category not found.' }, { status: 404 });
    }

    const initialStock = Number(body.currentStock ?? 0);
    const minStock = Number(body.minStockCount ?? 5);
    const unitPrice = Number(body.unitPrice ?? 0);

    if (Number.isNaN(initialStock) || initialStock < 0) {
      return NextResponse.json({ error: 'Initial stock must be 0 or greater.' }, { status: 400 });
    }
    if (Number.isNaN(minStock) || minStock < 0) {
      return NextResponse.json({ error: 'Minimum stock limit must be 0 or greater.' }, { status: 400 });
    }
    if (Number.isNaN(unitPrice) || unitPrice < 0) {
      return NextResponse.json({ error: 'Unit price must be 0 or greater.' }, { status: 400 });
    }

    const variant = await Variant.create({
      categoryId: body.categoryId,
      subcategoryId: body.subcategoryId || null,
      sizeName: body.sizeName,
      partNumber: body.partNumber || '',
      barcode: String(body.barcode || '').trim(),
      location: String(body.location || '').trim().toUpperCase(),
      brand: body.brand || '',
      unitPrice,
      currentStock: initialStock,
      minStockCount: minStock,
    });
    console.log('[API][variants] POST /api/variants -> Variant.create', {
      variantId: String(variant._id),
      categoryId: body.categoryId,
      sizeName: variant.sizeName,
      currentStock: variant.currentStock,
    });

    if (initialStock > 0) {
      const today = new Date().toISOString().slice(0, 10);
      await StockTransaction.create({
        variantId: variant._id,
        type: 'IN',
        quantity: initialStock,
        previousStock: 0,
        newStock: initialStock,
        date: body.date || today,
        note: body.note?.trim() || body.invoiceNumber?.trim() || 'Opening stock',
        invoiceNumber: body.invoiceNumber?.trim() || 'OPENING-STOCK',
        customerName: '',
      });
    }

    invalidateInventoryCache();
    return NextResponse.json(variant, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
