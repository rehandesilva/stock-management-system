import mongoose, { Schema, Model, Document, Types } from 'mongoose';

export interface IReturnRecordItem {
  variantId: Types.ObjectId;
  categoryId?: string;
  categoryName: string;
  sizeName: string;
  partNumber: string;
  brand: string;
  quantity: number;
  previousStock: number;
  newStock: number;
}

export interface IReturnRecord extends Document {
  returnDate: string;
  stockReduced: boolean;
  note: string;
  items: IReturnRecordItem[];
  createdAt: Date;
  updatedAt: Date;
}

const ReturnRecordItemSchema = new Schema<IReturnRecordItem>(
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
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    previousStock: {
      type: Number,
      required: true,
    },
    newStock: {
      type: Number,
      required: true,
    },
  },
  { _id: false }
);

const ReturnRecordSchema = new Schema<IReturnRecord>(
  {
    returnDate: {
      type: String,
      required: [true, 'Return date is required'],
    },
    stockReduced: {
      type: Boolean,
      required: true,
    },
    note: {
      type: String,
      trim: true,
      default: '',
    },
    items: {
      type: [ReturnRecordItemSchema],
      validate: {
        validator: (arr: IReturnRecordItem[]) => Array.isArray(arr) && arr.length > 0,
        message: 'At least one item is required for a return record',
      },
    },
  },
  { timestamps: true }
);

ReturnRecordSchema.index({ createdAt: -1 });

if (mongoose.models.ReturnRecord) {
  delete mongoose.models.ReturnRecord;
}

const ReturnRecord: Model<IReturnRecord> = mongoose.model<IReturnRecord>(
  'ReturnRecord',
  ReturnRecordSchema
);

export default ReturnRecord;
