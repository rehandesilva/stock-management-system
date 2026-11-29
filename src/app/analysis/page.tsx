'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Flame, Layers, Package } from 'lucide-react';
import { api } from '@/lib/api-client';
import type { DashboardSummaryDTO } from '@/types/inventory';

export default function AnalysisPage() {
  const [data, setData] = useState<DashboardSummaryDTO | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .getDashboard()
      .then((res) => {
        if (active) setData(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const totals = data?.totals || {
    totalCategories: 0,
    totalVariants: 0,
    totalStock: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
  };

  const fastMoving = data?.fastMovingItems || [];
  const lowStock = data?.lowStockAlerts || [];

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#334155] rounded-b-[28px] px-5 pt-6 pb-6 text-white shadow-sm">
        <h1 className="text-2xl font-bold tracking-tight">Analysis</h1>
        <p className="text-xs text-white/90 mt-1">
          Fast-moving items & low-stock alerts from MongoDB
        </p>
      </div>

      <div className="px-4 space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-white rounded-2xl p-3.5 shadow-xs border border-slate-100">
            <Layers className="w-4 h-4 text-[#d97706] mb-1.5" />
            <p className="text-xl font-bold text-slate-900">{totals.totalCategories}</p>
            <p className="text-[11px] text-slate-500">Categories</p>
          </div>
          <div className="bg-white rounded-2xl p-3.5 shadow-xs border border-slate-100">
            <Package className="w-4 h-4 text-emerald-600 mb-1.5" />
            <p className="text-xl font-bold text-slate-900">{totals.totalStock}</p>
            <p className="text-[11px] text-slate-500">Units in stock</p>
          </div>
          <div className="bg-white rounded-2xl p-3.5 shadow-xs border border-slate-100">
            <AlertTriangle className="w-4 h-4 text-rose-600 mb-1.5" />
            <p className="text-xl font-bold text-slate-900">{totals.lowStockCount}</p>
            <p className="text-[11px] text-slate-500">Low stock</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 shadow-xs border border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-[#d97706]" />
              Fast-Moving Items (Top 10)
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
              {fastMoving.length} items
            </span>
          </div>

          {loading ? (
            <p className="text-xs text-slate-500 py-4 text-center">Loading...</p>
          ) : fastMoving.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              No outgoing stock movements recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {fastMoving.map((item, idx) => (
                <Link
                  key={item.variantId}
                  href={`/inventory/${item.categoryId}/${item.variantId}`}
                  className="py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 rounded-lg px-2 -mx-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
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
                          .join(' · ')}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                      {item.totalOut} out
                    </span>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Stock: {item.currentStock}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl p-4 shadow-xs border border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              Low-Stock Items
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-700">
              {lowStock.length} items
            </span>
          </div>

          {loading ? (
            <p className="text-xs text-slate-500 py-4 text-center">Loading...</p>
          ) : lowStock.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              All models are above their reorder limits.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {lowStock.map((a) => (
                <Link
                  key={a.variantId}
                  href={`/inventory/${a.categoryId}/${a.variantId}`}
                  className="py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 rounded-lg px-2 -mx-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {a.sizeName}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {[a.categoryName, a.brand, a.partNumber ? `#${a.partNumber}` : '']
                        .filter(Boolean)
                        .join(' · ')}{' '}
                      · Reorder at {a.minStockCount}
                    </p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-700 shrink-0">
                    {a.currentStock} left
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
