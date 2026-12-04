import mongoose, { Schema, Model, Document, Types } from 'mongoose';

export interface IStockTransaction extends Document {
  variantId: Types.ObjectId;
  type: 'IN' | 'OUT' | 'RETURN';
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

// Replace any older model definition if hot-reloading
if (mongoose.models.StockTransaction) {
  delete mongoose.models.StockTransaction;
}

const StockTransaction: Model<IStockTransaction> = mongoose.model<IStockTransaction>(
  'StockTransaction',
  StockTransactionSchema
);

export default StockTransaction;
