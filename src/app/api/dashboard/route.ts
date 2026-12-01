import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import Category from '@/models/Category';
import Variant from '@/models/Variant';
import StockTransaction from '@/models/StockTransaction';
import { handleApiError } from '@/lib/api-utils';

export async function GET() {
  try {
    await connectDB();

    const [
      allCategories,
      variantStats,
      lowStockVariants,
      fastMovingAgg,
      recentTransactions,
    ] = await Promise.all([
      Category.find().sort({ name: 1 }).lean(),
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
            outOfStockCount: {
              $sum: {
                $cond: [{ $eq: ['$currentStock', 0] }, 1, 0],
              },
            },
          },
        },
      ]),
      Variant.find({
        $expr: { $lte: ['$currentStock', '$minStockCount'] },
      })
        .populate('categoryId', 'name imageUrl')
        .sort({ currentStock: 1 })
        .lean(),
      StockTransaction.aggregate([
        { $match: { type: 'OUT' } },
        {
          $group: {
            _id: '$variantId',
            totalOut: { $sum: '$quantity' },
            txCount: { $sum: 1 },
          },
        },
        { $sort: { totalOut: -1 } },
        { $limit: 10 },
        {
          $lookup: {
            from: 'variants',
            localField: '_id',
            foreignField: '_id',
            as: 'variant',
          },
        },
        { $unwind: '$variant' },
        {
          $lookup: {
            from: 'categories',
            localField: 'variant.categoryId',
            foreignField: '_id',
            as: 'category',
          },
        },
        { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            variantId: { $toString: '$_id' },
            categoryId: { $toString: '$variant.categoryId' },
            categoryName: { $ifNull: ['$category.name', 'Unknown'] },
            sizeName: '$variant.sizeName',
            partNumber: { $ifNull: ['$variant.partNumber', ''] },
            brand: { $ifNull: ['$variant.brand', ''] },
            currentStock: '$variant.currentStock',
            totalOut: 1,
            txCount: 1,
          },
        },
      ]),
      StockTransaction.find()
        .populate({
          path: 'variantId',
          select: 'sizeName categoryId',
          populate: { path: 'categoryId', select: 'name imageUrl' },
        })
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
    ]);

    const statsMap = new Map(variantStats.map((s) => [String(s._id), s]));

    let totalVariants = 0;
    let totalStock = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    const categories = allCategories.map((cat) => {
      const stats = statsMap.get(String(cat._id));
      const vc = stats?.variantCount || 0;
      const ts = stats?.totalStock || 0;
      const lsc = stats?.lowStockCount || 0;
      const oos = stats?.outOfStockCount || 0;

      totalVariants += vc;
      totalStock += ts;
      lowStockCount += lsc;
      outOfStockCount += oos;

      return {
        ...cat,
        variantCount: vc,
        totalStock: ts,
        lowStockCount: lsc,
      };
    });

    const lowStockAlerts = lowStockVariants.map((v) => {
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
        partNumber: v.partNumber || '',
        brand: v.brand || '',
        currentStock: v.currentStock,
        minStockCount: v.minStockCount,
      };
    });

    const formattedRecent = recentTransactions.map((tx) => ({
      ...tx,
      variant: tx.variantId,
      variantId:
        typeof tx.variantId === 'object' && tx.variantId !== null
          ? String((tx.variantId as { _id: unknown })._id)
          : String(tx.variantId),
    }));

    return NextResponse.json({
      totals: {
        totalCategories: categories.length,
        totalVariants,
        totalStock,
        lowStockCount,
        outOfStockCount,
      },
      categories,
      lowStockAlerts,
      fastMovingItems: fastMovingAgg,
      recentTransactions: formattedRecent,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
