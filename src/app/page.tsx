'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api-client';
import { useAppContext } from '@/components/AppContext';
import NotificationBell from '@/components/NotificationBell';
import type { CategoryDTO } from '@/types/inventory';

export default function HomePage() {
  const { settings } = useAppContext();
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .getCategories()
      .then((data) => {
        if (active) setCategories(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const totalModels = categories.reduce((acc, c) => acc + c.variantCount, 0);
  const totalUnits = categories.reduce((acc, c) => acc + c.totalStock, 0);

  return (
    <div className="space-y-5">
      <div className="bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#334155] rounded-b-[28px] lg:rounded-3xl px-5 pt-6 pb-7 text-white shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {settings?.companyName || 'StockFlow'}
            </h1>
            <p className="text-sm text-white/90 mt-0.5">
              {totalModels} {totalModels === 1 ? 'model' : 'models'} · {totalUnits} units in stock
            </p>
          </div>
          <NotificationBell />
        </div>
      </div>

      <div className="px-4 lg:px-0">
        {loading && categories.length === 0 ? (
          <div className="bg-white rounded-2xl p-10 text-center text-sm text-slate-500 shadow-xs">
            Loading categories...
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
                    ) : null}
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
