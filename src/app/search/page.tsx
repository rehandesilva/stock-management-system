'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Search as SearchIcon } from 'lucide-react';
import { api } from '@/lib/api-client';
import { useAppContext } from '@/components/AppContext';
import type { VariantDTO } from '@/types/inventory';

function getStockStatus(current: number, min: number) {
  if (current <= min) {
    return { label: 'Low', pill: 'bg-rose-100 text-rose-700', bar: 'bg-rose-500' };
  }
  if (current <= min * 1.5) {
    return { label: 'Medium', pill: 'bg-amber-100 text-amber-700', bar: 'bg-amber-400' };
  }
  return { label: 'Good', pill: 'bg-emerald-100 text-emerald-700', bar: 'bg-emerald-500' };
}

export default function SearchPage() {
  const { settings } = useAppContext();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<VariantDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const currency = settings?.currencySymbol || 'LKR';

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      api
        .getVariants({ search: query.trim() })
        .then((data) => {
          if (active) setResults(data);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 150);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#334155] rounded-b-[28px] lg:rounded-3xl px-5 pt-6 pb-6 text-white shadow-sm space-y-3">
        <h1 className="text-2xl font-bold tracking-tight">Search</h1>
        <div className="relative">
          <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search models, part numbers, or brands..."
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white text-slate-900 text-sm placeholder:text-slate-400 focus:outline-none"
          />
        </div>
      </div>

      <div className="px-4 lg:px-0">
        {loading && results.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center text-sm text-slate-500">
            Searching...
          </div>
        ) : results.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center text-sm text-slate-500">
            No matching models found.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
            {results.map((v) => {
              const status = getStockStatus(v.currentStock, v.minStockCount);
              const targetMax = Math.max(v.minStockCount * 2, v.currentStock, 1);
              const pct = Math.min(100, Math.round((v.currentStock / targetMax) * 100));

              return (
                <Link
                  key={v._id}
                  href={`/inventory/${v.categoryId}/${v._id}`}
                  className="bg-white rounded-2xl p-4 shadow-xs border border-slate-100 hover:shadow-md transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-bold text-base text-slate-900 truncate">{v.sizeName}</h2>
                      <span className="text-xl font-bold text-slate-900 leading-none shrink-0">
                        {v.currentStock}
                      </span>
                    </div>

                    <p className="text-[11px] font-medium text-[#d97706] truncate mt-0.5">
                      {[v.category?.name, v.brand].filter(Boolean).join(' · ')}
                    </p>

                    {v.partNumber && (
                      <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                        #{v.partNumber}
                      </p>
                    )}

                    <p className="text-xs text-slate-500 mt-1">
                      {currency} {Number(v.unitPrice || 0).toLocaleString()}
                    </p>
                  </div>

                  <div className="mt-3 space-y-2">
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${status.pill}`}
                    >
                      {status.label}
                    </span>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${status.bar}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
