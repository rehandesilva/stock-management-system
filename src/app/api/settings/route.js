import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import AppSettings from '@/models/AppSettings';
import { handleApiError } from '@/lib/api-utils';
import { getCachedSettings, invalidateSettingsCache } from '@/lib/server-data';

export async function GET() {
  try {
    const settings = await getCachedSettings();
    return NextResponse.json(settings);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request) {
  try {
    await connectDB();
    const body = await request.json();

    const update = {
      companyName: body.companyName ?? 'Siriman Motor Works',
      currencyCode: body.currencyCode ?? 'LKR',
      currencySymbol: body.currencySymbol ?? 'LKR',
      defaultMinStockLevel: Number(body.defaultMinStockLevel ?? 3),
      units: Array.isArray(body.units)
        ? body.units.map((u) => String(u).trim()).filter(Boolean)
        : [],
      transactionReasons: Array.isArray(body.transactionReasons)
        ? body.transactionReasons.map((r) => String(r).trim()).filter(Boolean)
        : [],
      locations: Array.isArray(body.locations)
        ? body.locations.map((l) => String(l).trim()).filter(Boolean)
        : [],
    };

    const settings = await AppSettings.findOneAndUpdate(
      { key: 'global' },
      { $set: update },
      { new: true, upsert: true, runValidators: true }
    ).lean();

    invalidateSettingsCache();
    return NextResponse.json(settings);
  } catch (error) {
    return handleApiError(error);
  }
}
