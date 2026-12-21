'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { FileDown, History, Printer, Search, Share2, X } from 'lucide-react';
import { api } from '@/lib/api-client';
import {
  generateHistoryPdf,
  generateInventoryPdf,
  shareInventoryPdfWhatsApp,
} from '@/lib/order-pdf';
import { useAppContext } from '@/components/AppContext';
import Modal from '@/components/Modal';
import type { CategoryDTO, StockTransactionDTO, VariantDTO } from '@/types/inventory';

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
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyTitle, setHistoryTitle] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyItems, setHistoryItems] = useState<
    Array<StockTransactionDTO & { itemLabel?: string }>
  >([]);
  const [historyTypeFilter, setHistoryTypeFilter] = useState<'' | 'IN' | 'OUT' | 'RETURN'>('');
  const [historyFromDate, setHistoryFromDate] = useState('');
  const [historyToDate, setHistoryToDate] = useState('');
  const [historySearch, setHistorySearch] = useState('');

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

  const selectedVariants = useMemo(
    () => filteredVariants.filter((v) => selectedIds[v._id]),
    [filteredVariants, selectedIds]
  );

  const allFilteredSelected =
    filteredVariants.length > 0 &&
    filteredVariants.every((v) => Boolean(selectedIds[v._id]));

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds((prev) => {
        const next = { ...prev };
        for (const v of filteredVariants) {
          delete next[v._id];
        }
        return next;
      });
      return;
    }
    const next = { ...selectedIds };
    for (const v of filteredVariants) {
      next[v._id] = true;
    }
    setSelectedIds(next);
  };

  const filteredHistoryItems = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return historyItems.filter((tx) => {
      if (historyTypeFilter && tx.type !== historyTypeFilter) return false;
      if (historyFromDate && tx.date < historyFromDate) return false;
      if (historyToDate && tx.date > historyToDate) return false;
      if (q) {
        const text = [tx.itemLabel, tx.note, tx.invoiceNumber, tx.customerName, tx.date]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [historyItems, historyTypeFilter, historyFromDate, historyToDate, historySearch]);

  const hasHistoryFilters = Boolean(
    historyTypeFilter || historyFromDate || historyToDate || historySearch
  );

  const resetHistoryFilters = () => {
    setHistoryTypeFilter('');
    setHistoryFromDate('');
    setHistoryToDate('');
    setHistorySearch('');
  };

  const handleViewRowHistory = async (variant: VariantDTO) => {
    setHistoryTitle(`${variant.sizeName} — History`);
    setHistoryItems([]);
    resetHistoryFilters();
    setHistoryLoading(true);
    setHistoryOpen(true);
    try {
      const txs = await api.getTransactions({ variantId: variant._id });
      setHistoryItems(txs);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load history', 'error');
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleViewFilteredHistory = async () => {
    const targetVariants = selectedVariants.length > 0 ? selectedVariants : filteredVariants;
    if (targetVariants.length === 0) {
      notify('No matching records to view history for.', 'warning');
      return;
    }
    setHistoryTitle(
      selectedVariants.length > 0
        ? `History (${targetVariants.length} selected items)`
        : `History (${targetVariants.length} filtered items)`
    );
    setHistoryItems([]);
    resetHistoryFilters();
    setHistoryLoading(true);
    setHistoryOpen(true);
    try {
      const variantMap = new Map(targetVariants.map((v) => [v._id, v]));
      const txs = await api.getTransactions();
      const relevant = txs
        .filter((tx) => variantMap.has(String(tx.variantId)))
        .map((tx) => {
          const v = variantMap.get(String(tx.variantId));
          return {
            ...tx,
            itemLabel: v
              ? `${v.sizeName}${v.partNumber ? ` (#${v.partNumber})` : ''}`
              : undefined,
          };
        });
      setHistoryItems(relevant);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load history', 'error');
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleDownloadHistoryPdf = async () => {
    if (filteredHistoryItems.length === 0) {
      notify('No history records to export.', 'warning');
      return;
    }
    const { doc, filename } = await generateHistoryPdf({
      storeName: settings?.companyName || 'Siriman Motor Works',
      title: historyTitle || 'Stock History',
      items: filteredHistoryItems.map((tx) => ({
        date: tx.date,
        type: tx.type,
        itemLabel: tx.itemLabel,
        quantity: tx.quantity,
        previousStock: tx.previousStock,
        newStock: tx.newStock,
        note: tx.note || tx.invoiceNumber || tx.customerName || '',
      })),
    });
    doc.save(filename);
    notify(`Downloaded ${filename}`, 'success');
  };

  const handlePrintHistory = () => {
    if (filteredHistoryItems.length === 0) {
      notify('No history records to print.', 'warning');
      return;
    }
    const printWin = window.open('', '_blank', 'width=900,height=700');
    if (!printWin) {
      notify('Please allow pop-ups to print history.', 'warning');
      return;
    }
    const esc = (str: string) =>
      str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    const hasItemLabels = filteredHistoryItems.some((tx) => Boolean(tx.itemLabel));
    const rowsHtml = filteredHistoryItems
      .map((tx) => {
        const noteText = tx.note || tx.invoiceNumber || tx.customerName || '—';
        const qtyPrefix = tx.type === 'IN' ? '+' : tx.type === 'OUT' ? '-' : '';
        return `<tr>
          <td>${esc(tx.date)}</td>
          ${hasItemLabels ? `<td>${esc(tx.itemLabel || '—')}</td>` : ''}
          <td>${esc(tx.type)}</td>
          <td class="num">${esc(`${qtyPrefix}${tx.quantity}`)}</td>
          <td class="num">${tx.previousStock} &rarr; ${tx.newStock}</td>
          <td>${esc(noteText)}</td>
        </tr>`;
      })
      .join('');

    printWin.document.write(`<!DOCTYPE html>
<html>
<head>
  <title>${esc(historyTitle || 'Stock History')}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; padding: 24px; color: #0f172a; }
    h1 { font-size: 18px; margin: 0 0 4px; }
    p { font-size: 12px; color: #475569; margin: 0 0 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; }
    th { background: #f8fafc; font-size: 11px; text-transform: uppercase; color: #475569; }
    td.num, th.num { text-align: right; }
  </style>
</head>
<body>
  <h1>${esc(settings?.companyName || 'Siriman Motor Works')} — ${esc(historyTitle || 'Stock History')}</h1>
  <p>Printed: ${new Date().toLocaleDateString()} · Records: ${filteredHistoryItems.length}</p>
  <table>
    <thead>
      <tr>
        <th>Date</th>
        ${hasItemLabels ? '<th>Item</th>' : ''}
        <th>Type</th>
        <th class="num">Qty</th>
        <th class="num">Stock Change</th>
        <th>Note</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`);
    printWin.document.close();
    printWin.focus();
    printWin.print();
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
            onClick={handleViewFilteredHistory}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold"
          >
            <History className="w-4 h-4" />
            History ({selectedVariants.length || filteredVariants.length})
          </button>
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
                  <th className="no-print px-3 py-2.5 w-9">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAll}
                      aria-label="Select all visible items"
                      className="h-4 w-4 rounded border-slate-300 text-[#d97706] focus:ring-[#d97706] cursor-pointer"
                    />
                  </th>
                  <th className="px-4 py-2.5 font-semibold">Category</th>
                  <th className="px-4 py-2.5 font-semibold">Part No.</th>
                  <th className="px-4 py-2.5 font-semibold">Brand</th>
                  <th className="px-4 py-2.5 font-semibold">Model / Size</th>
                  {includePrice && <th className="px-4 py-2.5 font-semibold text-right">Price</th>}
                  <th className="px-4 py-2.5 font-semibold text-right">Stock</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Min</th>
                  <th className="no-print px-4 py-2.5 font-semibold text-right">History</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={includePrice ? 9 : 8} className="px-4 py-8 text-center text-slate-500">
                      Loading stock sheet...
                    </td>
                  </tr>
                ) : filteredVariants.length === 0 ? (
                  <tr>
                    <td colSpan={includePrice ? 9 : 8} className="px-4 py-8 text-center text-slate-500">
                      No models match the selected filters.
                    </td>
                  </tr>
                ) : (
                  filteredVariants.map((v) => (
                    <tr key={v._id}>
                      <td className="no-print px-3 py-2.5">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedIds[v._id])}
                          onChange={() => toggleSelectRow(v._id)}
                          aria-label={`Select ${v.sizeName}`}
                          className="h-4 w-4 rounded border-slate-300 text-[#d97706] focus:ring-[#d97706] cursor-pointer"
                        />
                      </td>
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
                      <td className="no-print px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleViewRowHistory(v)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors"
                        >
                          <History className="w-3.5 h-3.5" />
                          History
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <Modal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title={historyTitle || 'Stock History'}
      >
        {historyLoading ? (
          <p className="text-xs text-slate-500 py-8 text-center">Loading history records...</p>
        ) : historyItems.length === 0 ? (
          <p className="text-xs text-slate-500 py-8 text-center">
            No history records found for the selected item(s).
          </p>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search note, invoice, customer, item..."
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
              />
              <select
                value={historyTypeFilter}
                onChange={(e) =>
                  setHistoryTypeFilter(e.target.value as '' | 'IN' | 'OUT' | 'RETURN')
                }
                aria-label="Filter history by status"
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="">All Status (IN / OUT / RETURN)</option>
                <option value="IN">IN (Stock In)</option>
                <option value="OUT">OUT (Stock Out)</option>
                <option value="RETURN">RETURN</option>
              </select>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-400 shrink-0">From</span>
                <input
                  type="date"
                  value={historyFromDate}
                  onChange={(e) => setHistoryFromDate(e.target.value)}
                  aria-label="History from date"
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-400 shrink-0">To</span>
                <input
                  type="date"
                  value={historyToDate}
                  onChange={(e) => setHistoryToDate(e.target.value)}
                  aria-label="History to date"
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-500">
                  {filteredHistoryItems.length} of {historyItems.length}{' '}
                  {historyItems.length === 1 ? 'record' : 'records'}
                </span>
                {hasHistoryFilters && (
                  <button
                    type="button"
                    onClick={resetHistoryFilters}
                    className="text-xs font-semibold text-rose-600 hover:text-rose-700"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadHistoryPdf}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  PDF
                </button>
                <button
                  type="button"
                  onClick={handlePrintHistory}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0f172a] hover:bg-slate-800 text-white text-xs font-semibold"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print
                </button>
              </div>
            </div>

            {filteredHistoryItems.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                No history records match the selected filters.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[52vh] overflow-y-auto pr-1">
                {filteredHistoryItems.map((tx) => {
                  const badgeClass =
                    tx.type === 'IN'
                      ? 'bg-emerald-100 text-emerald-700'
                      : tx.type === 'RETURN'
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-rose-100 text-rose-700';

                  return (
                    <div key={tx._id} className="py-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${badgeClass}`}
                          >
                            {tx.type}
                          </span>
                          {tx.itemLabel && (
                            <span className="text-xs font-semibold text-slate-900 truncate">
                              {tx.itemLabel}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-400">{tx.date}</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1 break-words">
                          {tx.note || tx.invoiceNumber || tx.customerName || '—'}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-xs font-bold text-slate-900">
                          {tx.type === 'IN' ? '+' : tx.type === 'OUT' ? '-' : ''}
                          {tx.quantity}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {tx.previousStock} → {tx.newStock}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
