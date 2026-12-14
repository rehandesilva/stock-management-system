import mongoose, { Schema, Model, Document, Types } from 'mongoose';

export interface IStockTransaction extends Document {
  variantId: Types.ObjectId;
  type: 'IN' | 'OUT' | 'RETURN';
  movementType?: 'SALE' | 'RETURN';
  referenceType?: 'MANUAL' | 'BILLING';
  referenceId?: string;
  externalBillId?: string;
  operationKey?: string;
  operationType?: 'ISSUE' | 'RETURN' | 'ADJUST';
  billVersion?: number;
  requestHash?: string;
  quantity: number;
  previousStock: number;
  newStock: number;
  stockAdjusted: boolean;
  date: string;
  note?: string;
  invoiceNumber?: string;
  customerName?: string;
  createdAt: Date;
  updatedAt: Date;
}

const StockTransactionSchema = new Schema<IStockTransaction>(
  {
    variantId: {
      type: Schema.Types.ObjectId,
      ref: 'Variant',
      required: [true, 'Variant reference is required'],
      index: true,
    },
    type: {
      type: String,
      enum: ['IN', 'OUT', 'RETURN'],
      required: [true, 'Transaction type is required'],
    },
    movementType: {
      type: String,
      enum: ['SALE', 'RETURN'],
      default: undefined,
    },
    referenceType: {
      type: String,
      enum: ['MANUAL', 'BILLING'],
      default: 'MANUAL',
    },
    referenceId: {
      type: String,
      trim: true,
      default: undefined,
    },
    externalBillId: {
      type: String,
      trim: true,
      default: undefined,
    },
    operationKey: {
      type: String,
      trim: true,
      default: undefined,
    },
    operationType: {
      type: String,
      enum: ['ISSUE', 'RETURN', 'ADJUST'],
      default: undefined,
    },
    billVersion: {
      type: Number,
      default: undefined,
    },
    requestHash: {
      type: String,
      trim: true,
      default: undefined,
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required'],
      min: [1, 'Quantity must be at least 1'],
    },
    previousStock: {
      type: Number,
      required: true,
    },
    newStock: {
      type: Number,
      required: true,
    },
    stockAdjusted: {
      type: Boolean,
      default: true,
    },
    date: {
      type: String,
      required: [true, 'Date is required'],
    },
    note: {
      type: String,
      trim: true,
      default: '',
    },
    invoiceNumber: {
      type: String,
      trim: true,
      default: '',
    },
    customerName: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

StockTransactionSchema.index({ variantId: 1, createdAt: -1 });
StockTransactionSchema.index({ createdAt: -1 });
StockTransactionSchema.index({ referenceType: 1, referenceId: 1, createdAt: -1 });
StockTransactionSchema.index(
  { operationKey: 1, variantId: 1 },
  {
    unique: true,
    partialFilterExpression: { operationKey: { $type: 'string' } },
  }
);
StockTransactionSchema.index(
  { externalBillId: 1, operationType: 1, billVersion: 1, variantId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      referenceType: 'BILLING',
      externalBillId: { $type: 'string' },
      operationType: { $type: 'string' },
    },
  }
);

// Replace any older model definition if hot-reloading
if (mongoose.models.StockTransaction) {
  delete mongoose.models.StockTransaction;
}

const StockTransaction: Model<IStockTransaction> = mongoose.model<IStockTransaction>(
  'StockTransaction',
  StockTransactionSchema
);

export default StockTransaction;
