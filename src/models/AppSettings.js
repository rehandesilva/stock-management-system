import mongoose from 'mongoose';

const AppSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'global',
      unique: true,
    },
    companyName: {
      type: String,
      trim: true,
      default: '',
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
      default: 5,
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

export default mongoose.models.AppSettings || mongoose.model('AppSettings', AppSettingsSchema);
