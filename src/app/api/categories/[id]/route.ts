import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Category from '@/models/Category';
import Subcategory from '@/models/Subcategory';
import Variant from '@/models/Variant';
import { handleApiError } from '@/lib/api-utils';
import { getCachedCategoryDetail, invalidateCategoryCache } from '@/lib/server-data';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const detail = await getCachedCategoryDetail(id);
    console.log('[API][variants] GET /api/categories/[id] -> getCachedCategoryDetail', {
      categoryId: id,
      found: Boolean(detail),
      variantCount: detail?.variants?.length ?? 0,
    });
    if (!detail) {
      return NextResponse.json({ error: 'Category not found.' }, { status: 404 });
    }
    return NextResponse.json(detail);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();
    const { id } = await params;
    const body = await request.json();

    const updated = await Category.findByIdAndUpdate(
      id,
      {
        name: body.name,
        description: body.description ?? '',
        color: body.color ?? '#6366f1',
        imageUrl: body.imageUrl ?? '',
      },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return NextResponse.json({ error: 'Category not found.' }, { status: 404 });
    }
    invalidateCategoryCache();
    return NextResponse.json(updated);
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

    const inUse = await Variant.exists({ categoryId: id });
    console.log('[API][variants] DELETE /api/categories/[id] -> Variant.exists', {
      categoryId: id,
      inUse: Boolean(inUse),
    });
    if (inUse) {
      return NextResponse.json(
        { error: 'Cannot delete category while it still has sizes/variants.' },
        { status: 400 }
      );
    }

    await Subcategory.deleteMany({ categoryId: id });
    const deleted = await Category.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: 'Category not found.' }, { status: 404 });
    }
    invalidateCategoryCache();
    return NextResponse.json({ message: 'Category deleted.' });
  } catch (error) {
    return handleApiError(error);
  }
}
