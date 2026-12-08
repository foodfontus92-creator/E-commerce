import { useState } from 'react';
import { FolderTree, Plus, Trash2 } from 'lucide-react';
import { api, extractErrorMessage } from '../../lib/api';
import type { CategoryItem } from '../../types/api';

interface AdminCategoriesTabProps {
  categories: CategoryItem[];
  onReload: () => Promise<void>;
  onError: (msg: string) => void;
  onNotify: (msg: string) => void;
}

export function AdminCategoriesTab({
  categories,
  onReload,
  onError,
  onNotify,
}: AdminCategoriesTabProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await api.post('/admin/categories', {
        name: name.trim(),
        description: description.trim() || undefined,
        active: true,
      });
      setName('');
      setDescription('');
      onNotify('Categoría creada correctamente.');
      await onReload();
    } catch (err) {
      onError(extractErrorMessage(err, 'No se pudo crear la categoría.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (cat: CategoryItem) => {
    try {
      await api.put(`/admin/categories/${cat.id}`, {
        name: cat.name,
        slug: cat.slug,
        description: cat.description || undefined,
        active: !cat.active,
      });
      onNotify(`Categoría "${cat.name}" ${cat.active ? 'desactivada' : 'activada'}.`);
      await onReload();
    } catch (err) {
      onError(extractErrorMessage(err, 'No se pudo actualizar la categoría.'));
    }
  };

  const handleDelete = async (cat: CategoryItem) => {
    try {
      await api.delete(`/admin/categories/${cat.id}`);
      onNotify(`Categoría "${cat.name}" deshabilitada.`);
      await onReload();
    } catch (err) {
      onError(extractErrorMessage(err, 'No se pudo deshabilitar la categoría.'));
    }
  };

  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-12">
      <section className="lg:col-span-4">
        <form
          onSubmit={handleCreate}
          className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <Plus className="h-4 w-4 text-emerald-600" />
            Nueva Categoría
          </h2>
          <div>
            <label className="block text-xs font-bold text-slate-600">Nombre *</label>
            <input
              required
              maxLength={100}
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Sacos Premium 15 kg"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600">Descripción</label>
            <textarea
              rows={2}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descripción opcional para organización interna"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {saving ? 'Guardando...' : 'Crear categoría'}
          </button>
        </form>
      </section>

      <section className="space-y-3 lg:col-span-8">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
          <FolderTree className="h-4 w-4 text-slate-600" />
          Categorías Registradas ({categories.length})
        </h2>

        {categories.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
            Aún no hay categorías creadas para esta tienda.
          </div>
        ) : (
          <div className="space-y-2.5">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-extrabold text-slate-900">{cat.name}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-600">
                      {cat.slug}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        cat.active
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {cat.active ? 'Activa' : 'Inactiva'}
                    </span>
                  </div>
                  {cat.description && (
                    <p className="mt-1 text-xs text-slate-500">{cat.description}</p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(cat)}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    {cat.active ? 'Desactivar' : 'Activar'}
                  </button>
                  {cat.active && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(cat)}
                      className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
