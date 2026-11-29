'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api-client';
import CategoryCardsGrid from '@/components/CategoryCardsGrid';
import type { CategoryDTO } from '@/types/inventory';

export default function InventoryCategoriesPage() {
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getCategories();
      setCategories(data);
    } finally {
      setLoading(false);
    }
  }, []);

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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Inventory Categories</h1>
        <p className="text-sm text-slate-500">
          Select a category to view and manage its sizes/variants
        </p>
      </div>

      {loading && categories.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
          Loading categories...
        </div>
      ) : (
        <CategoryCardsGrid categories={categories} onReload={loadCategories} allowManage />
      )}
    </div>
  );
}
