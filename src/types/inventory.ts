export interface SubcategoryDTO {
  _id: string;
  categoryId: string;
  name: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CategoryDTO {
  _id: string;
  name: string;
  description: string;
  color: string;
  imageUrl: string;
  variantCount: number;
  totalStock: number;
  lowStockCount: number;
  subcategories?: SubcategoryDTO[];
  createdAt?: string;
  updatedAt?: string;
}

export interface VariantDTO {
  _id: string;
  categoryId: string;
  subcategoryId?: string | null;
  subcategory?: {
    _id: string;
    name: string;
  } | null;
  category?: {
    _id: string;
    name: string;
    imageUrl?: string;
    color?: string;
  };
  sizeName: string;
  partNumber?: string;
  barcode?: string;
  location?: string;
  brand?: string;
  unitPrice: number;
  currentStock: number;
  minStockCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export type TransactionType = 'IN' | 'OUT' | 'RETURN';

export interface StockTransactionDTO {
  _id: string;
  variantId: string;
  type: TransactionType;
  quantity: number;
  previousStock: number;
  newStock: number;
  stockAdjusted?: boolean;
  date: string;
  note?: string;
  invoiceNumber?: string;
  customerName?: string;
  createdAt: string;
}

export interface LowStockAlertDTO {
  variantId: string;
  categoryId: string;
  categoryName: string;
  subcategoryName?: string;
  categoryImageUrl?: string;
  sizeName: string;
  partNumber?: string;
  barcode?: string;
  location?: string;
  brand?: string;
  currentStock: number;
  minStockCount: number;
}

export interface FastMovingItemDTO {
  variantId: string;
  categoryId: string;
  categoryName: string;
  subcategoryName?: string;
  sizeName: string;
  partNumber?: string;
  barcode?: string;
  location?: string;
  brand?: string;
  currentStock: number;
  totalOut: number;
  txCount: number;
}

export interface DashboardSummaryDTO {
  totals: {
    totalCategories: number;
    totalVariants: number;
    totalStock: number;
    lowStockCount: number;
    outOfStockCount: number;
  };
  categories: CategoryDTO[];
  lowStockAlerts: LowStockAlertDTO[];
  fastMovingItems: FastMovingItemDTO[];
  recentTransactions: Array<
    StockTransactionDTO & {
      variant?: {
        _id: string;
        sizeName: string;
        categoryId:
          | string
          | {
              _id: string;
              name: string;
              icon?: string;
            };
      };
    }
  >;
}

export interface AppSettingsDTO {
  _id?: string;
  companyName: string;
  currencySymbol: string;
  defaultMinStockLevel: number;
}

export interface PurchaseOrderItemDTO {
  variantId: string;
  categoryId?: string;
  categoryName: string;
  sizeName: string;
  partNumber?: string;
  barcode?: string;
  location?: string;
  brand?: string;
  orderedQty: number;
  receivedQty: number;
  arrived: boolean;
}

export type PaymentMethod = 'Cash' | 'Online' | 'Cheque';

export interface PurchaseOrderDTO {
  _id: string;
  companyName: string;
  orderDate: string;
  status: 'PENDING' | 'RESTOCKED';
  restockDate?: string;
  invoiceNumber?: string;
  paymentRecorded?: boolean;
  paymentDate?: string;
  paymentMethod?: PaymentMethod | '';
  paymentAmount?: number;
  paymentReference?: string;
  items: PurchaseOrderItemDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface ReturnRecordItemDTO {
  variantId: string;
  categoryId?: string;
  categoryName: string;
  sizeName: string;
  partNumber?: string;
  barcode?: string;
  location?: string;
  brand?: string;
  quantity: number;
  previousStock: number;
  newStock: number;
}

export interface ReturnRecordDTO {
  _id: string;
  returnDate: string;
  stockReduced: boolean;
  note?: string;
  items: ReturnRecordItemDTO[];
  createdAt: string;
}
