import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import PurchaseOrder from '@/models/PurchaseOrder';
import { handleApiError } from '@/lib/api-utils';
import { invalidateOrdersCache } from '@/lib/server-data';

const ALLOWED_METHODS = ['Cash', 'Online', 'Cheque'] as const;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();
    const { id } = await params;
    const body = await request.json();

    const order = await PurchaseOrder.findById(id);
    if (!order) {
      return NextResponse.json({ error: 'Order record not found.' }, { status: 404 });
    }

    if (order.status !== 'RESTOCKED') {
      return NextResponse.json(
        { error: 'Payment can only be recorded after the order is restocked.' },
        { status: 400 }
      );
    }

    if (order.paymentRecorded) {
      return NextResponse.json(
        { error: 'Payment has already been recorded for this order.' },
        { status: 400 }
      );
    }

    const paymentDate = String(
      body.paymentDate || new Date().toISOString().slice(0, 10)
    ).trim();
    const paymentMethod = String(body.paymentMethod || '').trim();
    const paymentAmount = Number(body.paymentAmount ?? 0);
    const paymentReference = String(body.paymentReference || '').trim();

    if (!paymentDate) {
      return NextResponse.json({ error: 'Payment date is required.' }, { status: 400 });
    }

    if (!ALLOWED_METHODS.includes(paymentMethod as (typeof ALLOWED_METHODS)[number])) {
      return NextResponse.json(
        { error: 'Payment method must be Cash, Online, or Cheque.' },
        { status: 400 }
      );
    }

    if (Number.isNaN(paymentAmount) || paymentAmount < 0) {
      return NextResponse.json(
        { error: 'Payment amount must be 0 or greater.' },
        { status: 400 }
      );
    }

    order.paymentRecorded = true;
    order.paymentDate = paymentDate;
    order.paymentMethod = paymentMethod as 'Cash' | 'Online' | 'Cheque';
    order.paymentAmount = paymentAmount;
    order.paymentReference = paymentReference;
    await order.save();

    invalidateOrdersCache();

    return NextResponse.json(order.toObject());
  } catch (error) {
    return handleApiError(error);
  }
}
