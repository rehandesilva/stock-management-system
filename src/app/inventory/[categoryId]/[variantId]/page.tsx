'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ChevronLeft, Edit2, Minus, Plus, ScanBarcode, Trash2 } from 'lucide-react';
import { api } from '@/lib/api-client';
import { useRegisterBackHandler } from '@/lib/modal-back-stack';
import { useAppContext } from '@/components/AppContext';
import BarcodeScannerModal from '@/components/BarcodeScannerModal';
import Modal from '@/components/Modal';
import ConfirmDeleteModal from '@/components/ConfirmDeleteModal';
import NotificationBell from '@/components/NotificationBell';
import type {
  StockTransactionDTO,
  SubcategoryDTO,
  TransactionType,
  VariantDTO,
} from '@/types/inventory';

function getStockBadge(current: number, min: number) {
  if (current <= min) return { label: 'Low', cls: 'bg-rose-100 text-rose-700' };
  if (current <= min * 1.5) return { label: 'Medium', cls: 'bg-amber-100 text-amber-700' };
  return { label: 'Good', cls: 'bg-emerald-100 text-emerald-700' };
}

export default function VariantDetailPage() {
  const params = useParams<{ categoryId: string; variantId: string }>();
  const router = useRouter();
  const { categoryId, variantId } = params;
  const { settings, notify, refreshGlobal } = useAppContext();

  const [variant, setVariant] = useState<VariantDTO | null>(null);
  const [subcategories, setSubcategories] = useState<SubcategoryDTO[]>([]);
  const [transactions, setTransactions] = useState<StockTransactionDTO[]>([]);
  const [filterType, setFilterType] = useState<TransactionType | ''>('');
  const [loading, setLoading] = useState(true);

  const [sheetMode, setSheetMode] = useState<TransactionType | null>(null);
  useRegisterBackHandler(Boolean(sheetMode), () => setSheetMode(null));
  const [qtyInput, setQtyInput] = useState('1');
  const [dateInput, setDateInput] = useState(() => new Date().toISOString().slice(0, 10));
  const [noteInput, setNoteInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sheetError, setSheetError] = useState('');

  const [editOpen, setEditOpen] = useState(false);
  const [editSizeName, setEditSizeName] = useState('');
  const [editPartNumber, setEditPartNumber] = useState('');
  const [editBarcode, setEditBarcode] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [editBrand, setEditBrand] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editSubcategoryId, setEditSubcategoryId] = useState('');
  const [editUnitPrice, setEditUnitPrice] = useState('0');
  const [editMinStock, setEditMinStock] = useState('5');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const currency = settings?.currencySymbol || 'LKR';

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [varData, catDetail, txData] = await Promise.all([
        api.getVariant(variantId),
        api.getCategoryDetail(categoryId),
        api.getTransactions({ variantId, type: filterType }),
      ]);
      setVariant(varData);
      setSubcategories(catDetail.subcategories || []);
      setTransactions(txData);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load model', 'error');
    } finally {
      setLoading(false);
    }
  }, [variantId, categoryId, filterType, notify]);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.getVariant(variantId),
      api.getCategoryDetail(categoryId),
      api.getTransactions({ variantId, type: filterType }),
    ])
      .then(([varData, catDetail, txData]) => {
        if (!active) return;
        setVariant(varData);
        setSubcategories(catDetail.subcategories || []);
        setTransactions(txData);
      })
      .catch((err) => {
        if (active) notify(err instanceof Error ? err.message : 'Failed to load model', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [variantId, categoryId, filterType, notify]);

  const openSheet = (mode: TransactionType) => {
    setSheetError('');
    setQtyInput('1');
    setDateInput(new Date().toISOString().slice(0, 10));
    setNoteInput('');
    setSheetMode(mode);
  };

  const handleSaveTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sheetMode || !variant) return;

    const qty = Number(qtyInput);
    if (Number.isNaN(qty) || qty <= 0) {
      setSheetError('Quantity must be greater than 0.');
      return;
    }
    if (sheetMode === 'OUT' && qty > variant.currentStock) {
      setSheetError(`Cannot reduce ${qty}. Only ${variant.currentStock} in stock.`);
      return;
    }

    setSubmitting(true);
    setSheetError('');
    try {
      const res = await api.createTransaction({
        variantId: variant._id,
        type: sheetMode,
        quantity: qty,
        date: dateInput,
        note: noteInput.trim(),
      });

      if (sheetMode === 'OUT' && res.isLowStock) {
        notify(
          `Low Stock Alert: ${variant.category?.name || ''} ${variant.sizeName} has only ${res.variant.currentStock} left (Min: ${res.variant.minStockCount})`,
          'warning'
        );
      } else {
        notify(
          sheetMode === 'IN' ? `Added +${qty} to stock.` : `Reduced -${qty} from stock.`,
          'success'
        );
      }

      setSheetMode(null);
      await Promise.all([loadData(), refreshGlobal()]);
    } catch (err) {
      setSheetError(err instanceof Error ? err.message : 'Transaction failed');
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = () => {
    if (!variant) return;
    setEditSizeName(variant.sizeName);
    setEditPartNumber(variant.partNumber || '');
    setEditBarcode(variant.barcode || '');
    setEditBrand(variant.brand || '');
    setEditLocation(variant.location || '');
    setEditSubcategoryId(variant.subcategoryId || '');
    setEditUnitPrice(variant.unitPrice ? String(variant.unitPrice) : '');
    setEditMinStock(String(variant.minStockCount ?? 5));
    setEditOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!variant) return;
    const parsedPrice = editUnitPrice.trim() === '' ? 0 : Number(editUnitPrice);
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      notify('Please enter a valid price.', 'error');
      return;
    }
    setSavingEdit(true);
    try {
      const res = await api.updateVariant(variant._id, {
        sizeName: editSizeName.trim(),
        partNumber: editPartNumber.trim(),
        barcode: editBarcode.trim(),
        location: editLocation.trim().toUpperCase(),
        brand: editBrand.trim(),
        subcategoryId: editSubcategoryId || null,
        unitPrice: parsedPrice,
        minStockCount: Number(editMinStock),
      });
      if (res.isLowStock) {
        notify(
          `Low Stock Alert: ${variant.sizeName} is at ${res.variant.currentStock} (Min: ${res.variant.minStockCount})`,
          'warning'
        );
      } else {
        notify('Model details updated.', 'success');
      }
      setEditOpen(false);
      await Promise.all([loadData(), refreshGlobal()]);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update model', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async () => {
    if (!variant) return;
    setDeleting(true);
    try {
      await api.deleteVariant(variant._id);
      await refreshGlobal();
      notify(`Deleted "${variant.sizeName}".`, 'success');
      setDeleteOpen(false);
      router.push(`/inventory/${categoryId}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete model', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const categoryName = variant?.category?.name || 'Back';
  const badge = variant
    ? getStockBadge(variant.currentStock, variant.minStockCount)
    : { label: '—', cls: 'bg-slate-100 text-slate-600' };

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#334155] rounded-b-[28px] lg:rounded-3xl px-5 pt-5 pb-6 text-white shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-3">
          <Link
            href={`/inventory/${categoryId}`}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/25 hover:bg-white/35 text-xs font-semibold text-white transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            {categoryName}
          </Link>

          <div className="flex items-center gap-2">
            <NotificationBell />
            <button
              type="button"
              onClick={openEditModal}
              className="p-2 rounded-full bg-white/20 hover:bg-white/30 text-white transition-colors"
              aria-label="Edit model"
            >
              <Edit2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="p-2 rounded-full bg-white/20 hover:bg-rose-600 text-white transition-colors"
              aria-label="Delete model"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight">
            {variant?.sizeName || (loading ? 'Loading...' : 'Model')}
          </h1>
          {variant?.location && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-white/20 border border-white/25 text-xs font-bold text-white">
              {variant.location}
            </span>
          )}
        </div>
        {variant && (
          <p className="text-xs text-white/90 mt-1">
            {[
              variant.partNumber ? `#${variant.partNumber}` : '',
              variant.brand,
              variant.subcategory?.name,
            ]
              .filter(Boolean)
              .join(' · ')}
            {variant.partNumber || variant.brand || variant.subcategory?.name ? ' · ' : ''}
            {currency} {Number(variant.unitPrice || 0).toLocaleString()} each · reorder at{' '}
            {variant.minStockCount}
          </p>
        )}
      </div>

      <div className="px-4 lg:px-0 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-2xl p-5 shadow-xs border border-slate-100 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500 font-medium">In stock</p>
              <p className="text-4xl font-bold text-slate-900 mt-1">
                {variant ? variant.currentStock : '—'}
              </p>
            </div>
            <span className={`px-3 py-1 rounded-full text-xs font-semibold ${badge.cls}`}>
              {badge.label}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => openSheet('IN')}
              className="inline-flex items-center justify-center gap-1.5 py-3.5 rounded-2xl bg-[#10a352] hover:bg-[#0d8d46] text-white text-sm font-semibold shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add stock
            </button>
            <button
              type="button"
              onClick={() => openSheet('OUT')}
              disabled={!variant || variant.currentStock === 0}
              className="inline-flex items-center justify-center gap-1.5 py-3.5 rounded-2xl bg-[#d93644] hover:bg-[#c02a37] text-white text-sm font-semibold shadow-xs transition-colors disabled:opacity-50"
            >
              <Minus className="w-4 h-4" />
              Reduce
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white lg:rounded-2xl lg:p-5 lg:shadow-xs lg:border lg:border-slate-100 rounded-2xl p-4 shadow-xs border border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-slate-900">History</h2>
            <div className="flex items-center gap-1.5">
              {[
                { value: '' as const, label: 'All' },
                { value: 'IN' as const, label: 'In' },
                { value: 'OUT' as const, label: 'Out' },
                { value: 'RETURN' as const, label: 'Return' },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setFilterType(opt.value)}
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-colors ${
                    filterType === opt.value
                      ? 'bg-slate-900 text-white'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {loading && transactions.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">Loading history...</p>
          ) : transactions.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              No stock movements recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-200/70">
              {transactions.map((tx) => {
                const isIn = tx.type === 'IN';
                const isReturn = tx.type === 'RETURN';
                const displayNote =
                  tx.note || (isIn ? tx.invoiceNumber : tx.customerName) || '—';
                return (
                  <div key={tx._id} className="py-3 flex items-center gap-3 text-sm">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        isIn
                          ? 'bg-[#10a352]'
                          : isReturn
                          ? 'bg-indigo-600'
                          : 'bg-[#d93644]'
                      }`}
                    />
                    <span className="font-bold text-slate-900 shrink-0 min-w-10">
                      {isIn
                        ? `+${tx.quantity}`
                        : isReturn
                        ? tx.stockAdjusted
                          ? `−${tx.quantity}`
                          : `${tx.quantity}`
                        : `−${tx.quantity}`}
                    </span>
                    {isReturn && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-100 text-indigo-700 shrink-0">
                        Return
                      </span>
                    )}
                    <span className="text-slate-500 shrink-0">{tx.date}</span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-600 truncate">{displayNote}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {sheetMode && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">
              {sheetMode === 'IN' ? 'Add stock' : 'Reduce stock'}
            </h3>

            {sheetError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
                {sheetError}
              </div>
            )}

            <form onSubmit={handleSaveTransaction} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Quantity</label>
                <input
                  type="number"
                  min={1}
                  max={sheetMode === 'OUT' ? variant?.currentStock : undefined}
                  required
                  value={qtyInput}
                  onChange={(e) => setQtyInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={dateInput}
                  onChange={(e) => setDateInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Note</label>
                <input
                  required
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder={sheetMode === 'IN' ? 'Supplier / invoice' : 'Sold / used'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setSheetMode(null)}
                  className="py-3 rounded-2xl bg-[#737c8b] hover:bg-[#5f6775] text-white text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`py-3 rounded-2xl text-white text-sm font-semibold disabled:opacity-50 ${
                    sheetMode === 'IN'
                      ? 'bg-[#10a352] hover:bg-[#0d8d46]'
                      : 'bg-[#d93644] hover:bg-[#c02a37]'
                  }`}
                >
                  {submitting ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Model Details">
        <form onSubmit={handleSaveEdit} className="space-y-4">
          {subcategories.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Subcategory
              </label>
              <select
                value={editSubcategoryId}
                onChange={(e) => setEditSubcategoryId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="">None</option>
                {subcategories.map((sub) => (
                  <option key={sub._id} value={sub._id}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Model / Size Name *
              </label>
              <input
                required
                value={editSizeName}
                onChange={(e) => setEditSizeName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Part Number
              </label>
              <input
                value={editPartNumber}
                onChange={(e) => setEditPartNumber(e.target.value)}
                placeholder="e.g. PN-12345"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Brand</label>
              <input
                value={editBrand}
                onChange={(e) => setEditBrand(e.target.value)}
                placeholder="e.g. Bosch, Denso"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Location (Cupboard / Rack)
              </label>
              <input
                value={editLocation}
                onChange={(e) => setEditLocation(e.target.value.toUpperCase())}
                placeholder="e.g. C-1, R-2"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm uppercase"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Barcode</label>
              <div className="flex items-center gap-2">
                <input
                  value={editBarcode}
                  onChange={(e) => setEditBarcode(e.target.value)}
                  placeholder="Scan or enter barcode (optional)"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0"
                >
                  <ScanBarcode className="w-4 h-4" />
                  Scan Barcode
                </button>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Unit Price ({currency})
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">
                  {currency}
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={editUnitPrice}
                  onChange={(e) => setEditUnitPrice(e.target.value.replace(/[^0-9.]/g, ''))}
                  placeholder="0"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Reorder at (Min Limit)
              </label>
              <input
                type="number"
                min={0}
                required
                value={editMinStock}
                onChange={(e) => setEditMinStock(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="px-4 py-2 rounded-xl bg-[#d97706] text-white text-sm font-semibold hover:bg-[#b45309] disabled:opacity-50"
            >
              {savingEdit ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDeleteModal
        open={deleteOpen}
        itemName={variant?.sizeName}
        description="This will permanently delete this model and all its transaction history."
        loading={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
      />

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={(code) => setEditBarcode(code)}
        title="Scan Item Barcode"
      />
    </div>
  );
}
