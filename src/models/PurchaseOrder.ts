import mongoose, { Schema, Model, Document, Types } from 'mongoose';

export interface IPurchaseOrderItem {
  variantId: Types.ObjectId;
  categoryId?: string;
  categoryName: string;
  sizeName: string;
  partNumber: string;
  brand: string;
  orderedQty: number;
  receivedQty: number;
  arrived: boolean;
}

export interface IPurchaseOrder extends Document {
  companyName: string;
  orderDate: string;
  status: 'PENDING' | 'RESTOCKED';
  restockDate: string;
  invoiceNumber: string;
  paymentRecorded: boolean;
  paymentDate: string;
  paymentMethod: 'Cash' | 'Online' | 'Cheque' | '';
  paymentAmount: number;
  paymentReference: string;
  items: IPurchaseOrderItem[];
  createdAt: Date;
  updatedAt: Date;
}

const PurchaseOrderItemSchema = new Schema<IPurchaseOrderItem>(
  {
    variantId: {
      type: Schema.Types.ObjectId,
      ref: 'Variant',
      required: true,
    },
    categoryId: {
      type: String,
      default: '',
    },
    categoryName: {
      type: String,
      required: true,
    },
    sizeName: {
      type: String,
      required: true,
    },
    partNumber: {
      type: String,
      default: '',
    },
    brand: {
      type: String,
      default: '',
    },
    orderedQty: {
      type: Number,
      required: true,
      min: 1,
    },
    receivedQty: {
      type: Number,
      default: 0,
      min: 0,
    },
    arrived: {
      type: Boolean,
      default: true,
    },
  },
  { _id: false }
);

const PurchaseOrderSchema = new Schema<IPurchaseOrder>(
  {
    companyName: {
      type: String,
      required: [true, 'Company / Supplier name is required'],
      trim: true,
      maxlength: [120, 'Company name cannot exceed 120 characters'],
    },
    orderDate: {
      type: String,
      required: [true, 'Order date is required'],
    },
    status: {
      type: String,
      enum: ['PENDING', 'RESTOCKED'],
      default: 'PENDING',
    },
    restockDate: {
      type: String,
      default: '',
    },
    invoiceNumber: {
      type: String,
      trim: true,
      default: '',
    },
    paymentRecorded: {
      type: Boolean,
      default: false,
    },
    paymentDate: {
      type: String,
      default: '',
    },
    paymentMethod: {
      type: String,
      enum: ['', 'Cash', 'Online', 'Cheque'],
      default: '',
    },
    paymentAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    paymentReference: {
      type: String,
      trim: true,
      default: '',
    },
    items: {
      type: [PurchaseOrderItemSchema],
      validate: {
        validator: (arr: IPurchaseOrderItem[]) => Array.isArray(arr) && arr.length > 0,
        message: 'At least one item is required in an order record',
      },
    },
  },
  { timestamps: true }
);

PurchaseOrderSchema.index({ createdAt: -1 });

if (mongoose.models.PurchaseOrder) {
  delete mongoose.models.PurchaseOrder;
}

const PurchaseOrder: Model<IPurchaseOrder> = mongoose.model<IPurchaseOrder>(
  'PurchaseOrder',
  PurchaseOrderSchema
);

export default PurchaseOrder;
