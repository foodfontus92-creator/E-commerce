import { useMemo, useState } from 'react';
import { FolderTree, Plus, Sparkles, Tag, Trash2 } from 'lucide-react';
import { api, extractErrorMessage } from '../../lib/api';
import type { CatalogTagItem, CategoryItem } from '../../types/api';

interface AdminCategoriesTabProps {
  categories: CategoryItem[];
  tags: CatalogTagItem[];
  onReload: () => Promise<void>;
  onError: (msg: string) => void;
  onNotify: (msg: string) => void;
}

const SUGGESTED_TAGS: Array<{ groupName: string; name: string }> = [
  { groupName: 'Etapa de Vida', name: 'Cachorro / Gatito' },
  { groupName: 'Etapa de Vida', name: 'Adulto' },
  { groupName: 'Etapa de Vida', name: 'Senior (+7 años)' },
  { groupName: 'Etapa de Vida', name: 'Todas las etapas' },
  { groupName: 'Tamaño / Raza', name: 'Raza Pequeña / Mini' },
  { groupName: 'Tamaño / Raza', name: 'Raza Mediana' },
  { groupName: 'Tamaño / Raza', name: 'Raza Grande / Gigante' },
  { groupName: 'Tipo de Producto', name: 'Alimento Seco' },
  { groupName: 'Tipo de Producto', name: 'Alimento Húmedo' },
  { groupName: 'Tipo de Producto', name: 'Dieta BARF / Natural' },
  { groupName: 'Tipo de Producto', name: 'Snacks y Premios' },
  { groupName: 'Tipo de Producto', name: 'Accesorios y Juguetes' },
  { groupName: 'Tipo de Producto', name: 'Higiene y Cuidado' },
  { groupName: 'Necesidad Especial', name: 'Esterilizado / Light' },
  { groupName: 'Necesidad Especial', name: 'Hipoalergénico / Sin Granos' },
];

export function AdminCategoriesTab({
  categories,
  tags,
  onReload,
  onError,
  onNotify,
}: AdminCategoriesTabProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  // Características / Etiquetas
  const [tagGroup, setTagGroup] = useState('Etapa de Vida');
  const [tagName, setTagName] = useState('');
  const [savingTag, setSavingTag] = useState(false);
  const [seedingPresets, setSeedingPresets] = useState(false);

  const groupedTags = useMemo(() => {
    const map = new Map<string, CatalogTagItem[]>();
    for (const t of tags) {
      const list = map.get(t.groupName) ?? [];
      list.push(t);
      map.set(t.groupName, list);
    }
    return Array.from(map.entries());
  }, [tags]);

  const existingGroups = useMemo(() => {
    const defaults = ['Etapa de Vida', 'Tamaño / Raza', 'Tipo de Producto', 'Necesidad Especial'];
    const merged = new Set<string>([...defaults, ...tags.map((t) => t.groupName)]);
    return Array.from(merged);
  }, [tags]);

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

  const handleCreateTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tagGroup.trim() || !tagName.trim()) return;
    setSavingTag(true);
    try {
      await api.post('/admin/tags', {
        groupName: tagGroup.trim(),
        name: tagName.trim(),
        active: true,
      });
      setTagName('');
      onNotify('Característica agregada al catálogo.');
      await onReload();
    } catch (err) {
      onError(extractErrorMessage(err, 'No se pudo crear la característica.'));
    } finally {
      setSavingTag(false);
    }
  };

  const handleToggleTagActive = async (tag: CatalogTagItem) => {
    try {
      await api.put(`/admin/tags/${tag.id}`, {
        groupName: tag.groupName,
        name: tag.name,
        active: !tag.active,
      });
      onNotify(`Característica "${tag.name}" ${tag.active ? 'desactivada' : 'activada'}.`);
      await onReload();
    } catch (err) {
      onError(extractErrorMessage(err, 'No se pudo actualizar la característica.'));
    }
  };

  const handleSeedPresets = async () => {
    setSeedingPresets(true);
    let createdCount = 0;
    try {
      for (const item of SUGGESTED_TAGS) {
        const alreadyExists = tags.some(
          (t) =>
            t.groupName.toLowerCase() === item.groupName.toLowerCase() &&
            t.name.toLowerCase() === item.name.toLowerCase()
        );
        if (!alreadyExists) {
          await api.post('/admin/tags', {
            groupName: item.groupName,
            name: item.name,
            active: true,
          });
          createdCount++;
        }
      }
      onNotify(
        createdCount > 0
          ? `Se agregaron ${createdCount} características base para mascotas y accesorios.`
          : 'Todas las características sugeridas ya estaban cargadas.'
      );
      await onReload();
    } catch (err) {
      onError(extractErrorMessage(err, 'Error al cargar las características sugeridas.'));
    } finally {
      setSeedingPresets(false);
    }
  };

  return (
    <div className="mt-6 space-y-10">
      {/* SECCIÓN 1: CATEGORÍAS PRINCIPALES */}
      <div className="grid gap-8 lg:grid-cols-12">
        <section className="lg:col-span-4">
          <form
            onSubmit={handleCreate}
            className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <Plus className="h-4 w-4 text-emerald-600" />
              Nueva Categoría Principal
            </h2>
            <p className="text-[11px] text-slate-500">
              Ej: Perros, Gatos, Aves, Roedores, Peces, Accesorios, Farmacia.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-600">Nombre *</label>
              <input
                required
                maxLength={100}
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Perros / Gatos / Accesorios"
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

      {/* SECCIÓN 2: CARACTERÍSTICAS Y FILTROS DINÁMICOS */}
      <div className="grid gap-8 border-t border-slate-200 pt-8 lg:grid-cols-12">
        <section className="space-y-4 lg:col-span-4">
          <form
            onSubmit={handleCreateTag}
            className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <Tag className="h-4 w-4 text-emerald-600" />
              Nueva Característica / Filtro
            </h2>
            <p className="text-[11px] text-slate-500">
              Crea etiquetas agrupadas (ej. Cachorro, Adulto, Raza Pequeña, Esterilizado, Accesorios) para asignarlas a tus productos y filtrar en la tienda.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-600">
                Grupo de filtro *
              </label>
              <input
                required
                maxLength={80}
                list="tag-group-suggestions"
                type="text"
                value={tagGroup}
                onChange={(e) => setTagGroup(e.target.value)}
                placeholder="Ej: Etapa de Vida, Tamaño, Tipo de Producto"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
              />
              <datalist id="tag-group-suggestions">
                {existingGroups.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600">
                Nombre de característica *
              </label>
              <input
                required
                maxLength={80}
                type="text"
                value={tagName}
                onChange={(e) => setTagName(e.target.value)}
                placeholder="Ej: Cachorro, Adulto, Raza Grande, Juguetes"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={savingTag}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {savingTag ? 'Agregando...' : 'Agregar característica'}
            </button>
          </form>

          <div className="rounded-3xl border border-amber-200 bg-amber-50/70 p-4">
            <p className="text-xs font-extrabold text-amber-900">
              ¿Quieres cargar características base automáticamente?
            </p>
            <p className="mt-1 text-[11px] text-amber-800">
              Crea en un clic las etiquetas más usadas en pet shops (Cachorro, Adulto, Senior, Razas, BARF, Snacks, Accesorios e Higiene). Luego puedes editar o desactivar las que quieras.
            </p>
            <button
              type="button"
              disabled={seedingPresets}
              onClick={() => void handleSeedPresets()}
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-amber-700 disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {seedingPresets ? 'Cargando...' : 'Cargar sugerencias Pet Shop'}
            </button>
          </div>
        </section>

        <section className="space-y-4 lg:col-span-8">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <Tag className="h-4 w-4 text-slate-600" />
            Características Activas e Inactivas ({tags.length})
          </h2>

          {groupedTags.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              Aún no has creado características. Usa el formulario de la izquierda o presiona{' '}
              <strong>"Cargar sugerencias Pet Shop"</strong>.
            </div>
          ) : (
            <div className="space-y-4">
              {groupedTags.map(([group, items]) => (
                <div
                  key={group}
                  className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    {group} ({items.length})
                  </h3>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {items.map((tag) => (
                      <div
                        key={tag.id}
                        className={`inline-flex items-center gap-2 rounded-2xl border px-3 py-1.5 text-xs font-bold ${
                          tag.active
                            ? 'border-emerald-200 bg-emerald-50/70 text-slate-800'
                            : 'border-slate-200 bg-slate-100 text-slate-400 line-through'
                        }`}
                      >
                        <span>{tag.name}</span>
                        <button
                          type="button"
                          onClick={() => void handleToggleTagActive(tag)}
                          className="rounded-lg bg-white px-2 py-0.5 text-[10px] font-extrabold text-slate-600 shadow-2xs hover:bg-slate-50"
                        >
                          {tag.active ? 'Ocultar' : 'Activar'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}