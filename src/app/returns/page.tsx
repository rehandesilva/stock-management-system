'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronLeft, ChevronUp, ClipboardCheck, RotateCcw, Search } from 'lucide-react';
import { api } from '@/lib/api-client';
import { useAppContext } from '@/components/AppContext';
import Modal from '@/components/Modal';
import type { ReturnRecordDTO, VariantDTO } from '@/types/inventory';

export default function ReturnsPage() {
  const { notify, refreshGlobal } = useAppContext();
  const [variants, setVariants] = useState<VariantDTO[]>([]);
  const [returnsList, setReturnsList] = useState<ReturnRecordDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [returnCounts, setReturnCounts] = useState<Record<string, string>>({});

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [returnDate, setReturnDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [returnNote, setReturnNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');
  const [expandedRecordId, setExpandedRecordId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [vars, rets] = await Promise.all([api.getVariants(), api.getReturns()]);
      setVariants(vars);
      setReturnsList(rets);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load items', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    let active = true;
    Promise.all([api.getVariants(), api.getReturns()])
      .then(([vars, rets]) => {
        if (!active) return;
        setVariants(vars);
        setReturnsList(rets);
      })
      .catch((err) => {
        if (active) notify(err instanceof Error ? err.message : 'Failed to load items', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [notify]);

  const filteredVariants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return variants;
    return variants.filter(
      (v) =>
        v.sizeName.toLowerCase().includes(q) ||
        (v.partNumber || '').toLowerCase().includes(q) ||
        (v.brand || '').toLowerCase().includes(q) ||
        (v.category?.name || '').toLowerCase().includes(q)
    );
  }, [variants, searchQuery]);

  const toggleItem = (v: VariantDTO) => {
    setSelectedIds((prev) => {
      const next = !prev[v._id];
      if (next && returnCounts[v._id] === undefined) {
        setReturnCounts((c) => ({ ...c, [v._id]: '1' }));
      }
      return { ...prev, [v._id]: next };
    });
  };

  const selectedItems = useMemo(
    () =>
      variants
        .filter((v) => selectedIds[v._id])
        .map((v) => ({
          ...v,
          returnQty: Math.max(1, Number(returnCounts[v._id] || '1') || 1),
        })),
    [variants, selectedIds, returnCounts]
  );

  const totalReturnQty = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.returnQty, 0),
    [selectedItems]
  );

  const openConfirmModal = () => {
    if (selectedItems.length === 0) {
      notify('Select at least one item to return.', 'warning');
      return;
    }
    setModalError('');
    setReturnDate(new Date().toISOString().slice(0, 10));
    setReturnNote('');
    setConfirmOpen(true);
  };

  const handleSubmitReturn = async (stockReduced: boolean) => {
    setModalError('');
    setSubmitting(true);
    try {
      await api.createReturn({
        returnDate,
        stockReduced,
        note: returnNote.trim(),
        items: selectedItems.map((i) => ({
          variantId: i._id,
          quantity: i.returnQty,
        })),
      });

      notify(
        stockReduced
          ? 'Return recorded and stock quantities reduced.'
          : 'Return recorded in item history (stock unchanged).',
        'success'
      );
      setConfirmOpen(false);
      setSelectedIds({});
      setReturnCounts({});
      await Promise.all([loadAll(), refreshGlobal()]);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to process return');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 pb-16 lg:pb-6">
      <div className="bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#334155] rounded-b-[28px] lg:rounded-3xl px-5 pt-6 pb-6 text-white shadow-sm space-y-3">
        <Link
          href="/analysis"
          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/25 hover:bg-white/35 text-xs font-semibold text-white"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Analysis
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <RotateCcw className="w-6 h-6 text-[#d97706]" />
            Return Items
          </h1>
          <p className="text-xs text-white/90 mt-1">
            Select items to return, update item history, and save return records
          </p>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search items by model, part number, brand, or category..."
            className="w-full pl-10 pr-4 py-2 rounded-2xl bg-white text-slate-900 text-sm placeholder:text-slate-400 focus:outline-none"
          />
        </div>
      </div>

      <div className="px-4 lg:px-0 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 bg-white rounded-2xl p-4 shadow-xs border border-slate-100 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              All Items ({filteredVariants.length})
            </h2>
            {selectedItems.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds({})}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Clear selection
              </button>
            )}
          </div>

          {loading && variants.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">Loading items...</p>
          ) : filteredVariants.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">No matching items found.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredVariants.map((v) => {
                const checked = Boolean(selectedIds[v._id]);
                const qtyVal = returnCounts[v._id] ?? '1';
                return (
                  <div key={v._id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleItem(v)}
                        aria-label={`Select ${v.sizeName}`}
                        className="mt-1 h-4 w-4 rounded border-slate-300 text-[#d97706] focus:ring-[#d97706] cursor-pointer shrink-0"
                      />
                      <Link
                        href={`/inventory/${v.categoryId}/${v._id}`}
                        className="min-w-0 hover:underline"
                      >
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {v.sizeName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {[v.category?.name, v.brand, v.partNumber ? `#${v.partNumber}` : '']
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </Link>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {checked && (
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] text-slate-500">Return</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={qtyVal}
                            onChange={(e) =>
                              setReturnCounts((prev) => ({
                                ...prev,
                                [v._id]: e.target.value.replace(/[^0-9]/g, ''),
                              }))
                            }
                            aria-label={`Return quantity for ${v.sizeName}`}
                            className="w-14 px-2 py-1 rounded-lg border border-slate-300 text-xs font-semibold text-center text-slate-900"
                          />
                        </div>
                      )}
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                        Avail: {v.currentStock}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl p-4 shadow-xs border border-slate-100 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <ClipboardCheck className="w-4 h-4 text-[#0f172a]" />
              Saved Return Records ({returnsList.length})
            </h2>
          </div>

          {loading && returnsList.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">Loading return records...</p>
          ) : returnsList.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              No return records saved yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {returnsList.map((rec) => {
                const totalQty = rec.items.reduce((s, i) => s + i.quantity, 0);
                const expanded = expandedRecordId === rec._id;
                return (
                  <div key={rec._id} className="py-3 space-y-2">
                    <button
                      type="button"
                      onClick={() => setExpandedRecordId(expanded ? null : rec._id)}
                      className="w-full flex items-center justify-between gap-2 text-left"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">
                          {rec.returnDate} · {rec.items.length}{' '}
                          {rec.items.length === 1 ? 'item' : 'items'} (Qty {totalQty})
                        </p>
                        {rec.note && (
                          <p className="text-xs text-slate-500 truncate">{rec.note}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            rec.stockReduced
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-indigo-100 text-indigo-700'
                          }`}
                        >
                          {rec.stockReduced ? 'Stock Reduced' : 'History Only'}
                        </span>
                        {expanded ? (
                          <ChevronUp className="w-4 h-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                    </button>

                    {expanded && (
                      <div className="bg-slate-50 rounded-xl p-3 space-y-1.5 text-xs">
                        {rec.items.map((item, idx) => (
                          <div
                            key={`${rec._id}-${item.variantId}-${idx}`}
                            className="flex items-center justify-between gap-2"
                          >
                            <Link
                              href={
                                item.categoryId
                                  ? `/inventory/${item.categoryId}/${item.variantId}`
                                  : '#'
                              }
                              className="font-medium text-slate-800 hover:underline truncate"
                            >
                              {item.categoryName} · {item.sizeName}
                              {item.partNumber ? ` (#${item.partNumber})` : ''}
                            </Link>
                            <span className="text-slate-600 shrink-0">
                              Qty {item.quantity}{' '}
                              {rec.stockReduced
                                ? `(${item.previousStock} → ${item.newStock})`
                                : `(Stock: ${item.previousStock})`}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {selectedItems.length > 0 && (
        <div className="px-4 lg:px-0">
          <div className="sticky bottom-18 lg:bottom-4 z-30 bg-white rounded-2xl p-4 shadow-lg border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-medium text-slate-600">
              <span className="font-bold text-slate-900">{selectedItems.length}</span> selected ·
              Total Return Qty:{' '}
              <span className="font-bold text-slate-900">{totalReturnQty}</span>
            </p>
            <button
              type="button"
              onClick={openConfirmModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#d97706] hover:bg-[#b45309] text-white text-xs font-semibold"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Return Selected Items
            </button>
          </div>
        </div>
      )}

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Confirm Item Return"
      >
        <div className="space-y-4">
          {modalError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {modalError}
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
            <p className="font-bold">
              Were these returned items added into the system stock?
            </p>
            <p>
              • Select <strong>Yes</strong> to <strong>reduce</strong> the selected quantity from
              current system stock and record it in each item&apos;s history.
            </p>
            <p>
              • Select <strong>No</strong> to keep current stock unchanged and still record the
              return in each item&apos;s history.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Return Date *
              </label>
              <input
                type="date"
                required
                value={returnDate}
                onChange={(e) => setReturnDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Note / Reason (optional)
              </label>
              <input
                value={returnNote}
                onChange={(e) => setReturnNote(e.target.value)}
                placeholder="e.g. Damaged / Customer return"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSubmitReturn(false)}
              className="py-2.5 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold disabled:opacity-50"
            >
              No (Keep Stock)
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSubmitReturn(true)}
              className="py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
            >
              Yes (Reduce Stock)
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
