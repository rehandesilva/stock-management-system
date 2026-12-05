'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ClipboardList,
  FileDown,
  Flame,
  Layers,
  Package,
  Plus,
  RotateCcw,
  Save,
  Search,
  Share2,
} from 'lucide-react';
import { api } from '@/lib/api-client';
import { generateOrderPdf, shareOrderPdfWhatsApp } from '@/lib/order-pdf';
import { useAppContext } from '@/components/AppContext';
import Modal from '@/components/Modal';
import type { DashboardSummaryDTO, PurchaseOrderDTO, VariantDTO } from '@/types/inventory';

interface SelectableItem {
  variantId: string;
  categoryId: string;
  categoryName: string;
  sizeName: string;
  partNumber?: string;
  brand?: string;
  currentStock: number;
  minStockCount?: number;
}

export default function AnalysisPage() {
  const { settings, notify } = useAppContext();
  const [data, setData] = useState<DashboardSummaryDTO | null>(null);
  const [orders, setOrders] = useState<PurchaseOrderDTO[]>([]);
  const [allVariants, setAllVariants] = useState<VariantDTO[]>([]);
  const [showAllItems, setShowAllItems] = useState(false);
  const [loadingAllItems, setLoadingAllItems] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [orderCounts, setOrderCounts] = useState<Record<string, string>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [sharing, setSharing] = useState(false);

  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [orderDate, setOrderDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [savingOrder, setSavingOrder] = useState(false);
  const [saveError, setSaveError] = useState('');

  const loadAnalysis = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, ordersRes] = await Promise.all([api.getDashboard(), api.getOrders()]);
      setData(dashRes);
      setOrders(ordersRes);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([api.getDashboard(), api.getOrders()])
      .then(([dashRes, ordersRes]) => {
        if (!active) return;
        setData(dashRes);
        setOrders(ordersRes);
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

  const allFastMoving = useMemo(() => data?.fastMovingItems || [], [data]);
  const allLowStock = useMemo(() => data?.lowStockAlerts || [], [data]);

  const allItemsMapped = useMemo<SelectableItem[]>(
    () =>
      allVariants.map((v) => ({
        variantId: v._id,
        categoryId: v.categoryId,
        categoryName: v.category?.name || 'Unknown',
        sizeName: v.sizeName,
        partNumber: v.partNumber,
        brand: v.brand,
        currentStock: v.currentStock,
        minStockCount: v.minStockCount,
      })),
    [allVariants]
  );

  const filteredAllItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allItemsMapped;
    return allItemsMapped.filter(
      (item) =>
        item.sizeName.toLowerCase().includes(q) ||
        item.categoryName.toLowerCase().includes(q) ||
        (item.brand || '').toLowerCase().includes(q) ||
        (item.partNumber || '').toLowerCase().includes(q)
    );
  }, [allItemsMapped, searchQuery]);

  const handleToggleAllItems = async () => {
    if (showAllItems) {
      setShowAllItems(false);
      return;
    }
    setShowAllItems(true);
    if (allVariants.length === 0) {
      setLoadingAllItems(true);
      try {
        const vars = await api.getVariants();
        setAllVariants(vars);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Failed to load all items', 'error');
      } finally {
        setLoadingAllItems(false);
      }
    }
  };

  const fastMoving = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allFastMoving;
    return allFastMoving.filter(
      (item) =>
        item.sizeName.toLowerCase().includes(q) ||
        item.categoryName.toLowerCase().includes(q) ||
        (item.brand || '').toLowerCase().includes(q) ||
        (item.partNumber || '').toLowerCase().includes(q)
    );
  }, [allFastMoving, searchQuery]);

  const filteredLowStock = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allLowStock;
    return allLowStock.filter(
      (item) =>
        item.sizeName.toLowerCase().includes(q) ||
        item.categoryName.toLowerCase().includes(q) ||
        (item.brand || '').toLowerCase().includes(q) ||
        (item.partNumber || '').toLowerCase().includes(q)
    );
  }, [allLowStock, searchQuery]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.companyName.toLowerCase().includes(q) ||
        (o.invoiceNumber || '').toLowerCase().includes(q) ||
        o.items.some(
          (i) =>
            i.sizeName.toLowerCase().includes(q) ||
            (i.partNumber || '').toLowerCase().includes(q)
        )
    );
  }, [orders, searchQuery]);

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

  const allFastSelected =
    fastMoving.length > 0 && fastMoving.every((item) => Boolean(selectedIds[item.variantId]));

  const allLowSelected =
    filteredLowStock.length > 0 &&
    filteredLowStock.every((item) => Boolean(selectedIds[item.variantId]));

  const allCatalogSelected =
    filteredAllItems.length > 0 &&
    filteredAllItems.every((item) => Boolean(selectedIds[item.variantId]));

  const toggleSelectGroup = (items: SelectableItem[], currentlyAllSelected: boolean) => {
    if (currentlyAllSelected) {
      setSelectedIds((prev) => {
        const next = { ...prev };
        for (const item of items) {
          delete next[item.variantId];
        }
        return next;
      });
      return;
    }
    const nextSelected: Record<string, boolean> = { ...selectedIds };
    const nextCounts: Record<string, string> = { ...orderCounts };
    for (const item of items) {
      nextSelected[item.variantId] = true;
      if (nextCounts[item.variantId] === undefined) {
        nextCounts[item.variantId] = getDefaultCount(item);
      }
    }
    setSelectedIds(nextSelected);
    setOrderCounts(nextCounts);
  };

  const selectedItems = useMemo(() => {
    const map = new Map<string, SelectableItem>();
    for (const item of allLowStock) {
      map.set(item.variantId, item);
    }
    for (const item of allFastMoving) {
      if (!map.has(item.variantId)) {
        map.set(item.variantId, item);
      }
    }
    for (const item of allItemsMapped) {
      if (!map.has(item.variantId)) {
        map.set(item.variantId, item);
      }
    }

    return Array.from(map.values())
      .filter((item) => selectedIds[item.variantId])
      .map((item) => {
        const raw = orderCounts[item.variantId];
        const qty = Math.max(1, Number(raw || getDefaultCount(item)) || 1);
        return { ...item, orderQty: qty };
      });
  }, [allLowStock, allFastMoving, allItemsMapped, selectedIds, orderCounts]);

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
      await loadAnalysis();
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
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Analysis</h1>
            <p className="text-xs text-white/90 mt-1">
              Fast-moving items, low-stock alerts & saved order records
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleAllItems}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-colors ${
                showAllItems
                  ? 'bg-white text-[#0f172a]'
                  : 'bg-white/20 hover:bg-white/30 text-white'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              {showAllItems ? 'Hide All Items' : 'Add All Items'}
            </button>
            <Link
              href="/returns"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#d97706] hover:bg-[#b45309] text-white text-xs font-semibold transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Return Items
            </Link>
          </div>
        </div>
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by model, part no., brand, or company..."
            className="w-full pl-10 pr-4 py-2 rounded-2xl bg-white text-slate-900 text-sm placeholder:text-slate-400 focus:outline-none"
          />
        </div>
      </div>

      <div className="px-4 lg:px-0 space-y-4">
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

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <div className="bg-white rounded-2xl p-4 shadow-xs border border-slate-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-[#d97706]" />
              Fast-Moving Items (Top 10)
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                {fastMoving.length} items
              </span>
            </h2>

            {fastMoving.length > 0 && (
              <button
                type="button"
                onClick={() => toggleSelectGroup(fastMoving, allFastSelected)}
                className="text-xs font-semibold text-[#d97706] hover:text-[#b45309]"
              >
                {allFastSelected ? 'Clear selection' : 'Select all'}
              </button>
            )}
          </div>

          {loading ? (
            <p className="text-xs text-slate-500 py-4 text-center">Loading...</p>
          ) : fastMoving.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              {allFastMoving.length === 0
                ? 'No outgoing stock movements recorded yet.'
                : 'No fast-moving items match your search.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {fastMoving.map((item, idx) => {
                const checked = Boolean(selectedIds[item.variantId]);
                const countVal = orderCounts[item.variantId] ?? getDefaultCount(item);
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
                      <span className="w-5 h-5 mt-0.5 rounded-full bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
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
                      <div className="text-right">
                        <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                          {item.totalOut} out
                        </span>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Stock: {item.currentStock}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl p-4 shadow-xs border border-slate-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              Low-Stock Items
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-700">
                {filteredLowStock.length} items
              </span>
            </h2>

            {filteredLowStock.length > 0 && (
              <button
                type="button"
                onClick={() => toggleSelectGroup(filteredLowStock, allLowSelected)}
                className="text-xs font-semibold text-[#d97706] hover:text-[#b45309]"
              >
                {allLowSelected ? 'Clear selection' : 'Select all'}
              </button>
            )}
          </div>

          {loading ? (
            <p className="text-xs text-slate-500 py-4 text-center">Loading...</p>
          ) : filteredLowStock.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              {allLowStock.length === 0
                ? 'All models are above their reorder limits.'
                : 'No low-stock items match your search.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredLowStock.map((a) => {
                const checked = Boolean(selectedIds[a.variantId]);
                const countVal = orderCounts[a.variantId] ?? getDefaultCount(a);
                return (
                  <div
                    key={a.variantId}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleItem(a)}
                        aria-label={`Select ${a.sizeName}`}
                        className="mt-1 h-4 w-4 rounded border-slate-300 text-[#d97706] focus:ring-[#d97706] cursor-pointer shrink-0"
                      />
                      <Link
                        href={`/inventory/${a.categoryId}/${a.variantId}`}
                        className="min-w-0 hover:underline"
                      >
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {a.sizeName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {[a.categoryName, a.brand, a.partNumber ? `#${a.partNumber}` : '']
                            .filter(Boolean)
                            .join(' · ')}{' '}
                          · Min {a.minStockCount}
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
                                [a.variantId]: e.target.value.replace(/[^0-9]/g, ''),
                              }))
                            }
                            aria-label={`Order quantity for ${a.sizeName}`}
                            className="w-14 px-2 py-1 rounded-lg border border-slate-300 text-xs font-semibold text-center text-slate-900"
                          />
                        </div>
                      )}
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-700">
                        {a.currentStock} left
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        </div>

        {showAllItems && (
          <div className="bg-white rounded-2xl p-4 shadow-xs border border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Package className="w-4 h-4 text-[#0f172a]" />
                All Items
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                  {filteredAllItems.length} items
                </span>
              </h2>

              {filteredAllItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => toggleSelectGroup(filteredAllItems, allCatalogSelected)}
                  className="text-xs font-semibold text-[#d97706] hover:text-[#b45309]"
                >
                  {allCatalogSelected ? 'Clear selection' : 'Select all'}
                </button>
              )}
            </div>

            {loadingAllItems ? (
              <p className="text-xs text-slate-500 py-4 text-center">Loading all items...</p>
            ) : filteredAllItems.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                No items match your search.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto pr-1">
                {filteredAllItems.map((item) => {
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
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {item.currentStock} in stock
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="bg-white rounded-2xl p-4 shadow-xs border border-slate-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <ClipboardList className="w-4 h-4 text-[#0f172a]" />
              Saved Order Records
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                {filteredOrders.length}
              </span>
            </h2>
          </div>

          {loading ? (
            <p className="text-xs text-slate-500 py-4 text-center">Loading...</p>
          ) : filteredOrders.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              Select items above and click &quot;Save Record&quot; to store an order with company
              details.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredOrders.map((order) => {
                const totalQty = order.items.reduce((s, i) => s + i.orderedQty, 0);
                const isRestocked = order.status === 'RESTOCKED';
                return (
                  <Link
                    key={order._id}
                    href={`/orders/${order._id}`}
                    className="py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 rounded-lg px-2 -mx-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {order.companyName}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {order.orderDate} · {order.items.length} items · Qty {totalQty}
                        {order.invoiceNumber ? ` · Inv: ${order.invoiceNumber}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {order.paymentRecorded && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                          Paid · {order.paymentMethod}
                        </span>
                      )}
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          isRestocked
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {isRestocked ? 'Restocked' : 'Pending'}
                      </span>
                    </div>
                  </Link>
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
