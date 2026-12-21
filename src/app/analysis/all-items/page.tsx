'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  FileDown,
  Package,
  Save,
  Search,
  Share2,
} from 'lucide-react';
import { api } from '@/lib/api-client';
import { generateOrderPdf, shareOrderPdfWhatsApp } from '@/lib/order-pdf';
import { useAppContext } from '@/components/AppContext';
import Modal from '@/components/Modal';
import type { CategoryDTO, VariantDTO } from '@/types/inventory';

interface SelectableItem {
  variantId: string;
  categoryId: string;
  categoryName: string;
  subcategoryName?: string;
  sizeName: string;
  partNumber?: string;
  brand?: string;
  currentStock: number;
  minStockCount?: number;
}

export default function AnalysisAllItemsPage() {
  const router = useRouter();
  const { settings, notify } = useAppContext();
  const [variants, setVariants] = useState<VariantDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [orderCounts, setOrderCounts] = useState<Record<string, string>>({});
  const [sharing, setSharing] = useState(false);

  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [orderDate, setOrderDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [savingOrder, setSavingOrder] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([api.getVariants(), api.getCategories()])
      .then(([vars, cats]) => {
        if (!active) return;
        setVariants(vars);
        setCategories(cats);
      })
      .catch((err) => {
        if (!active) return;
        notify(err instanceof Error ? err.message : 'Failed to load all items', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [notify]);

  const allItemsMapped = useMemo<SelectableItem[]>(
    () =>
      variants.map((v) => ({
        variantId: v._id,
        categoryId: v.categoryId,
        categoryName: v.category?.name || 'Unknown',
        subcategoryName: v.subcategory?.name || '',
        sizeName: v.sizeName,
        partNumber: v.partNumber,
        brand: v.brand,
        currentStock: v.currentStock,
        minStockCount: v.minStockCount,
      })),
    [variants]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allItemsMapped.filter((item) => {
      if (selectedCategory && item.categoryId !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.sizeName.toLowerCase().includes(q) ||
        item.categoryName.toLowerCase().includes(q) ||
        (item.subcategoryName || '').toLowerCase().includes(q) ||
        (item.brand || '').toLowerCase().includes(q) ||
        (item.partNumber || '').toLowerCase().includes(q)
      );
    });
  }, [allItemsMapped, searchQuery, selectedCategory]);

  const getDefaultCount = (item: SelectableItem) => {
    if (item.minStockCount !== undefined) {
      return String(Math.max(1, item.minStockCount - item.currentStock));
    }
    return '1';
  };

  const toggleItem = (item: SelectableItem) => {
    const id = item.variantId;
    setSelectedIds((prev) => {
      const nextChecked = !prev[id];
      if (nextChecked && orderCounts[id] === undefined) {
        setOrderCounts((counts) => ({
          ...counts,
          [id]: getDefaultCount(item),
        }));
      }
      return { ...prev, [id]: nextChecked };
    });
  };

  const allSelected =
    filteredItems.length > 0 && filteredItems.every((item) => Boolean(selectedIds[item.variantId]));

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds((prev) => {
        const next = { ...prev };
        for (const item of filteredItems) {
          delete next[item.variantId];
        }
        return next;
      });
      return;
    }
    const nextSelected: Record<string, boolean> = { ...selectedIds };
    const nextCounts: Record<string, string> = { ...orderCounts };
    for (const item of filteredItems) {
      nextSelected[item.variantId] = true;
      if (nextCounts[item.variantId] === undefined) {
        nextCounts[item.variantId] = getDefaultCount(item);
      }
    }
    setSelectedIds(nextSelected);
    setOrderCounts(nextCounts);
  };

  const selectedItems = useMemo(
    () =>
      allItemsMapped
        .filter((item) => selectedIds[item.variantId])
        .map((item) => {
          const raw = orderCounts[item.variantId];
          const qty = Math.max(1, Number(raw || getDefaultCount(item)) || 1);
          return { ...item, orderQty: qty };
        }),
    [allItemsMapped, selectedIds, orderCounts]
  );

  const totalOrderQty = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.orderQty, 0),
    [selectedItems]
  );

  const handleOpenSaveModal = () => {
    if (selectedItems.length === 0) {
      notify('Select at least one item first.', 'warning');
      return;
    }
    setSaveError('');
    setCompanyName('');
    setOrderDate(new Date().toISOString().slice(0, 10));
    setSaveModalOpen(true);
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingOrder(true);
    setSaveError('');
    try {
      await api.createOrder({
        companyName: companyName.trim(),
        orderDate,
        items: selectedItems.map((item) => ({
          variantId: item.variantId,
          categoryId: item.categoryId,
          categoryName: item.categoryName,
          sizeName: item.sizeName,
          partNumber: item.partNumber || '',
          brand: item.brand || '',
          orderedQty: item.orderQty,
        })),
      });
      notify(`Saved order record for ${companyName.trim()}.`, 'success');
      setSaveModalOpen(false);
      setSelectedIds({});
      router.push('/analysis');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save order record');
    } finally {
      setSavingOrder(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (selectedItems.length === 0) return;
    const { doc, filename } = await generateOrderPdf({
      storeName: settings?.companyName || 'Workshop Stock',
      date: new Date().toISOString().slice(0, 10),
      items: selectedItems.map((i) => ({ ...i, qty: i.orderQty })),
      useSubcategory: true,
    });
    doc.save(filename);
    notify(`Downloaded ${filename}`, 'success');
  };

  const handleShareWhatsApp = async () => {
    if (selectedItems.length === 0) return;
    setSharing(true);
    try {
      const result = await shareOrderPdfWhatsApp({
        storeName: settings?.companyName || 'Workshop Stock',
        date: new Date().toISOString().slice(0, 10),
        items: selectedItems.map((i) => ({ ...i, qty: i.orderQty })),
        useSubcategory: true,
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
    <div className="space-y-4 pb-16 lg:pb-6">
      <div className="bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#334155] rounded-b-[28px] lg:rounded-3xl px-5 pt-6 pb-6 text-white shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/analysis"
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors shrink-0"
              aria-label="Back to Analysis"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">All Items</h1>
              <p className="text-xs text-white/90 mt-0.5">
                Select any items to create an order record or export PDF
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full bg-white/15 text-xs font-semibold shrink-0">
            {filteredItems.length} items
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search model, part no., brand, category, or subcategory..."
              className="w-full pl-10 pr-4 py-2 rounded-2xl bg-white text-slate-900 text-sm placeholder:text-slate-400 focus:outline-none"
            />
          </div>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3.5 py-2 rounded-2xl bg-white text-slate-900 text-sm focus:outline-none"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat._id} value={cat._id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="px-4 lg:px-0 space-y-4">
        <div className="bg-white rounded-2xl p-4 shadow-xs border border-slate-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Package className="w-4 h-4 text-[#0f172a]" />
              Catalog Items
            </h2>

            {filteredItems.length > 0 && (
              <button
                type="button"
                onClick={toggleSelectAll}
                className="text-xs font-semibold text-[#d97706] hover:text-[#b45309]"
              >
                {allSelected ? 'Clear selection' : 'Select all'}
              </button>
            )}
          </div>

          {loading ? (
            <p className="text-xs text-slate-500 py-8 text-center">Loading all items...</p>
          ) : filteredItems.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              No items match your search.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredItems.map((item) => {
                const checked = Boolean(selectedIds[item.variantId]);
                const countVal = orderCounts[item.variantId] ?? getDefaultCount(item);
                const isLow =
                  item.minStockCount !== undefined && item.currentStock <= item.minStockCount;
                return (
                  <div
                    key={item.variantId}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleItem(item)}
                        aria-label={`Select ${item.sizeName}`}
                        className="mt-1 h-4 w-4 rounded border-slate-300 text-[#d97706] focus:ring-[#d97706] cursor-pointer shrink-0"
                      />
                      <Link
                        href={`/inventory/${item.categoryId}/${item.variantId}`}
                        className="min-w-0 hover:underline"
                      >
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {item.sizeName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {[
                            item.categoryName,
                            item.subcategoryName,
                            item.brand,
                            item.partNumber ? `#${item.partNumber}` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </Link>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {checked && (
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] text-slate-500">Qty</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={countVal}
                            onChange={(e) =>
                              setOrderCounts((prev) => ({
                                ...prev,
                                [item.variantId]: e.target.value.replace(/[^0-9]/g, ''),
                              }))
                            }
                            aria-label={`Order quantity for ${item.sizeName}`}
                            className="w-14 px-2 py-1 rounded-lg border border-slate-300 text-xs font-semibold text-center text-slate-900"
                          />
                        </div>
                      )}
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          isLow
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {item.currentStock} left
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {selectedItems.length > 0 && (
          <div className="sticky bottom-18 lg:bottom-4 z-30 bg-white rounded-2xl p-4 shadow-lg border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <p className="text-xs font-medium text-slate-600">
                <span className="font-bold text-slate-900">{selectedItems.length}</span> selected ·
                Total Qty: <span className="font-bold text-slate-900">{totalOrderQty}</span>
              </p>
              <button
                type="button"
                onClick={() => setSelectedIds({})}
                className="text-xs font-semibold text-slate-400 hover:text-slate-700"
              >
                Clear
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleOpenSaveModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0f172a] hover:bg-slate-800 text-white text-xs font-semibold"
              >
                <Save className="w-3.5 h-3.5" />
                Save Record
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700"
              >
                <FileDown className="w-3.5 h-3.5" />
                PDF
              </button>
              <button
                type="button"
                onClick={handleShareWhatsApp}
                disabled={sharing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-semibold disabled:opacity-50"
              >
                <Share2 className="w-3.5 h-3.5" />
                {sharing ? 'Preparing...' : 'WhatsApp'}
              </button>
            </div>
          </div>
        )}
      </div>

      <Modal
        open={saveModalOpen}
        onClose={() => setSaveModalOpen(false)}
        title="Save Order Record"
      >
        <form onSubmit={handleSaveOrder} className="space-y-4">
          {saveError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {saveError}
            </div>
          )}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex justify-between">
            <span>Selected items: {selectedItems.length}</span>
            <span className="font-semibold text-slate-900">Total Qty: {totalOrderQty}</span>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Company / Supplier Name *
            </label>
            <input
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g. AutoParts Lanka Pvt Ltd"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Order Date *</label>
            <input
              type="date"
              required
              value={orderDate}
              onChange={(e) => setOrderDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSaveModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingOrder}
              className="px-4 py-2 rounded-xl bg-[#0f172a] text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50"
            >
              {savingOrder ? 'Saving...' : 'Save Record'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
