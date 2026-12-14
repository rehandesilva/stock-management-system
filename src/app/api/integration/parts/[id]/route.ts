import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Variant from '@/models/Variant';
import '@/models/Category';
import '@/models/Subcategory';
import { handleApiError } from '@/lib/api-utils';
import { isValidObjectId, verifyIntegrationAuth } from '@/lib/integration-auth';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = verifyIntegrationAuth(request);
  if (authError) return authError;

  try {
    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid product ID.' }, { status: 400 });
    }

    await connectDB();
    const variant = await Variant.findOne({ _id: id, isActive: { $ne: false } })
      .populate('categoryId', 'name')
      .populate('subcategoryId', 'name')
      .lean();

    if (!variant) {
      return NextResponse.json({ error: 'Spare part not found.' }, { status: 404 });
    }

    const cat = variant.categoryId as unknown as { name?: string } | null;
    const sub = variant.subcategoryId as unknown as { name?: string } | null;

    return NextResponse.json({
      item: {
        productId: String(variant._id),
        name: variant.sizeName,
        sku: variant.partNumber || '',
        brand: variant.brand || '',
        categoryName: cat?.name || '',
        subcategoryName: sub?.name || '',
        sellingPrice: Number(variant.unitPrice || 0),
        availableQuantity: Number(variant.currentStock || 0),
        isActive: (variant as unknown as { isActive?: boolean }).isActive !== false,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
