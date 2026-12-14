import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Variant from '@/models/Variant';
import '@/models/Category';
import '@/models/Subcategory';
import { handleApiError } from '@/lib/api-utils';
import { escapeRegex, verifyIntegrationAuth } from '@/lib/integration-auth';

export async function GET(request: Request) {
  const authError = verifyIntegrationAuth(request);
  if (authError) return authError;

  try {
    await connectDB();
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get('search') || '').trim();
    const pageRaw = Number(searchParams.get('page') || 1);
    const limitRaw = Number(searchParams.get('limit') || 20);

    const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
    const limit =
      Number.isFinite(limitRaw) && limitRaw >= 1
        ? Math.min(Math.floor(limitRaw), 100)
        : 20;
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {
      isActive: { $ne: false },
    };

    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ sizeName: regex }, { partNumber: regex }, { brand: regex }];
    }

    const [variants, total] = await Promise.all([
      Variant.find(filter)
        .populate('categoryId', 'name')
        .populate('subcategoryId', 'name')
        .sort({ sizeName: 1, partNumber: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Variant.countDocuments(filter),
    ]);

    const items = variants.map((v) => {
      const cat = v.categoryId as unknown as { name?: string } | null;
      const sub = v.subcategoryId as unknown as { name?: string } | null;
      return {
        productId: String(v._id),
        name: v.sizeName,
        sku: v.partNumber || '',
        brand: v.brand || '',
        categoryName: cat?.name || '',
        subcategoryName: sub?.name || '',
        sellingPrice: Number(v.unitPrice || 0),
        availableQuantity: Number(v.currentStock || 0),
        isActive: (v as unknown as { isActive?: boolean }).isActive !== false,
      };
    });

    return NextResponse.json({
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
