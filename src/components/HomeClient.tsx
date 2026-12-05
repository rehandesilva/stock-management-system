'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { api, seedClientCache } from '@/lib/api-client';
import { useAppContext } from '@/components/AppContext';
import NotificationBell from '@/components/NotificationBell';
import type { CategoryDTO, VariantDTO } from '@/types/inventory';

function getStockStatus(current: number, min: number) {
  if (current <= min) {
    return { label: 'Low', pill: 'bg-rose-100 text-rose-700', bar: 'bg-rose-500' };
  }
  if (current <= min * 1.5) {
    return { label: 'Medium', pill: 'bg-amber-100 text-amber-700', bar: 'bg-amber-400' };
  }
  return { label: 'Good', pill: 'bg-emerald-100 text-emerald-700', bar: 'bg-emerald-500' };
}

interface HomeClientProps {
  initialCategories?: CategoryDTO[];
  initialError?: string;
}

export default function HomeClient({ initialCategories, initialError = '' }: HomeClientProps) {
  const { settings, notify } = useAppContext();
  const [categories, setCategories] = useState<CategoryDTO[]>(initialCategories ?? []);
  const [variants, setVariants] = useState<VariantDTO[]>([]);
  const [searchingVariants, setSearchingVariants] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(!initialCategories && !initialError);
  const [fetchError, setFetchError] = useState(initialError);
  const currency = settings?.currencySymbol || 'LKR';

  const loadCategories = async (force = false) => {
    setLoading(true);
    setFetchError('');
    try {
      const cats = await api.getCategories(force);
      setCategories(cats);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load categories from database';
      setFetchError(msg);
      notify(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialCategories) {
      seedClientCache('/api/categories', initialCategories);
      return;
    }

    let active = true;
    api
      .getCategories()
      .then((cats) => {
        if (!active) return;
        setFetchError('');
        setCategories(cats);
      })
      .catch((err) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Failed to load categories from database';
        setFetchError(msg);
        notify(msg, 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialCategories, notify]);

  const trimmedQuery = searchQuery.trim();
  const lowerQuery = trimmedQuery.toLowerCase();

  useEffect(() => {
    if (!trimmedQuery) {
      return;
    }

    let active = true;
    const timer = setTimeout(() => {
      setSearchingVariants(true);
      api
        .getVariants({ search: trimmedQuery, limit: 30 })
        .then((vars) => {
          if (!active) return;
          setVariants(vars);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setSearchingVariants(false);
        });
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [trimmedQuery]);

  const totalModels = categories.reduce((acc, c) => acc + c.variantCount, 0);
  const totalUnits = categories.reduce((acc, c) => acc + c.totalStock, 0);

  const matchingModels = useMemo(() => {
    if (!lowerQuery) return [];
    return variants;
  }, [variants, lowerQuery]);

  const matchingCategories = useMemo(() => {
    if (!lowerQuery) return categories;
    return categories.filter((c) => c.name.toLowerCase().includes(lowerQuery));
  }, [categories, lowerQuery]);

  return (
    <div className="space-y-5">
      <div className="bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#334155] rounded-b-[28px] lg:rounded-3xl px-5 pt-6 pb-7 text-white shadow-sm space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {settings?.companyName || 'Siriman Motor Works'}
            </h1>
            <p className="text-sm text-white/90 mt-0.5">
              {totalModels} {totalModels === 1 ? 'model' : 'models'} · {totalUnits} units in stock
            </p>
          </div>
          <NotificationBell />
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              const next = e.target.value;
              setSearchQuery(next);
              if (!next.trim()) {
                setVariants([]);
                setSearchingVariants(false);
              }
            }}
            placeholder="Search categories, models, part numbers, or brands..."
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white text-slate-900 text-sm placeholder:text-slate-400 focus:outline-none"
          />
        </div>
      </div>

      <div className="px-4 lg:px-0 space-y-5">
        {trimmedQuery ? (
          <>
            {matchingCategories.length > 0 && (
              <div className="space-y-2.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Categories ({matchingCategories.length})
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5 sm:gap-4">
                  {matchingCategories.map((cat) => {
                    const hasLow = cat.lowStockCount > 0;
                    return (
                      <Link
                        key={cat._id}
                        href={`/inventory/${cat._id}`}
                        className="bg-white rounded-2xl p-4 shadow-xs border border-slate-100 hover:shadow-md transition-all block"
                      >
                        <div className="mb-2.5">
                          {cat.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={cat.imageUrl}
                              alt={cat.name}
                              className="w-10 h-10 rounded-xl object-cover border border-slate-100"
                            />
                          ) : (
                            <span
                              className="inline-block w-6 h-6 rounded-full"
                              style={{ backgroundColor: cat.color || '#d97706' }}
                            />
                          )}
                        </div>
                        <h3 className="font-bold text-base text-slate-900 truncate">{cat.name}</h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {cat.variantCount} {cat.variantCount === 1 ? 'model' : 'models'} ·{' '}
                          {cat.totalStock} units
                        </p>
                        <div className="mt-3">
                          {hasLow ? (
                            <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#e13b3b] text-white">
                              {cat.lowStockCount} low
                            </span>
                          ) : (
                            <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#10a352] text-white">
                              All good
                            </span>
                          )}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Models ({matchingModels.length})
              </h2>
              {searchingVariants && matchingModels.length === 0 ? (
                <div className="bg-white rounded-2xl p-8 text-center text-sm text-slate-500 shadow-xs">
                  Searching models...
                </div>
              ) : matchingModels.length === 0 ? (
                <div className="bg-white rounded-2xl p-8 text-center text-sm text-slate-500 shadow-xs">
                  No matching models found.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
                  {matchingModels.map((v) => {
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
                            <h3 className="font-bold text-base text-slate-900 truncate">
                              {v.sizeName}
                            </h3>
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
          </>
        ) : loading && categories.length === 0 ? (
          <div className="bg-white rounded-2xl p-10 text-center text-sm text-slate-500 shadow-xs">
            Loading categories...
          </div>
        ) : fetchError && categories.length === 0 ? (
          <div className="bg-white rounded-2xl p-10 text-center space-y-3 shadow-xs border border-rose-200">
            <p className="text-sm font-medium text-rose-700">{fetchError}</p>
            <button
              type="button"
              onClick={() => loadCategories(true)}
              className="inline-flex items-center px-4 py-2 rounded-xl bg-[#d97706] text-white text-sm font-semibold"
            >
              Retry
            </button>
          </div>
        ) : categories.length === 0 ? (
          <div className="bg-white rounded-2xl p-10 text-center space-y-3 shadow-xs">
            <p className="text-sm text-slate-500">
              No categories yet. Add categories in Settings to get started.
            </p>
            <Link
              href="/settings"
              className="inline-flex items-center px-4 py-2 rounded-xl bg-[#d97706] text-white text-sm font-semibold"
            >
              Go to Settings
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5 sm:gap-4">
            {categories.map((cat) => {
              const hasLow = cat.lowStockCount > 0;
              return (
                <Link
                  key={cat._id}
                  href={`/inventory/${cat._id}`}
                  className="bg-white rounded-2xl p-4 shadow-xs border border-slate-100 hover:shadow-md transition-all block"
                >
                  <div className="mb-2.5">
                    {cat.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={cat.imageUrl}
                        alt={cat.name}
                        className="w-10 h-10 rounded-xl object-cover border border-slate-100"
                      />
                    ) : (
                      <span
                        className="inline-block w-6 h-6 rounded-full"
                        style={{ backgroundColor: cat.color || '#d97706' }}
                      />
                    )}
                  </div>

                  <h2 className="font-bold text-base text-slate-900 truncate">{cat.name}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {cat.variantCount} {cat.variantCount === 1 ? 'model' : 'models'} ·{' '}
                    {cat.totalStock} units
                  </p>

                  <div className="mt-3">
                    {hasLow ? (
                      <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#e13b3b] text-white">
                        {cat.lowStockCount} low
                      </span>
                    ) : (
                      <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#10a352] text-white">
                        All good
                      </span>
                    )}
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
