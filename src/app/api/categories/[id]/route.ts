import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Category from '@/models/Category';
import Subcategory from '@/models/Subcategory';
import Variant from '@/models/Variant';
import { handleApiError } from '@/lib/api-utils';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();
    const { id } = await params;
    const category = await Category.findById(id).lean();
    if (!category) {
      return NextResponse.json({ error: 'Category not found.' }, { status: 404 });
    }
    const [subcategories, rawVariants] = await Promise.all([
      Subcategory.find({ categoryId: id }).sort({ name: 1 }).lean(),
      Variant.find({ categoryId: id })
        .populate('subcategoryId', 'name')
        .sort({ sizeName: 1 })
        .lean(),
    ]);

    const variants = rawVariants.map((v) => ({
      ...v,
      subcategory:
        typeof v.subcategoryId === 'object' && v.subcategoryId !== null ? v.subcategoryId : null,
      subcategoryId:
        typeof v.subcategoryId === 'object' && v.subcategoryId !== null
          ? String((v.subcategoryId as { _id: unknown })._id)
          : v.subcategoryId
          ? String(v.subcategoryId)
          : null,
    }));

    return NextResponse.json({ category, subcategories, variants });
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
    return NextResponse.json({ message: 'Category deleted.' });
  } catch (error) {
    return handleApiError(error);
  }
}
