'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { FileDown, Printer, Search, Share2, X } from 'lucide-react';
import { api } from '@/lib/api-client';
import { generateInventoryPdf, shareInventoryPdfWhatsApp } from '@/lib/order-pdf';
import { useAppContext } from '@/components/AppContext';
import type { CategoryDTO, VariantDTO } from '@/types/inventory';

export default function PrintPage() {
  const { settings, notify } = useAppContext();
  const [variants, setVariants] = useState<VariantDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedSubcategory, setSelectedSubcategory] = useState('');
  const [selectedBrand, setSelectedBrand] = useState('');
  const [stockStatus, setStockStatus] = useState<'' | 'low' | 'in' | 'out'>('');
  const [includePrice, setIncludePrice] = useState(true);
  const [sharing, setSharing] = useState(false);

  const currency = settings?.currencySymbol || 'LKR';

  useEffect(() => {
    let active = true;
    Promise.all([api.getVariants(), api.getCategories()])
      .then(([vars, cats]) => {
        if (!active) return;
        setVariants(vars);
        setCategories(cats);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const availableSubcategories = useMemo(() => {
    if (!selectedCategory) return [];
    const cat = categories.find((c) => c._id === selectedCategory);
    return cat?.subcategories || [];
  }, [categories, selectedCategory]);

  const availableBrands = useMemo(() => {
    const set = new Set<string>();
    for (const v of variants) {
      if (selectedCategory && v.categoryId !== selectedCategory) continue;
      if (v.brand?.trim()) set.add(v.brand.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [variants, selectedCategory]);

  const filteredVariants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return variants.filter((v) => {
      if (selectedCategory && v.categoryId !== selectedCategory) return false;
      if (selectedSubcategory && v.subcategoryId !== selectedSubcategory) return false;
      if (selectedBrand && (v.brand || '').trim() !== selectedBrand) return false;

      if (stockStatus === 'out' && v.currentStock !== 0) return false;
      if (stockStatus === 'low' && v.currentStock > v.minStockCount) return false;
      if (stockStatus === 'in' && v.currentStock <= v.minStockCount) return false;

      if (q) {
        const matches =
          v.sizeName.toLowerCase().includes(q) ||
          (v.partNumber || '').toLowerCase().includes(q) ||
          (v.brand || '').toLowerCase().includes(q) ||
          (v.category?.name || '').toLowerCase().includes(q) ||
          (v.subcategory?.name || '').toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });
  }, [
    variants,
    searchQuery,
    selectedCategory,
    selectedSubcategory,
    selectedBrand,
    stockStatus,
  ]);

  const hasFilters = Boolean(
    searchQuery || selectedCategory || selectedSubcategory || selectedBrand || stockStatus
  );

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedCategory('');
    setSelectedSubcategory('');
    setSelectedBrand('');
    setStockStatus('');
  };

  const toPdfItems = () =>
    filteredVariants.map((v) => ({
      categoryName: v.category?.name || '—',
      subcategoryName: v.subcategory?.name || '',
      partNumber: v.partNumber || '',
      brand: v.brand || '',
      sizeName: v.sizeName,
      unitPrice: Number(v.unitPrice || 0),
      currentStock: v.currentStock,
      minStockCount: v.minStockCount,
    }));

  const handleDownloadPdf = async () => {
    if (filteredVariants.length === 0) {
      notify('No models to export.', 'warning');
      return;
    }
    const { doc, filename } = await generateInventoryPdf({
      storeName: settings?.companyName || 'Siriman Motor Works',
      currency,
      includePrice,
      items: toPdfItems(),
    });
    doc.save(filename);
    notify(`Downloaded ${filename}`, 'success');
  };

  const handleShareWhatsApp = async () => {
    if (filteredVariants.length === 0) {
      notify('No models to share.', 'warning');
      return;
    }
    setSharing(true);
    try {
      const result = await shareInventoryPdfWhatsApp({
        storeName: settings?.companyName || 'Siriman Motor Works',
        currency,
        includePrice,
        items: toPdfItems(),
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

  return (
    <div className="space-y-4">
      <div className="no-print bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#334155] rounded-b-[28px] lg:rounded-3xl px-5 pt-6 pb-6 text-white shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Print Report</h1>
          <p className="text-xs text-white/90 mt-0.5">
            Filter inventory, print, or share PDF on WhatsApp
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold"
          >
            <FileDown className="w-4 h-4" />
            PDF
          </button>
          <button
            type="button"
            onClick={handleShareWhatsApp}
            disabled={sharing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-semibold disabled:opacity-50"
          >
            <Share2 className="w-4 h-4" />
            {sharing ? 'Preparing...' : 'WhatsApp PDF'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-[#0f172a] text-xs font-bold shadow-xs hover:bg-slate-50"
          >
            <Printer className="w-4 h-4" />
            Print ({filteredVariants.length})
          </button>
        </div>
      </div>

      <div className="no-print px-4 lg:px-0">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Filter Models ({filteredVariants.length} of {variants.length})
            </span>

            <div className="flex items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includePrice}
                  onChange={(e) => setIncludePrice(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#d97706] focus:ring-[#d97706] cursor-pointer"
                />
                Price
              </label>

              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700"
                >
                  <X className="w-3.5 h-3.5" />
                  Clear filters
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div className="relative sm:col-span-2 lg:col-span-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search model, part no..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm"
              />
            </div>

            <select
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setSelectedSubcategory('');
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white"
            >
              <option value="">All Categories</option>
              {categories.map((cat) => (
                <option key={cat._id} value={cat._id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <select
              value={selectedSubcategory}
              onChange={(e) => setSelectedSubcategory(e.target.value)}
              disabled={availableSubcategories.length === 0}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white disabled:bg-slate-50 disabled:text-slate-400"
            >
              <option value="">All Subcategories</option>
              {availableSubcategories.map((sub) => (
                <option key={sub._id} value={sub._id}>
                  {sub.name}
                </option>
              ))}
            </select>

            <select
              value={selectedBrand}
              onChange={(e) => setSelectedBrand(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white"
            >
              <option value="">All Brands</option>
              {availableBrands.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>

            <select
              value={stockStatus}
              onChange={(e) => setStockStatus(e.target.value as '' | 'low' | 'in' | 'out')}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white"
            >
              <option value="">All Stock Status</option>
              <option value="low">Low Stock</option>
              <option value="out">Out of Stock</option>
              <option value="in">In Stock (Above Min)</option>
            </select>
          </div>
        </div>
      </div>

      <div className="px-4 lg:px-0">
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="font-bold text-slate-900">
                {settings?.companyName || 'Siriman Motor Works'} — Inventory Sheet
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {filteredVariants.length} {filteredVariants.length === 1 ? 'item' : 'items'}
              </p>
            </div>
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
                  {includePrice && <th className="px-4 py-2.5 font-semibold text-right">Price</th>}
                  <th className="px-4 py-2.5 font-semibold text-right">Stock</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Min</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={includePrice ? 7 : 6} className="px-4 py-8 text-center text-slate-500">
                      Loading stock sheet...
                    </td>
                  </tr>
                ) : filteredVariants.length === 0 ? (
                  <tr>
                    <td colSpan={includePrice ? 7 : 6} className="px-4 py-8 text-center text-slate-500">
                      No models match the selected filters.
                    </td>
                  </tr>
                ) : (
                  filteredVariants.map((v) => (
                    <tr key={v._id}>
                      <td className="px-4 py-2.5 text-slate-600">
                        {v.category?.name || '—'}
                        {v.subcategory?.name ? (
                          <span className="text-slate-400"> · {v.subcategory.name}</span>
                        ) : null}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-500">
                        {v.partNumber || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{v.brand || '—'}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{v.sizeName}</td>
                      {includePrice && (
                        <td className="px-4 py-2.5 text-right text-slate-700">
                          {currency} {Number(v.unitPrice || 0).toLocaleString()}
                        </td>
                      )}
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
