import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Variant from '@/models/Variant';
import '@/models/Category';
import { handleApiError } from '@/lib/api-utils';

export async function GET() {
  try {
    await connectDB();
    const lowStockVariants = await Variant.find({
      $expr: { $lte: ['$currentStock', '$minStockCount'] },
    })
      .populate('categoryId', 'name imageUrl')
      .sort({ currentStock: 1 })
      .lean();

    const alerts = lowStockVariants.map((v) => {
      const cat = v.categoryId as unknown as {
        _id: unknown;
        name: string;
        imageUrl?: string;
      } | null;
      return {
        variantId: String(v._id),
        categoryId: cat ? String(cat._id) : String(v.categoryId),
        categoryName: cat?.name || 'Unknown',
        categoryImageUrl: cat?.imageUrl || '',
        sizeName: v.sizeName,
        currentStock: v.currentStock,
        minStockCount: v.minStockCount,
      };
    });

    return NextResponse.json(alerts);
  } catch (error) {
    return handleApiError(error);
  }
}
