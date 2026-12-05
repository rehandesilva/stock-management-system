'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Plus, Edit2, Trash2 } from 'lucide-react';
import Modal from './Modal';
import ConfirmDeleteModal from './ConfirmDeleteModal';
import { api } from '@/lib/api-client';
import { useAppContext } from './AppContext';
import type { CategoryDTO } from '@/types/inventory';

interface CategoryCardsGridProps {
  categories: CategoryDTO[];
  onReload: () => Promise<void>;
  allowManage?: boolean;
}

export default function CategoryCardsGrid({
  categories,
  onReload,
  allowManage = true,
}: CategoryCardsGridProps) {
  const { notify, refreshGlobal } = useAppContext();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryDTO | null>(null);
  const [form, setForm] = useState({ name: '', description: '', color: '#6366f1', imageUrl: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CategoryDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openCreate = () => {
    setError('');
    setEditing(null);
    setForm({ name: '', description: '', color: '#6366f1', imageUrl: '' });
    setModalOpen(true);
  };

  const openEdit = (e: React.MouseEvent, cat: CategoryDTO) => {
    e.preventDefault();
    e.stopPropagation();
    setError('');
    setEditing(cat);
    setForm({
      name: cat.name,
      description: cat.description || '',
      color: cat.color || '#6366f1',
      imageUrl: cat.imageUrl || '',
    });
    setModalOpen(true);
  };

  const handleDelete = (e: React.MouseEvent, cat: CategoryDTO) => {
    e.preventDefault();
    e.stopPropagation();
    setDeleteTarget(cat);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteCategory(deleteTarget._id);
      notify(`Category "${deleteTarget.name}" deleted.`, 'success');
      setDeleteTarget(null);
      await Promise.all([onReload(), refreshGlobal()]);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete category', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editing) {
        await api.updateCategory(editing._id, form);
        notify(`Category "${form.name}" updated.`, 'success');
      } else {
        await api.createCategory(form);
        notify(`Category "${form.name}" created.`, 'success');
      }
      setModalOpen(false);
      await Promise.all([onReload(), refreshGlobal()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save category');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {allowManage && (
        <div className="flex justify-end mb-4">
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700"
          >
            <Plus className="w-4 h-4" />
            Add Category
          </button>
        </div>
      )}

      {categories.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          No categories found in MongoDB. Create a category (e.g. Wiper, Brake Pad) to get started.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {categories.map((cat) => {
            const hasLow = cat.lowStockCount > 0;
            return (
              <Link
                key={cat._id}
                href={`/inventory/${cat._id}`}
                className="group relative bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:shadow-md hover:border-indigo-200 transition-all block"
              >
                {allowManage && (
                  <div className="absolute top-3 right-3 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={(e) => openEdit(e, cat)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                      title="Edit Category"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleDelete(e, cat)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      title="Delete Category"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="mb-3">
                  {cat.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={cat.imageUrl}
                      alt={cat.name}
                      className="w-10 h-10 rounded-xl object-cover border border-slate-100"
                    />
                  ) : (
                    <span
                      className="inline-block w-6 h-6 rounded-lg"
                      style={{ backgroundColor: cat.color || '#6366f1' }}
                    />
                  )}
                </div>

                <h4 className="font-bold text-base text-slate-900 truncate">{cat.name}</h4>
                <p className="mt-0.5 text-sm text-slate-500">
                  {cat.variantCount} {cat.variantCount === 1 ? 'size' : 'sizes'} · {cat.totalStock}{' '}
                  units
                </p>

                <div className="mt-3">
                  {hasLow ? (
                    <span className="inline-flex items-center px-3 py-0.5 rounded-full text-xs font-semibold bg-rose-500 text-white">
                      {cat.lowStockCount} low
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-3 py-0.5 rounded-full text-xs font-semibold bg-emerald-600 text-white">
                      All good
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Category' : 'Add Category'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {error}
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
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Category'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        itemName={deleteTarget?.name}
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </>
  );
}
