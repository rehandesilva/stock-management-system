import mongoose, { Schema, Model, Document } from 'mongoose';

export interface ICategory extends Document {
  name: string;
  description: string;
  color: string;
  icon: string;
  createdAt: Date;
  updatedAt: Date;
}

const CategorySchema = new Schema<ICategory>(
  {
    name: {
      type: String,
      required: [true, 'Category name is required'],
      trim: true,
      unique: true,
      maxlength: [80, 'Category name cannot exceed 80 characters'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Description cannot exceed 300 characters'],
    },
    color: {
      type: String,
      trim: true,
      default: '#6366f1',
    },
    icon: {
      type: String,
      trim: true,
      default: '',
      maxlength: [16, 'Icon cannot exceed 16 characters'],
    },
  },
  { timestamps: true }
);

const Category: Model<ICategory> =
  (mongoose.models.Category as Model<ICategory>) ||
  mongoose.model<ICategory>('Category', CategorySchema);

export default Category;
