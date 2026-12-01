import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Category from '@/models/Category';
import Subcategory from '@/models/Subcategory';
import Variant from '@/models/Variant';
import { handleApiError } from '@/lib/api-utils';

export async function GET() {
  try {
    await connectDB();
    const [categories, subcategories, variantStats] = await Promise.all([
      Category.find().sort({ name: 1 }).lean(),
      Subcategory.find().sort({ name: 1 }).lean(),
      Variant.aggregate([
        {
          $group: {
            _id: '$categoryId',
            variantCount: { $sum: 1 },
            totalStock: { $sum: '$currentStock' },
            lowStockCount: {
              $sum: {
                $cond: [{ $lte: ['$currentStock', '$minStockCount'] }, 1, 0],
              },
            },
          },
        },
      ]),
    ]);

    const subMap = new Map<string, typeof subcategories>();
    for (const sub of subcategories) {
      const key = String(sub.categoryId);
      const list = subMap.get(key) || [];
      list.push(sub);
      subMap.set(key, list);
    }

    const statsMap = new Map(variantStats.map((s) => [String(s._id), s]));
    const enriched = categories.map((cat) => {
      const stats = statsMap.get(String(cat._id));
      return {
        ...cat,
        variantCount: stats?.variantCount || 0,
        totalStock: stats?.totalStock || 0,
        lowStockCount: stats?.lowStockCount || 0,
        subcategories: subMap.get(String(cat._id)) || [],
      };
    });

    return NextResponse.json(enriched);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await connectDB();
    const body = await request.json();
    const category = await Category.create({
      name: body.name,
      description: body.description || '',
      color: body.color || '#6366f1',
      imageUrl: body.imageUrl || '',
    });
    return NextResponse.json(category, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
