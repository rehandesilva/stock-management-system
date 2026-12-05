import { NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import PurchaseOrder from '@/models/PurchaseOrder';
import Variant from '@/models/Variant';
import StockTransaction from '@/models/StockTransaction';
import { handleApiError } from '@/lib/api-utils';
import { invalidateInventoryCache, invalidateOrdersCache } from '@/lib/server-data';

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

    if (order.status === 'RESTOCKED') {
      return NextResponse.json(
        { error: 'This order record has already been restocked.' },
        { status: 400 }
      );
    }

    const restockDate = String(
      body.restockDate || new Date().toISOString().slice(0, 10)
    ).trim();
    const invoiceNumber = String(body.invoiceNumber || '').trim();

    if (!restockDate) {
      return NextResponse.json({ error: 'Arrival date is required.' }, { status: 400 });
    }
    if (!invoiceNumber) {
      return NextResponse.json({ error: 'Invoice number is required.' }, { status: 400 });
    }

    const incomingItems = Array.isArray(body.items) ? body.items : [];
    const incomingMap = new Map<
      string,
      { arrived: boolean; receivedQty: number }
    >();

    for (const item of incomingItems) {
      incomingMap.set(String(item.variantId), {
        arrived: Boolean(item.arrived),
        receivedQty: Math.max(0, Number(item.receivedQty || 0)),
      });
    }

    let restockedCount = 0;

    for (const orderItem of order.items) {
      const incoming = incomingMap.get(String(orderItem.variantId));
      const arrived = incoming ? incoming.arrived : false;
      const receivedQty = arrived && incoming ? incoming.receivedQty : 0;

      orderItem.arrived = arrived;
      orderItem.receivedQty = receivedQty;

      if (arrived && receivedQty > 0) {
        const variant = await Variant.findById(orderItem.variantId);
        if (variant) {
          const previousStock = variant.currentStock;
          const newStock = previousStock + receivedQty;
          variant.currentStock = newStock;
          await variant.save();
          console.log('[API][variants] POST /api/orders/[id]/restock -> variant.save', {
            orderId: id,
            variantId: String(variant._id),
            receivedQty,
            previousStock,
            newStock,
          });

          await StockTransaction.create({
            variantId: variant._id,
            type: 'IN',
            quantity: receivedQty,
            previousStock,
            newStock,
            date: restockDate,
            note: `${order.companyName} · ${invoiceNumber}`,
            invoiceNumber,
            customerName: '',
          });

          restockedCount += 1;
        } else {
          console.log('[API][variants] POST /api/orders/[id]/restock -> Variant.findById not found', {
            orderId: id,
            variantId: String(orderItem.variantId),
          });
        }
      }
    }

    if (restockedCount === 0) {
      return NextResponse.json(
        { error: 'Check at least one arrived item with quantity greater than 0.' },
        { status: 400 }
      );
    }

    order.status = 'RESTOCKED';
    order.restockDate = restockDate;
    order.invoiceNumber = invoiceNumber;
    await order.save();
    invalidateInventoryCache();
    invalidateOrdersCache();

    return NextResponse.json(order.toObject());
  } catch (error) {
    return handleApiError(error);
  }
}
