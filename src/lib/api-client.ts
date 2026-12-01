import type {
  AppSettingsDTO,
  CategoryDTO,
  DashboardSummaryDTO,
  LowStockAlertDTO,
  PurchaseOrderDTO,
  StockTransactionDTO,
  SubcategoryDTO,
  TransactionType,
  VariantDTO,
} from '@/types/inventory';

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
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
  return data as T;
}

export const api = {
  getDashboard: () => request<DashboardSummaryDTO>('/api/dashboard'),
  getNotifications: () => request<LowStockAlertDTO[]>('/api/notifications'),
  getSettings: () => request<AppSettingsDTO>('/api/settings'),
  updateSettings: (payload: Partial<AppSettingsDTO>) =>
    request<AppSettingsDTO>('/api/settings', { method: 'PUT', body: JSON.stringify(payload) }),

  getCategories: () => request<CategoryDTO[]>('/api/categories'),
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

  getVariants: (params: { categoryId?: string; search?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.categoryId) qs.set('categoryId', params.categoryId);
    if (params.search) qs.set('search', params.search);
    const query = qs.toString();
    return request<VariantDTO[]>(`/api/variants${query ? `?${query}` : ''}`);
  },
  getVariant: (id: string) => request<VariantDTO>(`/api/variants/${id}`),
  createVariant: (payload: {
    categoryId: string;
    subcategoryId?: string | null;
    sizeName: string;
    partNumber?: string;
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
};
