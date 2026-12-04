'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CloudUpload, Database, Edit2, Plus, Save, Trash2, X } from 'lucide-react';
import { api } from '@/lib/api-client';
import { useAppContext } from '@/components/AppContext';
import Modal from '@/components/Modal';
import type { AppSettingsDTO, CategoryDTO, SubcategoryDTO } from '@/types/inventory';

function SettingsForm({
  initialSettings,
  onSaved,
}: {
  initialSettings: AppSettingsDTO | null;
  onSaved: () => Promise<void>;
}) {
  const { notify } = useAppContext();
  const [companyName, setCompanyName] = useState(initialSettings?.companyName || '');
  const [currencySymbol, setCurrencySymbol] = useState(initialSettings?.currencySymbol || 'LKR');
  const [defaultMinStockLevel, setDefaultMinStockLevel] = useState(
    String(initialSettings?.defaultMinStockLevel ?? 5)
  );
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateSettings({
        companyName: companyName.trim(),
        currencySymbol: currencySymbol.trim(),
        defaultMinStockLevel: Number(defaultMinStockLevel),
      });
      await onSaved();
      notify('Settings saved to MongoDB.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="bg-white rounded-2xl border border-slate-100 p-5 shadow-xs space-y-4"
    >
      <h2 className="text-sm font-bold text-slate-900">Store Preferences</h2>

      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1">Store / App Name</label>
        <input
          value={companyName}
          onChange={(e) => setCompanyName(e.target.value)}
          placeholder="e.g. PartsStock"
          className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Currency Symbol
          </label>
          <input
            value={currencySymbol}
            onChange={(e) => setCurrencySymbol(e.target.value)}
            placeholder="e.g. Rs or $"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Default Reorder Limit
          </label>
          <input
            type="number"
            min={0}
            required
            value={defaultMinStockLevel}
            onChange={(e) => setDefaultMinStockLevel(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
          />
        </div>
      </div>

      <div className="flex justify-end pt-1">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#d97706] text-white text-sm font-semibold hover:bg-[#b45309] disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>
    </form>
  );
}

export default function SettingsPage() {
  const { settings, notify, refreshGlobal } = useAppContext();
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [loadingCats, setLoadingCats] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryDTO | null>(null);
  const [form, setForm] = useState({ name: '', description: '', color: '#d97706', imageUrl: '' });
  const [savingCat, setSavingCat] = useState(false);
  const [catError, setCatError] = useState('');

  const [subModalOpen, setSubModalOpen] = useState(false);
  const [subParentCat, setSubParentCat] = useState<CategoryDTO | null>(null);
  const [editingSub, setEditingSub] = useState<SubcategoryDTO | null>(null);
  const [subName, setSubName] = useState('');
  const [savingSub, setSavingSub] = useState(false);
  const [subError, setSubError] = useState('');

  const [backupStatus, setBackupStatus] = useState<{
    configured: boolean;
    connected: boolean;
    database?: string;
    lastBackup: {
      createdAt: string;
      totalDocuments: number;
      counts: Record<string, number>;
    } | null;
    error?: string;
  } | null>(null);
  const [backingUp, setBackingUp] = useState(false);

  const loadCategories = useCallback(async () => {
    setLoadingCats(true);
    try {
      const data = await api.getCategories();
      setCategories(data);
    } finally {
      setLoadingCats(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([api.getCategories(), api.getBackupStatus().catch(() => null)])
      .then(([data, backup]) => {
        if (!active) return;
        setCategories(data);
        if (backup) setBackupStatus(backup);
      })
      .finally(() => {
        if (active) setLoadingCats(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRunBackup = async () => {
    setBackingUp(true);
    try {
      const res = await api.runBackup();
      notify(res.message, 'success');
      const updated = await api.getBackupStatus();
      setBackupStatus(updated);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Backup failed', 'error');
    } finally {
      setBackingUp(false);
    }
  };

  const openCreate = () => {
    setCatError('');
    setEditing(null);
    setForm({ name: '', description: '', color: '#d97706', imageUrl: '' });
    setModalOpen(true);
  };

  const openEdit = (cat: CategoryDTO) => {
    setCatError('');
    setEditing(cat);
    setForm({
      name: cat.name,
      description: cat.description || '',
      color: cat.color || '#d97706',
      imageUrl: cat.imageUrl || '',
    });
    setModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCat(true);
    setCatError('');
    try {
      if (editing) {
        await api.updateCategory(editing._id, form);
        notify(`Category "${form.name}" updated.`, 'success');
      } else {
        await api.createCategory(form);
        notify(`Category "${form.name}" created.`, 'success');
      }
      setModalOpen(false);
      await Promise.all([loadCategories(), refreshGlobal()]);
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Failed to save category');
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = async (cat: CategoryDTO) => {
    if (!window.confirm(`Delete category "${cat.name}"?`)) return;
    try {
      await api.deleteCategory(cat._id);
      notify(`Category "${cat.name}" deleted.`, 'success');
      await Promise.all([loadCategories(), refreshGlobal()]);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete category', 'error');
    }
  };

  const openAddSubcategory = (cat: CategoryDTO) => {
    setSubError('');
    setSubParentCat(cat);
    setEditingSub(null);
    setSubName('');
    setSubModalOpen(true);
  };

  const openEditSubcategory = (cat: CategoryDTO, sub: SubcategoryDTO) => {
    setSubError('');
    setSubParentCat(cat);
    setEditingSub(sub);
    setSubName(sub.name);
    setSubModalOpen(true);
  };

  const handleSaveSubcategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subParentCat) return;
    setSavingSub(true);
    setSubError('');
    try {
      if (editingSub) {
        await api.updateSubcategory(editingSub._id, { name: subName.trim() });
        notify(`Subcategory "${subName.trim()}" updated.`, 'success');
      } else {
        await api.createSubcategory({
          categoryId: subParentCat._id,
          name: subName.trim(),
        });
        notify(`Subcategory "${subName.trim()}" added to ${subParentCat.name}.`, 'success');
      }
      setSubModalOpen(false);
      await loadCategories();
    } catch (err) {
      setSubError(err instanceof Error ? err.message : 'Failed to save subcategory');
    } finally {
      setSavingSub(false);
    }
  };

  const handleDeleteSubcategory = async (sub: SubcategoryDTO) => {
    if (!window.confirm(`Delete subcategory "${sub.name}"?`)) return;
    try {
      await api.deleteSubcategory(sub._id);
      notify(`Subcategory "${sub.name}" deleted.`, 'success');
      await loadCategories();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete subcategory', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#334155] rounded-b-[28px] lg:rounded-3xl px-5 pt-6 pb-6 text-white shadow-sm">
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-xs text-white/90 mt-1">
          Manage categories, subcategories, and store preferences in MongoDB
        </p>
      </div>

      <div className="px-4 lg:px-0 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-100 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Categories & Subcategories</h2>
              <p className="text-xs text-slate-500">
                Add or edit categories and their subcategories
              </p>
            </div>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#d97706] text-white text-xs font-semibold hover:bg-[#b45309]"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Category
            </button>
          </div>

          {loadingCats && categories.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">Loading categories...</p>
          ) : categories.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              No categories yet. Click &quot;Add Category&quot; to create one.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {categories.map((cat) => (
                <div key={cat._id} className="py-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {cat.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={cat.imageUrl}
                          alt={cat.name}
                          className="w-8 h-8 rounded-lg object-cover shrink-0 border border-slate-200"
                        />
                      ) : (
                        <span
                          className="w-4 h-4 rounded-full shrink-0"
                          style={{ backgroundColor: cat.color || '#d97706' }}
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{cat.name}</p>
                        <p className="text-xs text-slate-500">
                          {cat.variantCount} {cat.variantCount === 1 ? 'model' : 'models'} ·{' '}
                          {cat.totalStock} units
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openAddSubcategory(cat)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
                      >
                        <Plus className="w-3 h-3" />
                        Subcategory
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(cat)}
                        className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                        aria-label={`Edit ${cat.name}`}
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCategory(cat)}
                        className="p-2 rounded-lg text-rose-600 hover:bg-rose-50"
                        aria-label={`Delete ${cat.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {cat.subcategories && cat.subcategories.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pl-8">
                      {cat.subcategories.map((sub) => (
                        <span
                          key={sub._id}
                          className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-slate-100 text-xs font-medium text-slate-700"
                        >
                          <button
                            type="button"
                            onClick={() => openEditSubcategory(cat, sub)}
                            className="hover:text-[#d97706]"
                            title="Edit subcategory"
                          >
                            {sub.name}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSubcategory(sub)}
                            className="p-0.5 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            aria-label={`Delete ${sub.name}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-5">
          <SettingsForm
            key={settings?._id || 'initial'}
            initialSettings={settings}
            onSaved={refreshGlobal}
          />

          <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Database className="w-4 h-4 text-[#d97706]" />
                  Database Backup
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Automatically syncs every change to your backup MongoDB
                </p>
              </div>
              {backupStatus && (
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                    backupStatus.connected
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  {backupStatus.connected
                    ? 'Connected'
                    : backupStatus.configured
                    ? 'Disconnected'
                    : 'Not Set'}
                </span>
              )}
            </div>

            {backupStatus?.error && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                {backupStatus.error}
              </div>
            )}

            {backupStatus?.lastBackup && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <p className="text-slate-600">
                  Last backup:{' '}
                  <span className="font-semibold text-slate-900">
                    {new Date(backupStatus.lastBackup.createdAt).toLocaleString()}
                  </span>
                </p>
                <p className="text-slate-600">
                  Total documents backed up:{' '}
                  <span className="font-semibold text-slate-900">
                    {backupStatus.lastBackup.totalDocuments}
                  </span>
                </p>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleRunBackup}
                disabled={backingUp || !backupStatus?.configured}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0f172a] hover:bg-slate-800 text-white text-sm font-semibold disabled:opacity-50"
              >
                <CloudUpload className="w-4 h-4" />
                {backingUp ? 'Backing up...' : 'Backup Now'}
              </button>
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Category' : 'Add Category'}
      >
        <form onSubmit={handleSaveCategory} className="space-y-4">
          {catError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {catError}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Category Name *
            </label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Wiper"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Picture URL
            </label>
            <input
              type="url"
              value={form.imageUrl}
              onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
              placeholder="https://example.com/photo.png"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingCat}
              className="px-4 py-2 rounded-xl bg-[#d97706] text-white text-sm font-semibold hover:bg-[#b45309] disabled:opacity-50"
            >
              {savingCat ? 'Saving...' : editing ? 'Save Changes' : 'Create Category'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={subModalOpen}
        onClose={() => setSubModalOpen(false)}
        title={
          editingSub
            ? `Edit Subcategory (${subParentCat?.name || ''})`
            : `Add Subcategory to ${subParentCat?.name || ''}`
        }
      >
        <form onSubmit={handleSaveSubcategory} className="space-y-4">
          {subError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {subError}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Subcategory Name *
            </label>
            <input
              required
              value={subName}
              onChange={(e) => setSubName(e.target.value)}
              placeholder="e.g. Front, Rear, Heavy Duty"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSubModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingSub}
              className="px-4 py-2 rounded-xl bg-[#d97706] text-white text-sm font-semibold hover:bg-[#b45309] disabled:opacity-50"
            >
              {savingSub ? 'Saving...' : editingSub ? 'Save Changes' : 'Add Subcategory'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
