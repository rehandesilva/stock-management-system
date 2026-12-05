import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Subcategory from '@/models/Subcategory';
import Variant from '@/models/Variant';
import { handleApiError } from '@/lib/api-utils';
import { invalidateCategoryCache } from '@/lib/server-data';

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();
    const { id } = await params;
    const body = await request.json();

    const updated = await Subcategory.findByIdAndUpdate(
      id,
      { name: body.name },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return NextResponse.json({ error: 'Subcategory not found.' }, { status: 404 });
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

    const updateResult = await Variant.updateMany(
      { subcategoryId: id },
      { $set: { subcategoryId: null } }
    );
    console.log('[API][variants] DELETE /api/subcategories/[id] -> Variant.updateMany', {
      subcategoryId: id,
      modifiedCount: updateResult.modifiedCount,
    });

    const deleted = await Subcategory.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: 'Subcategory not found.' }, { status: 404 });
    }
    invalidateCategoryCache();
    return NextResponse.json({ message: 'Subcategory deleted.' });
  } catch (error) {
    return handleApiError(error);
  }
}
