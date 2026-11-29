import mongoose, { Schema, Model, Document, Types } from 'mongoose';

export interface ISubcategory extends Document {
  categoryId: Types.ObjectId;
  name: string;
  createdAt: Date;
  updatedAt: Date;
}

const SubcategorySchema = new Schema<ISubcategory>(
  {
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: 'Category',
      required: [true, 'Category is required'],
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Subcategory name is required'],
      trim: true,
      maxlength: [80, 'Subcategory name cannot exceed 80 characters'],
    },
  },
  { timestamps: true }
);

SubcategorySchema.index({ categoryId: 1, name: 1 }, { unique: true });

if (mongoose.models.Subcategory) {
  delete mongoose.models.Subcategory;
}

const Subcategory: Model<ISubcategory> = mongoose.model<ISubcategory>(
  'Subcategory',
  SubcategorySchema
);

export default Subcategory;
