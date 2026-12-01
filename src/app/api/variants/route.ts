import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Variant from '@/models/Variant';
import Category from '@/models/Category';
import StockTransaction from '@/models/StockTransaction';
import { handleApiError } from '@/lib/api-utils';

export async function GET(request: Request) {
  try {
    await connectDB();
    const { searchParams } = new URL(request.url);
    const categoryId = searchParams.get('categoryId')?.trim();
    const search = searchParams.get('search')?.trim();

    const query: Record<string, unknown> = {};
    if (categoryId) {
      query.categoryId = categoryId;
    }
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ sizeName: regex }, { brand: regex }, { partNumber: regex }];
    }

    const variants = await Variant.find(query)
      .populate('categoryId', 'name imageUrl color')
      .sort({ sizeName: 1 })
      .lean();

    const formatted = variants.map((v) => ({
      ...v,
      category: typeof v.categoryId === 'object' ? v.categoryId : undefined,
      categoryId:
        typeof v.categoryId === 'object' && v.categoryId !== null
          ? String((v.categoryId as { _id: unknown })._id)
          : String(v.categoryId),
    }));

    return NextResponse.json(formatted);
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
      brand: body.brand || '',
      unitPrice,
      currentStock: initialStock,
      minStockCount: minStock,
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

    return NextResponse.json(variant, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
