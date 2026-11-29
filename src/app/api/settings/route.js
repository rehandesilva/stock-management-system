import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import AppSettings from '@/models/AppSettings';
import { handleApiError } from '@/lib/api-utils';

export async function GET() {
  try {
    await connectDB();
    let settings = await AppSettings.findOne({ key: 'global' }).lean();
    if (!settings) {
      settings = await AppSettings.create({ key: 'global' });
    } else if (settings.currencySymbol === '$' || settings.currencySymbol === 'Rs.') {
      settings = await AppSettings.findOneAndUpdate(
        { key: 'global' },
        { $set: { currencySymbol: 'LKR' } },
        { new: true }
      ).lean();
    }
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
      companyName: body.companyName ?? '',
      currencyCode: body.currencyCode ?? 'LKR',
      currencySymbol: body.currencySymbol ?? 'LKR',
      defaultMinStockLevel: Number(body.defaultMinStockLevel ?? 5),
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

    return NextResponse.json(settings);
  } catch (error) {
    return handleApiError(error);
  }
}
