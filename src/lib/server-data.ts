import { unstable_cache, revalidateTag } from 'next/cache';
import { connectDB } from '@/lib/mongodb';
import { scheduleAutoBackup } from '@/lib/backup-sync';
import AppSettings from '@/models/AppSettings';
import Category from '@/models/Category';
import Subcategory from '@/models/Subcategory';
import Variant from '@/models/Variant';
import StockTransaction from '@/models/StockTransaction';
import PurchaseOrder from '@/models/PurchaseOrder';
import ReturnRecord from '@/models/ReturnRecord';

export const CACHE_TAGS = {
  CATEGORIES: 'categories',
  VARIANTS: 'variants',
  DASHBOARD: 'dashboard',
  NOTIFICATIONS: 'notifications',
  ORDERS: 'orders',
  RETURNS: 'returns',
  SETTINGS: 'settings',
} as const;

function serialize<T>(data: T): T {
  return JSON.parse(JSON.stringify(data)) as T;
}

export function invalidateSettingsCache() {
  revalidateTag(CACHE_TAGS.SETTINGS, { expire: 0 });
  scheduleAutoBackup();
}

export function invalidateCategoryCache() {
  revalidateTag(CACHE_TAGS.CATEGORIES, { expire: 0 });
  revalidateTag(CACHE_TAGS.DASHBOARD, { expire: 0 });
  revalidateTag(CACHE_TAGS.VARIANTS, { expire: 0 });
  revalidateTag(CACHE_TAGS.NOTIFICATIONS, { expire: 0 });
  scheduleAutoBackup();
}

export function invalidateInventoryCache() {
  revalidateTag(CACHE_TAGS.VARIANTS, { expire: 0 });
  revalidateTag(CACHE_TAGS.CATEGORIES, { expire: 0 });
  revalidateTag(CACHE_TAGS.DASHBOARD, { expire: 0 });
  revalidateTag(CACHE_TAGS.NOTIFICATIONS, { expire: 0 });
  scheduleAutoBackup();
}

export function invalidateOrdersCache() {
  revalidateTag(CACHE_TAGS.ORDERS, { expire: 0 });
  scheduleAutoBackup();
}

export function invalidateReturnsCache() {
  revalidateTag(CACHE_TAGS.RETURNS, { expire: 0 });
  scheduleAutoBackup();
}

export const getCachedSettings = unstable_cache(
  async () => {
    await connectDB();
    let settings = await AppSettings.findOne({ key: 'global' })
      .select('companyName currencyCode currencySymbol defaultMinStockLevel')
      .lean();

    if (!settings) {
      settings = await AppSettings.create({
        key: 'global',
        companyName: 'Siriman Motor Works',
        defaultMinStockLevel: 3,
      });
    } else if (
      settings.currencySymbol === '$' ||
      settings.currencySymbol === 'Rs.' ||
      !settings.companyName ||
      settings.defaultMinStockLevel !== 3
    ) {
      settings = await AppSettings.findOneAndUpdate(
        { key: 'global' },
        {
          $set: {
            currencySymbol:
              settings.currencySymbol === '$' || settings.currencySymbol === 'Rs.'
                ? 'LKR'
                : settings.currencySymbol,
            companyName: settings.companyName || 'Siriman Motor Works',
            defaultMinStockLevel: 3,
          },
        },
        { new: true }
      )
        .select('companyName currencyCode currencySymbol defaultMinStockLevel')
        .lean();
    }

    return serialize(settings);
  },
  ['global-settings'],
  { revalidate: 1800, tags: [CACHE_TAGS.SETTINGS] }
);

export const getCachedCategories = unstable_cache(
  async () => {
    await connectDB();
    const [categories, subcategories, variantStats] = await Promise.all([
      Category.find()
        .select('name description color imageUrl')
        .sort({ name: 1 })
        .lean(),
      Subcategory.find()
        .select('categoryId name')
        .sort({ name: 1 })
        .lean(),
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

    return serialize(enriched);
  },
  ['categories-list'],
  { revalidate: 1800, tags: [CACHE_TAGS.CATEGORIES] }
);

export async function getCachedCategoryDetail(categoryId: string) {
  return unstable_cache(
    async () => {
      await connectDB();
      const category = await Category.findById(categoryId)
        .select('name description color imageUrl')
        .lean();

      if (!category) return null;

      const [subcategories, rawVariants] = await Promise.all([
        Subcategory.find({ categoryId })
          .select('categoryId name')
          .sort({ name: 1 })
          .lean(),
        Variant.find({ categoryId })
          .select('categoryId subcategoryId sizeName partNumber barcode location brand unitPrice currentStock minStockCount')
          .populate('subcategoryId', 'name')
          .sort({ sizeName: 1 })
          .lean(),
      ]);

      const variants = rawVariants.map((v) => ({
        ...v,
        subcategory:
          typeof v.subcategoryId === 'object' && v.subcategoryId !== null
            ? v.subcategoryId
            : null,
        subcategoryId:
          typeof v.subcategoryId === 'object' && v.subcategoryId !== null
            ? String((v.subcategoryId as { _id: unknown })._id)
            : v.subcategoryId
              ? String(v.subcategoryId)
              : null,
      }));

      return serialize({ category, subcategories, variants });
    },
    [`category-detail-${categoryId}`],
    { revalidate: 300, tags: [CACHE_TAGS.CATEGORIES, CACHE_TAGS.VARIANTS] }
  )();
}

export async function getCachedVariants({
  categoryId = '',
  search = '',
  limit = 500,
}: {
  categoryId?: string;
  search?: string;
  limit?: number;
} = {}) {
  const safeLimit = Math.min(Math.max(1, limit), 1000);
  return unstable_cache(
    async () => {
      await connectDB();
      const query: Record<string, unknown> = {};
      if (categoryId) query.categoryId = categoryId;
      if (search) {
        const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        query.$or = [
          { sizeName: regex },
          { brand: regex },
          { partNumber: regex },
          { barcode: regex },
          { location: regex },
        ];
      }

      const variants = await Variant.find(query)
        .select('categoryId subcategoryId sizeName partNumber barcode location brand unitPrice currentStock minStockCount')
        .populate('categoryId', 'name imageUrl color')
        .populate('subcategoryId', 'name')
        .sort({ sizeName: 1 })
        .limit(safeLimit)
        .lean();

      const formatted = variants.map((v) => ({
        ...v,
        category: typeof v.categoryId === 'object' ? v.categoryId : undefined,
        categoryId:
          typeof v.categoryId === 'object' && v.categoryId !== null
            ? String((v.categoryId as { _id: unknown })._id)
            : String(v.categoryId),
        subcategory:
          typeof v.subcategoryId === 'object' && v.subcategoryId !== null
            ? v.subcategoryId
            : null,
        subcategoryId:
          typeof v.subcategoryId === 'object' && v.subcategoryId !== null
            ? String((v.subcategoryId as { _id: unknown })._id)
            : v.subcategoryId
              ? String(v.subcategoryId)
              : null,
      }));

      return serialize(formatted);
    },
    [`variants-${categoryId}-${search}-${safeLimit}`],
    { revalidate: 300, tags: [CACHE_TAGS.VARIANTS] }
  )();
}

export const getCachedNotifications = unstable_cache(
  async () => {
    await connectDB();
    const lowStockVariants = await Variant.find({
      $expr: { $lte: ['$currentStock', '$minStockCount'] },
    })
      .select('categoryId sizeName partNumber brand currentStock minStockCount')
      .populate('categoryId', 'name imageUrl')
      .sort({ currentStock: 1 })
      .limit(100)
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
        partNumber: v.partNumber || '',
        brand: v.brand || '',
        currentStock: v.currentStock,
        minStockCount: v.minStockCount,
      };
    });

    return serialize(alerts);
  },
  ['low-stock-notifications'],
  { revalidate: 60, tags: [CACHE_TAGS.NOTIFICATIONS] }
);

export const getCachedDashboard = unstable_cache(
  async () => {
    await connectDB();

    const [
      allCategories,
      variantStats,
      lowStockVariants,
      fastMovingAgg,
      recentTransactions,
    ] = await Promise.all([
      Category.find().select('name description color imageUrl').sort({ name: 1 }).lean(),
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
        .select('categoryId subcategoryId sizeName partNumber brand currentStock minStockCount')
        .populate('categoryId', 'name imageUrl')
        .populate('subcategoryId', 'name')
        .sort({ currentStock: 1 })
        .limit(100)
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
          $lookup: {
            from: 'subcategories',
            localField: 'variant.subcategoryId',
            foreignField: '_id',
            as: 'subcategory',
          },
        },
        { $unwind: { path: '$subcategory', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            variantId: { $toString: '$_id' },
            categoryId: { $toString: '$variant.categoryId' },
            categoryName: { $ifNull: ['$category.name', 'Unknown'] },
            subcategoryName: { $ifNull: ['$subcategory.name', ''] },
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
        .select('variantId type quantity previousStock newStock date note')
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
      const sub = v.subcategoryId as unknown as {
        _id: unknown;
        name: string;
      } | null;
      return {
        variantId: String(v._id),
        categoryId: cat ? String(cat._id) : String(v.categoryId),
        categoryName: cat?.name || 'Unknown',
        subcategoryName: sub?.name || '',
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

    return serialize({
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
  },
  ['dashboard-summary'],
  { revalidate: 300, tags: [CACHE_TAGS.DASHBOARD] }
);

export const getCachedOrders = unstable_cache(
  async () => {
    await connectDB();
    const orders = await PurchaseOrder.find()
      .select(
        'companyName orderDate status restockDate invoiceNumber paymentRecorded paymentDate paymentMethod paymentAmount items createdAt'
      )
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    return serialize(orders);
  },
  ['orders-list'],
  { revalidate: 120, tags: [CACHE_TAGS.ORDERS] }
);

export const getCachedReturns = unstable_cache(
  async () => {
    await connectDB();
    const returns = await ReturnRecord.find()
      .select('returnDate stockReduced note items createdAt')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    return serialize(returns);
  },
  ['returns-list'],
  { revalidate: 120, tags: [CACHE_TAGS.RETURNS] }
);
