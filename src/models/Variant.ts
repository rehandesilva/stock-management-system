import mongoose, { Schema, Model, Document, Types } from 'mongoose';

export interface IVariant extends Document {
  categoryId: Types.ObjectId;
  subcategoryId?: Types.ObjectId | null;
  sizeName: string;
  partNumber: string;
  barcode: string;
  location: string;
  brand: string;
  unitPrice: number;
  currentStock: number;
  minStockCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const VariantSchema = new Schema<IVariant>(
  {
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: 'Category',
      required: [true, 'Category is required'],
      index: true,
    },
    subcategoryId: {
      type: Schema.Types.ObjectId,
      ref: 'Subcategory',
      default: null,
      index: true,
    },
    sizeName: {
      type: String,
      required: [true, 'Size / Model name is required'],
      trim: true,
      maxlength: [80, 'Size name cannot exceed 80 characters'],
    },
    partNumber: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
      maxlength: [60, 'Part number cannot exceed 60 characters'],
    },
    barcode: {
      type: String,
      trim: true,
      default: '',
      maxlength: [80, 'Barcode cannot exceed 80 characters'],
      index: true,
    },
    location: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
      maxlength: [40, 'Location cannot exceed 40 characters'],
      index: true,
    },
    brand: {
      type: String,
      trim: true,
      default: '',
      maxlength: [80, 'Brand name cannot exceed 80 characters'],
    },
    unitPrice: {
      type: Number,
      required: true,
      min: [0, 'Unit price cannot be negative'],
      default: 0,
    },
    currentStock: {
      type: Number,
      required: true,
      min: [0, 'Current stock cannot be negative'],
      default: 0,
    },
    minStockCount: {
      type: Number,
      required: true,
      min: [0, 'Minimum stock limit cannot be negative'],
      default: 5,
    },
  },
  { timestamps: true }
);

VariantSchema.index(
  { categoryId: 1, subcategoryId: 1, brand: 1, sizeName: 1, partNumber: 1 },
  { unique: true }
);
VariantSchema.index({ sizeName: 1 });
VariantSchema.index({ partNumber: 1 });
VariantSchema.index({ brand: 1 });

const Variant: Model<IVariant> =
  mongoose.models.Variant || mongoose.model<IVariant>('Variant', VariantSchema);

export default Variant;
