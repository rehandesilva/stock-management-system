import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import PurchaseOrder from '@/models/PurchaseOrder';
import { handleApiError } from '@/lib/api-utils';
import { invalidateOrdersCache } from '@/lib/server-data';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();
    const { id } = await params;
    const order = await PurchaseOrder.findById(id).lean();
    if (!order) {
      return NextResponse.json({ error: 'Order record not found.' }, { status: 404 });
    }
    return NextResponse.json(order);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();
    const { id } = await params;
    const deleted = await PurchaseOrder.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: 'Order record not found.' }, { status: 404 });
    }
    invalidateOrdersCache();
    return NextResponse.json({ message: 'Order record deleted.' });
  } catch (error) {
    return handleApiError(error);
  }
}
