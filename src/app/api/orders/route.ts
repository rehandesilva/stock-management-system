import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import PurchaseOrder from '@/models/PurchaseOrder';
import { handleApiError } from '@/lib/api-utils';
import { getCachedOrders, invalidateOrdersCache } from '@/lib/server-data';

export async function GET() {
  try {
    const orders = await getCachedOrders();
    return NextResponse.json(orders);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await connectDB();
    const body = await request.json();

    const companyName = String(body.companyName || '').trim();
    if (!companyName) {
      return NextResponse.json(
        { error: 'Company / Supplier name is required.' },
        { status: 400 }
      );
    }

    const orderDate = String(body.orderDate || new Date().toISOString().slice(0, 10)).trim();
    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) {
      return NextResponse.json(
        { error: 'Select at least one item to save.' },
        { status: 400 }
      );
    }

    const formattedItems = items.map(
      (item: {
        variantId: string;
        categoryId?: string;
        categoryName: string;
        sizeName: string;
        partNumber?: string;
        brand?: string;
        orderedQty: number;
      }) => ({
        variantId: item.variantId,
        categoryId: item.categoryId || '',
        categoryName: item.categoryName,
        sizeName: item.sizeName,
        partNumber: item.partNumber || '',
        brand: item.brand || '',
        orderedQty: Math.max(1, Number(item.orderedQty || 1)),
        receivedQty: 0,
        arrived: true,
      })
    );

    const order = await PurchaseOrder.create({
      companyName,
      orderDate,
      status: 'PENDING',
      items: formattedItems,
    });

    invalidateOrdersCache();
    return NextResponse.json(order, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
