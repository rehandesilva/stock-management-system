import mongoose, { Schema, Model, Document } from 'mongoose';

export interface IAppSettings extends Document {
  key: string;
  companyName: string;
  currencyCode: string;
  currencySymbol: string;
  defaultMinStockLevel: number;
  units: string[];
  transactionReasons: string[];
  locations: string[];
  createdAt: Date;
  updatedAt: Date;
}

const AppSettingsSchema = new Schema<IAppSettings>(
  {
    key: {
      type: String,
      default: 'global',
      unique: true,
    },
    companyName: {
      type: String,
      trim: true,
      default: 'Siriman Motor Works',
    },
    currencyCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: 'LKR',
    },
    currencySymbol: {
      type: String,
      trim: true,
      default: 'LKR',
    },
    defaultMinStockLevel: {
      type: Number,
      min: 0,
      default: 3,
    },
    units: {
      type: [String],
      default: [],
    },
    transactionReasons: {
      type: [String],
      default: [],
    },
    locations: {
      type: [String],
      default: [],
    },
  },
  { timestamps: true }
);

const AppSettings: Model<IAppSettings> =
  (mongoose.models.AppSettings as Model<IAppSettings>) ||
  mongoose.model<IAppSettings>('AppSettings', AppSettingsSchema);

export default AppSettings;
