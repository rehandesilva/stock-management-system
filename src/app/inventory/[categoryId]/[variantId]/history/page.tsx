'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowDownRight, ArrowLeft, ArrowUpRight, History } from 'lucide-react';
import { api } from '@/lib/api-client';
import type { StockTransactionDTO, TransactionType, VariantDTO } from '@/types/inventory';

export default function VariantHistoryPage() {
  const params = useParams<{ categoryId: string; variantId: string }>();
  const { categoryId, variantId } = params;

  const [variant, setVariant] = useState<VariantDTO | null>(null);
  const [transactions, setTransactions] = useState<StockTransactionDTO[]>([]);
  const [filterType, setFilterType] = useState<TransactionType | ''>('');
  const [loading, setLoading] = useState(true);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const [varData, txData] = await Promise.all([
        api.getVariant(variantId),
        api.getTransactions({ variantId, type: filterType }),
      ]);
      setVariant(varData);
      setTransactions(txData);
    } finally {
      setLoading(false);
    }
  }, [variantId, filterType]);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.getVariant(variantId),
      api.getTransactions({ variantId, type: filterType }),
    ])
      .then(([varData, txData]) => {
        if (!active) return;
        setVariant(varData);
        setTransactions(txData);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [variantId, filterType]);

  const categoryName = variant?.category?.name || 'Category';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href={`/inventory/${categoryId}?variant=${variantId}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to {categoryName}
          </Link>
          <div className="flex items-center gap-2.5">
            <History className="w-6 h-6 text-indigo-600" />
            <h1 className="text-2xl font-bold text-slate-900">
              {categoryName} — {variant?.sizeName || 'Loading...'} History
            </h1>
          </div>
          {variant && (
            <p className="text-sm text-slate-500">
              Current Stock: <span className="font-semibold text-slate-900">{variant.currentStock}</span>{' '}
              · Min Limit: <span className="font-semibold text-slate-900">{variant.minStockCount}</span>
            </p>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium uppercase text-slate-500 mr-1">Filter:</span>
          {[
            { value: '' as const, label: 'All' },
            { value: 'IN' as const, label: 'Stock In' },
            { value: 'OUT' as const, label: 'Stock Out' },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => setFilterType(opt.value)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                filterType === opt.value
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={loadHistory}
          className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
        >
          Refresh
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Type</th>
                <th className="px-5 py-3.5 font-semibold">Date</th>
                <th className="px-5 py-3.5 font-semibold text-right">Quantity</th>
                <th className="px-5 py-3.5 font-semibold text-right">Stock Change</th>
                <th className="px-5 py-3.5 font-semibold">Invoice / Customer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && transactions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center text-slate-500">
                    Loading transaction history...
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center text-slate-500">
                    No transactions recorded for this size yet.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => {
                  const isIn = tx.type === 'IN';
                  return (
                    <tr key={tx._id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                            isIn
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {isIn ? (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          ) : (
                            <ArrowDownRight className="w-3.5 h-3.5" />
                          )}
                          {isIn ? 'Stock In' : 'Stock Out'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-slate-700 whitespace-nowrap">{tx.date}</td>
                      <td
                        className={`px-5 py-3.5 text-right font-bold ${
                          isIn ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {isIn ? '+' : '-'}
                        {tx.quantity}
                      </td>
                      <td className="px-5 py-3.5 text-right text-xs text-slate-500">
                        {tx.previousStock} → {tx.newStock}
                      </td>
                      <td className="px-5 py-3.5 text-slate-700">
                        {isIn ? (
                          <span>
                            <span className="text-xs text-slate-400 mr-1">Invoice:</span>
                            <span className="font-medium">{tx.invoiceNumber || '—'}</span>
                          </span>
                        ) : (
                          <span>
                            <span className="text-xs text-slate-400 mr-1">Customer:</span>
                            <span className="font-medium">{tx.customerName || '—'}</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
