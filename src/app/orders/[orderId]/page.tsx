'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  CheckCircle2,
  ChevronLeft,
  CreditCard,
  FileDown,
  PackageCheck,
  Share2,
} from 'lucide-react';
import { api } from '@/lib/api-client';
import { generateOrderPdf, shareOrderPdfWhatsApp } from '@/lib/order-pdf';
import { useAppContext } from '@/components/AppContext';
import type { PaymentMethod, PurchaseOrderDTO } from '@/types/inventory';

interface ArrivalDraft {
  arrived: boolean;
  receivedQty: string;
}

export default function OrderDetailPage() {
  const params = useParams<{ orderId: string }>();
  const orderId = params.orderId;
  const { settings, notify, refreshGlobal } = useAppContext();

  const [order, setOrder] = useState<PurchaseOrderDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [arrivals, setArrivals] = useState<Record<string, ArrivalDraft>>({});
  const [restockDate, setRestockDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [restocking, setRestocking] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState('');

  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState('');

  const currency = settings?.currencySymbol || 'LKR';

  const initArrivals = (ord: PurchaseOrderDTO) => {
    const next: Record<string, ArrivalDraft> = {};
    for (const item of ord.items) {
      next[item.variantId] = {
        arrived: true,
        receivedQty: String(item.orderedQty),
      };
    }
    setArrivals(next);
  };

  const loadOrder = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getOrder(orderId);
      setOrder(data);
      initArrivals(data);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load order record', 'error');
    } finally {
      setLoading(false);
    }
  }, [orderId, notify]);

  useEffect(() => {
    let active = true;
    api
      .getOrder(orderId)
      .then((data) => {
        if (!active) return;
        setOrder(data);
        initArrivals(data);
      })
      .catch((err) => {
        if (active) notify(err instanceof Error ? err.message : 'Failed to load order record', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orderId, notify]);

  const handleDownloadPdf = async () => {
    if (!order) return;
    const { doc, filename } = await generateOrderPdf({
      storeName: settings?.companyName || 'Workshop Stock',
      companyName: order.companyName,
      date: order.orderDate,
      invoiceNumber: order.invoiceNumber,
      items: order.items.map((i) => ({
        categoryName: i.categoryName,
        sizeName: i.sizeName,
        partNumber: i.partNumber,
        brand: i.brand,
        qty: order.status === 'RESTOCKED' ? i.receivedQty : i.orderedQty,
      })),
    });
    doc.save(filename);
    notify(`Downloaded ${filename}`, 'success');
  };

  const handleShareWhatsApp = async () => {
    if (!order) return;
    setSharing(true);
    try {
      const result = await shareOrderPdfWhatsApp({
        storeName: settings?.companyName || 'Workshop Stock',
        companyName: order.companyName,
        date: order.orderDate,
        invoiceNumber: order.invoiceNumber,
        items: order.items.map((i) => ({
          categoryName: i.categoryName,
          sizeName: i.sizeName,
          partNumber: i.partNumber,
          brand: i.brand,
          qty: order.status === 'RESTOCKED' ? i.receivedQty : i.orderedQty,
        })),
      });
      notify(
        result === 'shared'
          ? 'PDF shared successfully.'
          : 'PDF downloaded. Attach it in the opened WhatsApp chat.',
        'success'
      );
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      notify(err instanceof Error ? err.message : 'Failed to share PDF', 'error');
    } finally {
      setSharing(false);
    }
  };

  const handleRestock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setError('');
    setRestocking(true);
    try {
      const payloadItems = order.items.map((item) => {
        const draft = arrivals[item.variantId] || {
          arrived: false,
          receivedQty: '0',
        };
        return {
          variantId: item.variantId,
          arrived: draft.arrived,
          receivedQty: draft.arrived ? Math.max(0, Number(draft.receivedQty || 0)) : 0,
        };
      });

      const updated = await api.restockOrder(order._id, {
        restockDate,
        invoiceNumber: invoiceNumber.trim(),
        items: payloadItems,
      });
      setOrder(updated);
      await refreshGlobal();
      notify(`Stock updated for ${order.companyName} (Inv: ${invoiceNumber.trim()}).`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to restock items');
    } finally {
      setRestocking(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || order.paymentRecorded) return;
    setPaymentError('');
    const parsedAmount = paymentAmount.trim() === '' ? 0 : Number(paymentAmount);
    if (Number.isNaN(parsedAmount) || parsedAmount < 0) {
      setPaymentError('Please enter a valid payment amount.');
      return;
    }

    setSavingPayment(true);
    try {
      const updated = await api.recordOrderPayment(order._id, {
        paymentDate,
        paymentMethod,
        paymentAmount: parsedAmount,
        paymentReference: paymentReference.trim(),
      });
      setOrder(updated);
      notify(`Payment recorded (${paymentMethod}).`, 'success');
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : 'Failed to record payment');
    } finally {
      setSavingPayment(false);
    }
  };

  const isRestocked = order?.status === 'RESTOCKED';

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#334155] rounded-b-[28px] lg:rounded-3xl px-5 pt-5 pb-6 text-white shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-3">
          <Link
            href="/analysis"
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/25 hover:bg-white/35 text-xs font-semibold text-white"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Analysis
          </Link>
        </div>

        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {order?.companyName || (loading ? 'Loading...' : 'Order Record')}
            </h1>
            {order && (
              <p className="text-xs text-white/90 mt-1">
                Order Date: {order.orderDate} · {order.items.length} items
              </p>
            )}
          </div>
          {order && (
            <span
              className={`px-3 py-1 rounded-full text-xs font-semibold ${isRestocked ? 'bg-emerald-500 text-white' : 'bg-[#d97706] text-white'
                }`}
            >
              {isRestocked ? 'Restocked' : 'Pending'}
            </span>
          )}
        </div>
      </div>

      {loading && !order ? (
        <div className="px-4">
          <div className="bg-white rounded-2xl p-10 text-center text-sm text-slate-500">
            Loading order record...
          </div>
        </div>
      ) : !order ? (
        <div className="px-4">
          <div className="bg-white rounded-2xl p-10 text-center text-sm text-slate-500">
            Order record not found.
          </div>
        </div>
      ) : (
        <div className="px-4 lg:px-0 space-y-4">
          <div className="bg-white rounded-2xl p-4 shadow-xs border border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Export / Share Order</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700"
              >
                <FileDown className="w-3.5 h-3.5" />
                Download PDF
              </button>
              <button
                type="button"
                onClick={handleShareWhatsApp}
                disabled={sharing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-semibold disabled:opacity-50"
              >
                <Share2 className="w-3.5 h-3.5" />
                {sharing ? 'Preparing...' : 'Share PDF on WhatsApp'}
              </button>
            </div>
          </div>

          {isRestocked && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center gap-3 text-emerald-900">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <div className="text-xs">
                <p className="font-bold">Stock Restocked</p>
                <p className="mt-0.5">
                  Arrival Date: <span className="font-semibold">{order.restockDate}</span> · Invoice:{' '}
                  <span className="font-semibold">{order.invoiceNumber}</span>
                </p>
              </div>
            </div>
          )}

          {isRestocked &&
            (order.paymentRecorded ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 text-emerald-600" />
                    Payment Recorded
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700">
                    {order.paymentMethod}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-slate-600 pt-1">
                  <div>
                    <span className="text-slate-400">Payment Date: </span>
                    <span className="font-semibold text-slate-900">{order.paymentDate}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Amount: </span>
                    <span className="font-semibold text-slate-900">
                      {currency} {Number(order.paymentAmount || 0).toLocaleString()}
                    </span>
                  </div>
                  {order.paymentReference && (
                    <div>
                      <span className="text-slate-400">Reference: </span>
                      <span className="font-semibold text-slate-900">{order.paymentReference}</span>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleRecordPayment}
                className="bg-white border border-slate-100 rounded-2xl p-4 shadow-xs space-y-3"
              >
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 text-[#d97706]" />
                    Payment Details (One-Time Entry)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Record payment for this restocked order. Once saved, it cannot be changed.
                  </p>
                </div>

                {paymentError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
                    {paymentError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Payment Method *
                    </label>
                    <select
                      required
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                    >
                      <option value="Cash">Cash</option>
                      <option value="Online">Online</option>
                      <option value="Cheque">Cheque</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Payment Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Amount ({currency}) *
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">
                        {currency}
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        required
                        value={paymentAmount}
                        onChange={(e) => setPaymentAmount(e.target.value.replace(/[^0-9.]/g, ''))}
                        placeholder="0"
                        className="w-full pl-11 pr-3 py-2 rounded-xl border border-slate-200 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Reference / Cheque No. (optional)
                    </label>
                    <input
                      value={paymentReference}
                      onChange={(e) => setPaymentReference(e.target.value)}
                      placeholder="e.g. CHQ-4412 or TXN ID"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={savingPayment}
                    className="px-4 py-2.5 rounded-xl bg-[#0f172a] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {savingPayment ? 'Saving Payment...' : 'Save One-Time Payment'}
                  </button>
                </div>
              </form>
            ))}

          <form
            onSubmit={handleRestock}
            className="bg-white rounded-2xl p-4 shadow-xs border border-slate-100 space-y-4"
          >
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {isRestocked ? 'Order Items Summary' : 'Check Arrived Items & Adjust Quantities'}
              </h2>
              {!isRestocked && (
                <p className="text-xs text-slate-500 mt-0.5">
                  Tick each item that arrived, adjust the received quantity if needed, then click
                  Restock.
                </p>
              )}
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
                {error}
              </div>
            )}

            <div className="divide-y divide-slate-100">
              {order.items.map((item) => {
                const draft = arrivals[item.variantId] || {
                  arrived: true,
                  receivedQty: String(item.orderedQty),
                };

                return (
                  <div
                    key={item.variantId}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      {!isRestocked && (
                        <input
                          type="checkbox"
                          checked={draft.arrived}
                          onChange={(e) =>
                            setArrivals((prev) => ({
                              ...prev,
                              [item.variantId]: {
                                ...draft,
                                arrived: e.target.checked,
                              },
                            }))
                          }
                          aria-label={`Mark ${item.sizeName} arrived`}
                          className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 cursor-pointer shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {item.sizeName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {[
                            item.categoryName,
                            item.brand,
                            item.partNumber ? `#${item.partNumber}` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}{' '}
                          · Ordered: {item.orderedQty}
                        </p>
                      </div>
                    </div>

                    {isRestocked ? (
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 ${item.arrived && item.receivedQty > 0
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                          }`}
                      >
                        {item.arrived && item.receivedQty > 0
                          ? `Received: ${item.receivedQty}`
                          : 'Not arrived'}
                      </span>
                    ) : (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[11px] text-slate-500">Received</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          disabled={!draft.arrived}
                          value={draft.arrived ? draft.receivedQty : '0'}
                          onChange={(e) =>
                            setArrivals((prev) => ({
                              ...prev,
                              [item.variantId]: {
                                ...draft,
                                receivedQty: e.target.value.replace(/[^0-9]/g, ''),
                              },
                            }))
                          }
                          className="w-16 px-2 py-1 rounded-lg border border-slate-300 text-xs font-semibold text-center text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {!isRestocked && (
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Arrival Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={restockDate}
                      onChange={(e) => setRestockDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Invoice Number *
                    </label>
                    <input
                      required
                      value={invoiceNumber}
                      onChange={(e) => setInvoiceNumber(e.target.value)}
                      placeholder="e.g. INV-2026-045"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={restocking}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-2xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold disabled:opacity-50"
                >
                  <PackageCheck className="w-4 h-4" />
                  {restocking ? 'Restocking...' : 'Restock Checked Items'}
                </button>
              </div>
            )}
          </form>

          {order && !isRestocked && (
            <div className="text-center">
              <button
                type="button"
                onClick={loadOrder}
                className="text-xs text-slate-400 hover:text-slate-600"
              >
                Reset quantities
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
