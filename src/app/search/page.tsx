'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { RefreshCw, ScanBarcode, Search as SearchIcon } from 'lucide-react';
import { api } from '@/lib/api-client';
import { useAppContext } from '@/components/AppContext';
import BarcodeScannerModal from '@/components/BarcodeScannerModal';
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
  const { settings, notify } = useAppContext();
  const [query, setQuery] = useState('');
  const [allVariants, setAllVariants] = useState<VariantDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [scannerOpen, setScannerOpen] = useState(false);
  const currency = settings?.currencySymbol || 'LKR';

  const loadVariants = async () => {
    setLoading(true);
    try {
      const data = await api.getVariants({}, true);
      setAllVariants(data);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load models', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    api
      .getVariants()
      .then((data) => {
        if (active) setAllVariants(data);
      })
      .catch((err) => {
        if (active) notify(err instanceof Error ? err.message : 'Failed to load models', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [notify]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allVariants;
    return allVariants.filter(
      (v) =>
        v.sizeName.toLowerCase().includes(q) ||
        (v.partNumber || '').toLowerCase().includes(q) ||
        (v.barcode || '').toLowerCase().includes(q) ||
        (v.location || '').toLowerCase().includes(q) ||
        (v.brand || '').toLowerCase().includes(q) ||
        (v.category?.name || '').toLowerCase().includes(q) ||
        (v.subcategory?.name || '').toLowerCase().includes(q)
    );
  }, [allVariants, query]);

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#334155] rounded-b-[28px] lg:rounded-3xl px-5 pt-6 pb-6 text-white shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Search</h1>
            <p className="text-xs text-white/80 mt-0.5">
              {results.length} {results.length === 1 ? 'model' : 'models'}
            </p>
          </div>
          <button
            type="button"
            onClick={loadVariants}
            disabled={loading}
            className="p-2 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors disabled:opacity-50"
            aria-label="Refresh models"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search models, barcodes, part numbers, locations, or brands..."
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white text-slate-900 text-sm placeholder:text-slate-400 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-[#d97706] hover:bg-[#b45309] text-white text-xs font-semibold shrink-0 transition-colors"
            aria-label="Scan barcode to search"
          >
            <ScanBarcode className="w-4 h-4" />
            <span className="hidden sm:inline">Scan</span>
          </button>
        </div>
      </div>

      <div className="px-4 lg:px-0">
        {loading && allVariants.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center text-sm text-slate-500">
            Loading models...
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
                      <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                        <h2 className="font-bold text-base text-slate-900 truncate">{v.sizeName}</h2>
                        {v.location && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700 shrink-0">
                            {v.location}
                          </span>
                        )}
                      </div>
                      <span className="text-xl font-bold text-slate-900 leading-none shrink-0">
                        {v.currentStock}
                      </span>
                    </div>

                    <p className="text-[11px] font-medium text-[#d97706] truncate mt-0.5">
                      {[v.category?.name, v.subcategory?.name, v.brand].filter(Boolean).join(' · ')}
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

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={(code) => setQuery(code)}
        title="Scan Barcode to Search"
      />
    </div>
  );
}
