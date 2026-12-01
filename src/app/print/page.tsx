'use client';

import React, { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { api } from '@/lib/api-client';
import { useAppContext } from '@/components/AppContext';
import type { VariantDTO } from '@/types/inventory';

export default function PrintPage() {
  const { settings } = useAppContext();
  const [variants, setVariants] = useState<VariantDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const currency = settings?.currencySymbol || 'LKR';

  useEffect(() => {
    let active = true;
    api
      .getVariants()
      .then((data) => {
        if (active) setVariants(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-4">
      <div className="no-print bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#334155] rounded-b-[28px] lg:rounded-3xl px-5 pt-6 pb-6 text-white shadow-sm flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Print Report</h1>
          <p className="text-xs text-white/90 mt-0.5">Printable stock summary from MongoDB</p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-[#0f172a] text-xs font-bold shadow-xs hover:bg-slate-50"
        >
          <Printer className="w-4 h-4" />
          Print
        </button>
      </div>

      <div className="px-4 lg:px-0">
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-bold text-slate-900">
              {settings?.companyName || 'Stock'} — Inventory Sheet
            </h2>
            <span className="text-xs text-slate-500">{new Date().toLocaleDateString()}</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Category</th>
                  <th className="px-4 py-2.5 font-semibold">Part No.</th>
                  <th className="px-4 py-2.5 font-semibold">Brand</th>
                  <th className="px-4 py-2.5 font-semibold">Model / Size</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Price</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Stock</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Min</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Loading stock sheet...
                    </td>
                  </tr>
                ) : variants.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No models in inventory.
                    </td>
                  </tr>
                ) : (
                  variants.map((v) => (
                    <tr key={v._id}>
                      <td className="px-4 py-2.5 text-slate-600">{v.category?.name || '—'}</td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-500">
                        {v.partNumber || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{v.brand || '—'}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{v.sizeName}</td>
                      <td className="px-4 py-2.5 text-right text-slate-700">
                        {currency} {Number(v.unitPrice || 0).toLocaleString()}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-bold ${
                          v.currentStock <= v.minStockCount ? 'text-rose-600' : 'text-slate-900'
                        }`}
                      >
                        {v.currentStock}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-500">{v.minStockCount}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
