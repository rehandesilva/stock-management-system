'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ChevronLeft, Plus, ScanBarcode, Search } from 'lucide-react';
import { api } from '@/lib/api-client';
import { useAppContext } from '@/components/AppContext';
import BarcodeScannerModal from '@/components/BarcodeScannerModal';
import Modal from '@/components/Modal';
import NotificationBell from '@/components/NotificationBell';
import type { CategoryDTO, SubcategoryDTO, VariantDTO } from '@/types/inventory';

function getStockStatus(current: number, min: number) {
  if (current <= min) {
    return {
      label: 'Low',
      pill: 'bg-rose-100 text-rose-700',
      bar: 'bg-rose-500',
    };
  }
  if (current <= min * 1.5) {
    return {
      label: 'Medium',
      pill: 'bg-amber-100 text-amber-700',
      bar: 'bg-amber-400',
    };
  }
  return {
    label: 'Good',
    pill: 'bg-emerald-100 text-emerald-700',
    bar: 'bg-emerald-500',
  };
}

export default function CategoryModelsPage() {
  const params = useParams<{ categoryId: string }>();
  const categoryId = params.categoryId;
  const { settings, notify, refreshGlobal } = useAppContext();

  const [category, setCategory] = useState<CategoryDTO | null>(null);
  const [subcategories, setSubcategories] = useState<SubcategoryDTO[]>([]);
  const [selectedSubId, setSelectedSubId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [variants, setVariants] = useState<VariantDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const [addOpen, setAddOpen] = useState(false);
  const [sizeName, setSizeName] = useState('');
  const [partNumber, setPartNumber] = useState('');
  const [barcode, setBarcode] = useState('');
  const [location, setLocation] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [brand, setBrand] = useState('');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [unitPrice, setUnitPrice] = useState('0');
  const [currentStock, setCurrentStock] = useState('0');
  const [minStockCount, setMinStockCount] = useState(
    String(settings?.defaultMinStockLevel ?? 3)
  );
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const currency = settings?.currencySymbol || 'LKR';

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getCategoryDetail(categoryId);
      setCategory(res.category);
      setSubcategories(res.subcategories || []);
      setVariants(res.variants);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load category', 'error');
    } finally {
      setLoading(false);
    }
  }, [categoryId, notify]);

  useEffect(() => {
    let active = true;
    api
      .getCategoryDetail(categoryId)
      .then((res) => {
        if (!active) return;
        setCategory(res.category);
        setSubcategories(res.subcategories || []);
        setVariants(res.variants);
      })
      .catch((err) => {
        if (active) notify(err instanceof Error ? err.message : 'Failed to load category', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [categoryId, notify]);

  const openAdd = () => {
    setError('');
    setSizeName('');
    setPartNumber('');
    setBarcode('');
    setLocation('');
    setBrand('');
    setSubcategoryId(selectedSubId || subcategories[0]?._id || '');
    setUnitPrice('');
    setCurrentStock('0');
    setMinStockCount(String(settings?.defaultMinStockLevel ?? 3));
    setNote('');
    setAddOpen(true);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPrice = unitPrice.trim() === '' ? 0 : Number(unitPrice);
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setError('Please enter a valid price.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await api.createVariant({
        categoryId,
        subcategoryId: subcategoryId || null,
        sizeName: sizeName.trim(),
        partNumber: partNumber.trim(),
        barcode: barcode.trim(),
        location: location.trim().toUpperCase(),
        brand: brand.trim(),
        unitPrice: parsedPrice,
        currentStock: Number(currentStock),
        minStockCount: Number(minStockCount),
        note: note.trim() || undefined,
      });
      notify(`Added "${sizeName.trim()}".`, 'success');
      setAddOpen(false);
      await Promise.all([loadData(), refreshGlobal()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add model');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#334155] rounded-b-[28px] lg:rounded-3xl px-5 pt-5 pb-6 text-white shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/25 hover:bg-white/35 text-xs font-semibold text-white transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Back
          </Link>
          <div className="flex items-center gap-2">
            <NotificationBell />
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/25 hover:bg-white/35 text-xs font-semibold text-white transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Model
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {category?.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={category.imageUrl}
              alt={category.name}
              className="w-9 h-9 rounded-xl object-cover border border-white/40"
            />
          ) : (
            <span
              className="inline-block w-5 h-5 rounded-full border-2 border-white/70"
              style={{ backgroundColor: category?.color || '#ffffff' }}
            />
          )}
          <h1 className="text-2xl font-bold tracking-tight">
            {category?.name || (loading ? 'Loading...' : 'Category')}
          </h1>
        </div>
        <p className="text-xs text-white/90 mt-1">Tap a model to manage stock</p>

        <div className="relative mt-3">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search models, part numbers, or brands..."
            className="w-full pl-10 pr-4 py-2 rounded-2xl bg-white text-slate-900 text-sm placeholder:text-slate-400 focus:outline-none"
          />
        </div>
      </div>

      <div className="px-4 lg:px-0 space-y-3">
        {subcategories.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedSubId('')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                selectedSubId === ''
                  ? 'bg-[#d97706] text-white'
                  : 'bg-white text-slate-600 border border-slate-200'
              }`}
            >
              All ({variants.length})
            </button>
            {subcategories.map((sub) => (
              <button
                key={sub._id}
                type="button"
                onClick={() => setSelectedSubId(sub._id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                  selectedSubId === sub._id
                    ? 'bg-[#d97706] text-white'
                    : 'bg-white text-slate-600 border border-slate-200'
                }`}
              >
                {sub.name}
              </button>
            ))}
          </div>
        )}

        {loading && variants.length === 0 ? (
          <div className="bg-white rounded-2xl p-10 text-center text-sm text-slate-500 shadow-xs">
            Loading models...
          </div>
        ) : variants.filter((v) => {
            if (selectedSubId && v.subcategoryId !== selectedSubId) return false;
            const q = searchQuery.trim().toLowerCase();
            if (!q) return true;
            return (
              v.sizeName.toLowerCase().includes(q) ||
              (v.partNumber || '').toLowerCase().includes(q) ||
              (v.brand || '').toLowerCase().includes(q) ||
              (v.subcategory?.name || '').toLowerCase().includes(q)
            );
          }).length === 0 ? (
          <div className="bg-white rounded-2xl p-10 text-center space-y-3 shadow-xs">
            <p className="text-sm text-slate-500">No models or sizes match this view.</p>
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#d97706] text-white text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              Add Model
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
            {variants
              .filter((v) => {
                if (selectedSubId && v.subcategoryId !== selectedSubId) return false;
                const q = searchQuery.trim().toLowerCase();
                if (!q) return true;
                return (
                  v.sizeName.toLowerCase().includes(q) ||
                  (v.partNumber || '').toLowerCase().includes(q) ||
                  (v.barcode || '').toLowerCase().includes(q) ||
                  (v.location || '').toLowerCase().includes(q) ||
                  (v.brand || '').toLowerCase().includes(q) ||
                  (v.subcategory?.name || '').toLowerCase().includes(q)
                );
              })
              .map((v) => {
                const status = getStockStatus(v.currentStock, v.minStockCount);
                const targetMax = Math.max(v.minStockCount * 2, v.currentStock, 1);
                const pct = Math.min(100, Math.round((v.currentStock / targetMax) * 100));

                return (
                  <Link
                    key={v._id}
                    href={`/inventory/${categoryId}/${v._id}`}
                    className="bg-white rounded-2xl p-4 shadow-xs border border-slate-100 hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                          <h2 className="font-bold text-base text-slate-900 truncate">
                            {v.sizeName}
                          </h2>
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

                      {(v.brand || v.subcategory?.name) && (
                        <p className="text-[11px] font-medium text-[#d97706] truncate mt-0.5">
                          {[v.brand, v.subcategory?.name].filter(Boolean).join(' · ')}
                        </p>
                      )}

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

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={`Add Model to ${category?.name || 'Category'}`}
      >
        <form onSubmit={handleAdd} className="space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {error}
            </div>
          )}
          {subcategories.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Subcategory
              </label>
              <select
                value={subcategoryId}
                onChange={(e) => setSubcategoryId(e.target.value)}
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Model / Size Name *
              </label>
              <input
                required
                value={sizeName}
                onChange={(e) => setSizeName(e.target.value)}
                placeholder="e.g. Wiper 10mm or Front S"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Part Number
              </label>
              <input
                value={partNumber}
                onChange={(e) => setPartNumber(e.target.value)}
                placeholder="e.g. PN-12345"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Brand</label>
              <input
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Bosch, Denso"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Location (Cupboard / Rack)
              </label>
              <input
                value={location}
                onChange={(e) => setLocation(e.target.value.toUpperCase())}
                placeholder="e.g. C-1, R-2"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm uppercase"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Barcode</label>
              <div className="flex items-center gap-2">
                <input
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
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
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Price ({currency})
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">
                  {currency}
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value.replace(/[^0-9.]/g, ''))}
                  placeholder="0"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                In Stock *
              </label>
              <input
                type="number"
                min={0}
                required
                value={currentStock}
                onChange={(e) => setCurrentStock(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Reorder at *
              </label>
              <input
                type="number"
                min={0}
                required
                value={minStockCount}
                onChange={(e) => setMinStockCount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>
          {Number(currentStock) > 0 && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Opening Note (Supplier / invoice)
              </label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Supplier delivery"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#d97706] text-white text-sm font-semibold hover:bg-[#b45309] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Model'}
            </button>
          </div>
        </form>
      </Modal>

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={(code) => setBarcode(code)}
        title="Scan Item Barcode"
      />
    </div>
  );
}
