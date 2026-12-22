import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Variant from '@/models/Variant';
import '@/models/Category';
import '@/models/Subcategory';
import { handleApiError } from '@/lib/api-utils';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const code = searchParams.get('code')?.trim() || '';

    if (!code) {
      return NextResponse.json({ error: 'Barcode query parameter "code" is required.' }, { status: 400 });
    }

    await connectDB();
    const variant = await Variant.findOne({ barcode: code })
      .populate('categoryId', 'name imageUrl color')
      .populate('subcategoryId', 'name')
      .lean();

    console.log('[API][variants] GET /api/variants/barcode -> Variant.findOne', {
      code,
      found: Boolean(variant),
    });

    if (!variant) {
      return NextResponse.json({ variant: null });
    }

    return NextResponse.json({
      variant: {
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
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
