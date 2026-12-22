'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ScanBarcode, Search } from 'lucide-react';
import { api, seedClientCache } from '@/lib/api-client';
import { useRegisterBackHandler } from '@/lib/modal-back-stack';
import { useAppContext } from '@/components/AppContext';
import BarcodeScannerModal from '@/components/BarcodeScannerModal';
import Modal from '@/components/Modal';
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
  const { settings, notify, refreshGlobal } = useAppContext();
  const [categories, setCategories] = useState<CategoryDTO[]>(initialCategories ?? []);
  const [variants, setVariants] = useState<VariantDTO[]>([]);
  const [searchingVariants, setSearchingVariants] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(!initialCategories && !initialError);
  const [fetchError, setFetchError] = useState(initialError);
  const currency = settings?.currencySymbol || 'LKR';

  const [scannerOpen, setScannerOpen] = useState(false);
  const [lookingUpBarcode, setLookingUpBarcode] = useState(false);

  // Stock In / Out modal state for scanned item
  const [scannedVariant, setScannedVariant] = useState<VariantDTO | null>(null);
  useRegisterBackHandler(Boolean(scannedVariant), () => setScannedVariant(null));
  const [txType, setTxType] = useState<'IN' | 'OUT'>('OUT');
  const [txQty, setTxQty] = useState('1');
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [txInvoice, setTxInvoice] = useState('');
  const [txCustomer, setTxCustomer] = useState('');
  const [txSubmitting, setTxSubmitting] = useState(false);
  const [txError, setTxError] = useState('');

  // Create New Item modal state when barcode is not found
  const [createOpen, setCreateOpen] = useState(false);
  const [newBarcode, setNewBarcode] = useState('');
  const [newCategoryId, setNewCategoryId] = useState('');
  const [newSubcategoryId, setNewSubcategoryId] = useState('');
  const [newSizeName, setNewSizeName] = useState('');
  const [newPartNumber, setNewPartNumber] = useState('');
  const [newBrand, setNewBrand] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newUnitPrice, setNewUnitPrice] = useState('');
  const [newCurrentStock, setNewCurrentStock] = useState('0');
  const [newMinStockCount, setNewMinStockCount] = useState(
    String(settings?.defaultMinStockLevel ?? 3)
  );
  const [newNote, setNewNote] = useState('');
  const [creatingItem, setCreatingItem] = useState(false);
  const [createError, setCreateError] = useState('');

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

  const selectedNewCategory = useMemo(
    () => categories.find((c) => c._id === newCategoryId) || null,
    [categories, newCategoryId]
  );

  const handleBarcodeScan = async (code: string) => {
    setLookingUpBarcode(true);
    try {
      const res = await api.getVariantByBarcode(code);
      if (res.variant) {
        setScannedVariant(res.variant);
        setTxType(res.variant.currentStock > 0 ? 'OUT' : 'IN');
        setTxQty('1');
        setTxDate(new Date().toISOString().slice(0, 10));
        setTxInvoice('');
        setTxCustomer('');
        setTxError('');
      } else {
        setNewBarcode(code);
        setNewCategoryId(categories[0]?._id || '');
        setNewSubcategoryId('');
        setNewSizeName('');
        setNewPartNumber('');
        setNewBrand('');
        setNewLocation('');
        setNewUnitPrice('');
        setNewCurrentStock('0');
        setNewMinStockCount(String(settings?.defaultMinStockLevel ?? 3));
        setNewNote('');
        setCreateError('');
        setCreateOpen(true);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Barcode lookup failed', 'error');
    } finally {
      setLookingUpBarcode(false);
    }
  };

  const handleSaveScannedTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scannedVariant) return;

    const qty = Number(txQty);
    if (Number.isNaN(qty) || qty <= 0) {
      setTxError('Quantity must be greater than 0.');
      return;
    }
    if (txType === 'OUT' && qty > scannedVariant.currentStock) {
      setTxError(`Cannot reduce ${qty}. Only ${scannedVariant.currentStock} in stock.`);
      return;
    }

    const reference = (txType === 'IN' ? txInvoice : txCustomer).trim();
    if (!reference) {
      setTxError(
        txType === 'IN'
          ? 'Invoice number is required for Stock In.'
          : 'Customer name is required for Stock Out.'
      );
      return;
    }

    setTxSubmitting(true);
    setTxError('');
    try {
      const res = await api.createTransaction({
        variantId: scannedVariant._id,
        type: txType,
        quantity: qty,
        date: txDate,
        note: reference,
        invoiceNumber: txType === 'IN' ? reference : undefined,
        customerName: txType === 'OUT' ? reference : undefined,
      });

      if (txType === 'OUT' && res.isLowStock) {
        notify(
          `Low Stock Alert: ${scannedVariant.category?.name || ''} ${scannedVariant.sizeName} has only ${res.variant.currentStock} left (Min: ${res.variant.minStockCount})`,
          'warning'
        );
      } else {
        notify(
          txType === 'IN'
            ? `Added +${qty} to ${scannedVariant.sizeName}.`
            : `Reduced -${qty} from ${scannedVariant.sizeName}.`,
          'success'
        );
      }

      setScannedVariant(null);
      await Promise.all([loadCategories(true), refreshGlobal()]);
    } catch (err) {
      setTxError(err instanceof Error ? err.message : 'Failed to save transaction');
    } finally {
      setTxSubmitting(false);
    }
  };

  const handleCreateScannedItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryId) {
      setCreateError('Please select a category.');
      return;
    }
    const parsedPrice = newUnitPrice.trim() === '' ? 0 : Number(newUnitPrice);
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setCreateError('Please enter a valid price.');
      return;
    }
    setCreatingItem(true);
    setCreateError('');
    try {
      await api.createVariant({
        categoryId: newCategoryId,
        subcategoryId: newSubcategoryId || null,
        sizeName: newSizeName.trim(),
        partNumber: newPartNumber.trim(),
        barcode: newBarcode.trim(),
        location: newLocation.trim().toUpperCase(),
        brand: newBrand.trim(),
        unitPrice: parsedPrice,
        currentStock: Number(newCurrentStock),
        minStockCount: Number(newMinStockCount),
        note: newNote.trim() || undefined,
      });
      notify(`Added "${newSizeName.trim()}" with barcode.`, 'success');
      setCreateOpen(false);
      await Promise.all([loadCategories(true), refreshGlobal()]);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create item');
    } finally {
      setCreatingItem(false);
    }
  };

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
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={lookingUpBarcode}
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#d97706] hover:bg-[#b45309] disabled:opacity-60 text-white text-xs font-semibold transition-colors"
            >
              <ScanBarcode className="w-4 h-4" />
              <span className="hidden sm:inline">Scan for Stock In/Out</span>
              <span className="sm:hidden">Scan</span>
            </button>
            <NotificationBell />
          </div>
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
                            <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                              <h3 className="font-bold text-base text-slate-900 truncate">
                                {v.sizeName}
                              </h3>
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

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleBarcodeScan}
        title="Scan for Stock In / Out"
      />

      {scannedVariant && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{scannedVariant.sizeName}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {[scannedVariant.category?.name, scannedVariant.brand, scannedVariant.barcode]
                    .filter(Boolean)
                    .join(' · ')}{' '}
                  · In Stock: <span className="font-bold text-slate-900">{scannedVariant.currentStock}</span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setTxType('IN');
                  setTxError('');
                }}
                className={`py-2.5 rounded-xl text-xs font-bold transition-colors ${
                  txType === 'IN'
                    ? 'bg-[#10a352] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Stock In (+)
              </button>
              <button
                type="button"
                disabled={scannedVariant.currentStock === 0}
                onClick={() => {
                  setTxType('OUT');
                  setTxError('');
                }}
                className={`py-2.5 rounded-xl text-xs font-bold transition-colors disabled:opacity-40 ${
                  txType === 'OUT'
                    ? 'bg-[#d93644] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Stock Out (-)
              </button>
            </div>

            {txError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
                {txError}
              </div>
            )}

            <form onSubmit={handleSaveScannedTransaction} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Quantity</label>
                <input
                  type="number"
                  min={1}
                  max={txType === 'OUT' ? scannedVariant.currentStock : undefined}
                  required
                  value={txQty}
                  onChange={(e) => setTxQty(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1">Date</label>
                <input
                  type="date"
                  required
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              {txType === 'IN' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Invoice Number *
                  </label>
                  <input
                    required
                    value={txInvoice}
                    onChange={(e) => setTxInvoice(e.target.value)}
                    placeholder="Supplier / invoice number"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Customer Name *
                  </label>
                  <input
                    required
                    value={txCustomer}
                    onChange={(e) => setTxCustomer(e.target.value)}
                    placeholder="Customer name / sold or used"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setScannedVariant(null)}
                  className="py-3 rounded-2xl bg-[#737c8b] hover:bg-[#5f6775] text-white text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={txSubmitting}
                  className={`py-3 rounded-2xl text-white text-sm font-semibold disabled:opacity-50 ${
                    txType === 'IN'
                      ? 'bg-[#10a352] hover:bg-[#0d8d46]'
                      : 'bg-[#d93644] hover:bg-[#c02a37]'
                  }`}
                >
                  {txSubmitting ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Barcode Not Found — Create New Item"
      >
        <form onSubmit={handleCreateScannedItem} className="space-y-4">
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
            No item found for barcode <span className="font-mono font-bold">{newBarcode}</span>. Fill
            the details below to create a new item.
          </div>

          {createError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {createError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Category *</label>
              <select
                required
                value={newCategoryId}
                onChange={(e) => {
                  setNewCategoryId(e.target.value);
                  setNewSubcategoryId('');
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="">Select category</option>
                {categories.map((cat) => (
                  <option key={cat._id} value={cat._id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            {selectedNewCategory?.subcategories && selectedNewCategory.subcategories.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Subcategory
                </label>
                <select
                  value={newSubcategoryId}
                  onChange={(e) => setNewSubcategoryId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="">None</option>
                  {selectedNewCategory.subcategories.map((sub) => (
                    <option key={sub._id} value={sub._id}>
                      {sub.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Model / Size Name *
              </label>
              <input
                required
                value={newSizeName}
                onChange={(e) => setNewSizeName(e.target.value)}
                placeholder="e.g. Wiper 10mm"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Part Number</label>
              <input
                value={newPartNumber}
                onChange={(e) => setNewPartNumber(e.target.value)}
                placeholder="e.g. PN-12345"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Brand</label>
              <input
                value={newBrand}
                onChange={(e) => setNewBrand(e.target.value)}
                placeholder="e.g. Bosch, Denso"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Location (Cupboard / Rack)
              </label>
              <input
                value={newLocation}
                onChange={(e) => setNewLocation(e.target.value.toUpperCase())}
                placeholder="e.g. C-1, R-2"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Barcode</label>
              <input
                value={newBarcode}
                onChange={(e) => setNewBarcode(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono bg-slate-50"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Price ({currency})
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={newUnitPrice}
                onChange={(e) => setNewUnitPrice(e.target.value.replace(/[^0-9.]/g, ''))}
                placeholder="0"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">In Stock *</label>
              <input
                type="number"
                min={0}
                required
                value={newCurrentStock}
                onChange={(e) => setNewCurrentStock(e.target.value)}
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
                value={newMinStockCount}
                onChange={(e) => setNewMinStockCount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          {Number(newCurrentStock) > 0 && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Opening Note (Supplier / invoice)
              </label>
              <input
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder="e.g. Supplier delivery"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingItem}
              className="px-4 py-2 rounded-xl bg-[#d97706] text-white text-sm font-semibold hover:bg-[#b45309] disabled:opacity-50"
            >
              {creatingItem ? 'Saving...' : 'Save Item'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
