import type {
  AppSettingsDTO,
  CategoryDTO,
  DashboardSummaryDTO,
  LowStockAlertDTO,
  PaymentMethod,
  PurchaseOrderDTO,
  ReturnRecordDTO,
  StockTransactionDTO,
  SubcategoryDTO,
  TransactionType,
  VariantDTO,
} from '@/types/inventory';

interface CacheEntry {
  data: unknown;
  expiresAt: number;
}

const clientCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<unknown>>();

function getStaleTime(url: string): number {
  if (url.startsWith('/api/settings')) return 10 * 60 * 1000;
  if (url.startsWith('/api/categories')) return 5 * 60 * 1000;
  if (url.startsWith('/api/dashboard')) return 2 * 60 * 1000;
  if (url.startsWith('/api/variants')) return 2 * 60 * 1000;
  if (url.startsWith('/api/orders')) return 60 * 1000;
  if (url.startsWith('/api/notifications')) return 60 * 1000;
  return 30 * 1000;
}

export function invalidateClientCache(prefixes: string[] = ['/api/']) {
  for (const key of clientCache.keys()) {
    if (prefixes.some((prefix) => key.startsWith(prefix))) {
      clientCache.delete(key);
    }
  }
}

export function seedClientCache(url: string, data: unknown) {
  if (!clientCache.has(url)) {
    clientCache.set(url, {
      data,
      expiresAt: Date.now() + getStaleTime(url),
    });
  }
}

function getInvalidationPrefixes(url: string): string[] {
  if (url.startsWith('/api/settings')) return ['/api/settings'];
  if (url.startsWith('/api/backup')) return ['/api/backup'];
  if (url.startsWith('/api/categories') || url.startsWith('/api/subcategories')) {
    return ['/api/categories', '/api/variants', '/api/dashboard', '/api/notifications'];
  }
  if (url.startsWith('/api/variants')) {
    return ['/api/variants', '/api/categories', '/api/dashboard', '/api/notifications'];
  }
  if (url.startsWith('/api/transactions')) {
    return [
      '/api/transactions',
      '/api/variants',
      '/api/categories',
      '/api/dashboard',
      '/api/notifications',
    ];
  }
  if (url.startsWith('/api/orders')) {
    return ['/api/orders', '/api/variants', '/api/categories', '/api/dashboard', '/api/notifications'];
  }
  if (url.startsWith('/api/returns')) {
    return [
      '/api/returns',
      '/api/transactions',
      '/api/variants',
      '/api/categories',
      '/api/dashboard',
      '/api/notifications',
    ];
  }
  return ['/api/'];
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();

  if (method === 'GET') {
    const cached = clientCache.get(url);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data as T;
    }

    const existing = inFlightRequests.get(url);
    if (existing) {
      return existing as Promise<T>;
    }
  }

  const fetchPromise = (async () => {
    const res = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
    }

    if (method === 'GET') {
      clientCache.set(url, {
        data,
        expiresAt: Date.now() + getStaleTime(url),
      });
    } else {
      invalidateClientCache(getInvalidationPrefixes(url));
    }

    return data as T;
  })();

  if (method === 'GET') {
    inFlightRequests.set(url, fetchPromise);
    try {
      return await fetchPromise;
    } finally {
      inFlightRequests.delete(url);
    }
  }

  return fetchPromise;
}

export const api = {
  getDashboard: (force = false) => {
    if (force) invalidateClientCache(['/api/dashboard']);
    return request<DashboardSummaryDTO>('/api/dashboard');
  },
  getNotifications: (force = false) => {
    if (force) invalidateClientCache(['/api/notifications']);
    return request<LowStockAlertDTO[]>('/api/notifications');
  },
  getSettings: () => request<AppSettingsDTO>('/api/settings'),
  updateSettings: (payload: Partial<AppSettingsDTO>) =>
    request<AppSettingsDTO>('/api/settings', { method: 'PUT', body: JSON.stringify(payload) }),

  getCategories: (force = false) => {
    if (force) invalidateClientCache(['/api/categories']);
    return request<CategoryDTO[]>('/api/categories');
  },
  getCategoryDetail: (id: string) =>
    request<{ category: CategoryDTO; subcategories: SubcategoryDTO[]; variants: VariantDTO[] }>(
      `/api/categories/${id}`
    ),
  createSubcategory: (payload: { categoryId: string; name: string }) =>
    request<SubcategoryDTO>('/api/subcategories', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSubcategory: (id: string, payload: { name: string }) =>
    request<SubcategoryDTO>(`/api/subcategories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteSubcategory: (id: string) =>
    request<{ message: string }>(`/api/subcategories/${id}`, { method: 'DELETE' }),
  createCategory: (payload: {
    name: string;
    description?: string;
    color?: string;
    imageUrl?: string;
  }) =>
    request<CategoryDTO>('/api/categories', { method: 'POST', body: JSON.stringify(payload) }),
  updateCategory: (
    id: string,
    payload: { name: string; description?: string; color?: string; imageUrl?: string }
  ) =>
    request<CategoryDTO>(`/api/categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteCategory: (id: string) =>
    request<{ message: string }>(`/api/categories/${id}`, { method: 'DELETE' }),

  getVariants: (
    params: { categoryId?: string; search?: string; limit?: number } = {},
    force = false
  ) => {
    if (force) invalidateClientCache(['/api/variants']);
    const qs = new URLSearchParams();
    if (params.categoryId) qs.set('categoryId', params.categoryId);
    if (params.search) qs.set('search', params.search);
    if (params.limit) qs.set('limit', String(params.limit));
    const query = qs.toString();
    return request<VariantDTO[]>(`/api/variants${query ? `?${query}` : ''}`);
  },
  getVariant: (id: string) => request<VariantDTO>(`/api/variants/${id}`),
  getVariantByBarcode: (code: string) =>
    request<{ variant: VariantDTO | null }>(
      `/api/variants/barcode?code=${encodeURIComponent(code)}`
    ),
  createVariant: (payload: {
    categoryId: string;
    subcategoryId?: string | null;
    sizeName: string;
    partNumber?: string;
    barcode?: string;
    location?: string;
    brand?: string;
    unitPrice: number;
    currentStock: number;
    minStockCount: number;
    note?: string;
    invoiceNumber?: string;
    date?: string;
  }) => request<VariantDTO>('/api/variants', { method: 'POST', body: JSON.stringify(payload) }),
  updateVariant: (
    id: string,
    payload: {
      sizeName?: string;
      partNumber?: string;
      barcode?: string;
      location?: string;
      brand?: string;
      subcategoryId?: string | null;
      unitPrice?: number;
      minStockCount?: number;
    }
  ) =>
    request<{ variant: VariantDTO; isLowStock: boolean }>(`/api/variants/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteVariant: (id: string) =>
    request<{ message: string }>(`/api/variants/${id}`, { method: 'DELETE' }),

  getTransactions: (params: { variantId?: string; type?: TransactionType | '' } = {}) => {
    const qs = new URLSearchParams();
    if (params.variantId) qs.set('variantId', params.variantId);
    if (params.type) qs.set('type', params.type);
    const query = qs.toString();
    return request<StockTransactionDTO[]>(`/api/transactions${query ? `?${query}` : ''}`);
  },
  createTransaction: (payload: {
    variantId: string;
    type: TransactionType;
    quantity: number;
    date: string;
    note: string;
    invoiceNumber?: string;
    customerName?: string;
  }) =>
    request<{ transaction: StockTransactionDTO; variant: VariantDTO; isLowStock: boolean }>(
      '/api/transactions',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  getOrders: () => request<PurchaseOrderDTO[]>('/api/orders'),
  getOrder: (id: string) => request<PurchaseOrderDTO>(`/api/orders/${id}`),
  createOrder: (payload: {
    companyName: string;
    orderDate: string;
    items: Array<{
      variantId: string;
      categoryId?: string;
      categoryName: string;
      sizeName: string;
      partNumber?: string;
      brand?: string;
      orderedQty: number;
    }>;
  }) => request<PurchaseOrderDTO>('/api/orders', { method: 'POST', body: JSON.stringify(payload) }),
  deleteOrder: (id: string) =>
    request<{ message: string }>(`/api/orders/${id}`, { method: 'DELETE' }),
  restockOrder: (
    id: string,
    payload: {
      restockDate: string;
      invoiceNumber: string;
      items: Array<{ variantId: string; arrived: boolean; receivedQty: number }>;
    }
  ) =>
    request<PurchaseOrderDTO>(`/api/orders/${id}/restock`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  recordOrderPayment: (
    id: string,
    payload: {
      paymentDate: string;
      paymentMethod: PaymentMethod;
      paymentAmount: number;
      paymentReference?: string;
    }
  ) =>
    request<PurchaseOrderDTO>(`/api/orders/${id}/payment`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getReturns: () => request<ReturnRecordDTO[]>('/api/returns'),
  createReturn: (payload: {
    returnDate: string;
    stockReduced: boolean;
    note?: string;
    items: Array<{ variantId: string; quantity: number }>;
  }) => request<ReturnRecordDTO>('/api/returns', { method: 'POST', body: JSON.stringify(payload) }),

  getBackupStatus: () =>
    request<{
      configured: boolean;
      connected: boolean;
      database?: string;
      lastBackup: {
        createdAt: string;
        totalDocuments: number;
        counts: Record<string, number>;
      } | null;
      error?: string;
    }>('/api/backup'),
  runBackup: () =>
    request<{
      message: string;
      lastBackup: {
        createdAt: string;
        totalDocuments: number;
        counts: Record<string, number>;
      };
    }>('/api/backup', { method: 'POST' }),
};
