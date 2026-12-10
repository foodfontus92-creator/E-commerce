import { useMemo, useState } from 'react';
import { FolderTree, ImagePlus, Link2, Pencil, Plus, Sparkles, Tag, Trash2, X } from 'lucide-react';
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

function compressImageToDataUrl(file: File, maxSide = 480): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('El archivo no es una imagen válida.'));
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const width = Math.round(img.width * scale);
        const height = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/webp', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function AdminCategoriesTab({
  categories,
  tags,
  onReload,
  onError,
  onNotify,
}: AdminCategoriesTabProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [saving, setSaving] = useState(false);

  // Edición inline de categoría (nombre, descripción y foto circular)
  const [editingCat, setEditingCat] = useState<CategoryItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editImageUrl, setEditImageUrl] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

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

  const handleFilePick = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const optimized = await compressImageToDataUrl(file);
      setter(optimized);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error al procesar la imagen.');
    } finally {
      e.target.value = '';
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await api.post('/admin/categories', {
        name: name.trim(),
        description: description.trim() || undefined,
        imageUrl: imageUrl.trim() || undefined,
        active: true,
      });
      setName('');
      setDescription('');
      setImageUrl('');
      onNotify('Categoría creada correctamente.');
      await onReload();
    } catch (err) {
      onError(extractErrorMessage(err, 'No se pudo crear la categoría.'));
    } finally {
      setSaving(false);
    }
  };

  const startEditCategory = (cat: CategoryItem) => {
    setEditingCat(cat);
    setEditName(cat.name);
    setEditDescription(cat.description || '');
    setEditImageUrl(cat.imageUrl || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCat || !editName.trim()) return;
    setSavingEdit(true);
    try {
      await api.put(`/admin/categories/${editingCat.id}`, {
        name: editName.trim(),
        slug: editingCat.slug,
        description: editDescription.trim() || undefined,
        imageUrl: editImageUrl.trim() || undefined,
        active: editingCat.active,
      });
      setEditingCat(null);
      onNotify(`Categoría "${editName.trim()}" actualizada.`);
      await onReload();
    } catch (err) {
      onError(extractErrorMessage(err, 'No se pudo actualizar la categoría.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleActive = async (cat: CategoryItem) => {
    try {
      await api.put(`/admin/categories/${cat.id}`, {
        name: cat.name,
        slug: cat.slug,
        description: cat.description || undefined,
        imageUrl: cat.imageUrl || undefined,
        active: !cat.active,
      });
      onNotify(`Categoría "${cat.name}" ${cat.active ? 'desactivada' : 'activada'}.`);
      await onReload();
    } catch (err) {
      onError(extractErrorMessage(err, 'No se pudo actualizar la categoría.'));
    }
  };

  const handleDelete = async (cat: CategoryItem) => {
    if (!window.confirm(`¿Eliminar definitivamente la categoría "${cat.name}"? Los productos asociados quedarán sin categoría.`)) {
      return;
    }
    try {
      await api.delete(`/admin/categories/${cat.id}`);
      onNotify(`Categoría "${cat.name}" eliminada definitivamente.`);
      await onReload();
    } catch (err) {
      onError(extractErrorMessage(err, 'No se pudo eliminar la categoría.'));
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

  const handleDeleteTag = async (tag: CatalogTagItem) => {
    if (!window.confirm(`¿Eliminar definitivamente la característica "${tag.name}"?`)) {
      return;
    }
    try {
      await api.delete(`/admin/tags/${tag.id}`);
      onNotify(`Característica "${tag.name}" eliminada definitivamente.`);
      await onReload();
    } catch (err) {
      onError(extractErrorMessage(err, 'No se pudo eliminar la característica.'));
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
              Ej: Perros, Gatos, Aves, Roedores, Accesorios, Aseo Hogar.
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

            {/* Imagen circular de categoría */}
            <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3">
              <label className="block text-xs font-bold text-slate-700">
                Foto de categoría circular
              </label>
              <div className="flex items-center gap-3">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-slate-200 shadow-xs">
                  {imageUrl ? (
                    <img src={imageUrl} alt="Vista previa" className="h-full w-full object-cover" />
                  ) : (
                    <ImagePlus className="h-5 w-5 text-slate-400" />
                  )}
                </div>
                <div className="flex-1 space-y-1.5">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 shadow-2xs hover:bg-slate-50">
                    <ImagePlus className="h-3.5 w-3.5 text-emerald-600" />
                    Subir foto desde PC
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleFilePick(e, setImageUrl)}
                      className="hidden"
                    />
                  </label>
                  {imageUrl && (
                    <button
                      type="button"
                      onClick={() => setImageUrl('')}
                      className="ml-2 text-[11px] font-bold text-red-600 hover:underline"
                    >
                      Quitar
                    </button>
                  )}
                </div>
              </div>
              <div className="relative">
                <Link2 className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="O pega aquí la URL de la imagen..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-2.5 text-[11px]"
                />
              </div>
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
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100">
                        {cat.imageUrl ? (
                          <img
                            src={cat.imageUrl}
                            alt={cat.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <FolderTree className="h-5 w-5 text-slate-400" />
                        )}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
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
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startEditCategory(cat)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Editar / Foto
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(cat)}
                        className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        {cat.active ? 'Desactivar' : 'Activar'}
                      </button>
                      <button
                        type="button"
                        title="Eliminar categoría"
                        onClick={() => void handleDelete(cat)}
                        className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {editingCat?.id === cat.id && (
                    <form
                      onSubmit={handleSaveEdit}
                      className="mt-4 space-y-3 border-t border-slate-100 pt-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-slate-800">
                          Editando categoría y foto circular
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingCat(null)}
                          className="text-slate-400 hover:text-slate-700"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600">
                            Nombre *
                          </label>
                          <input
                            required
                            maxLength={100}
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600">
                            Descripción
                          </label>
                          <input
                            maxLength={500}
                            type="text"
                            value={editDescription}
                            onChange={(e) => setEditDescription(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200/80 bg-slate-50 p-3">
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-slate-200 shadow-xs">
                          {editImageUrl ? (
                            <img
                              src={editImageUrl}
                              alt="Vista previa"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <ImagePlus className="h-5 w-5 text-slate-400" />
                          )}
                        </div>
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-bold text-slate-700 shadow-2xs hover:bg-slate-50">
                          <ImagePlus className="h-3.5 w-3.5 text-emerald-600" />
                          Subir foto desde PC
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => void handleFilePick(e, setEditImageUrl)}
                            className="hidden"
                          />
                        </label>
                        <input
                          type="text"
                          value={editImageUrl}
                          onChange={(e) => setEditImageUrl(e.target.value)}
                          placeholder="O pega la URL de la imagen..."
                          className="min-w-[200px] flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px]"
                        />
                        {editImageUrl && (
                          <button
                            type="button"
                            onClick={() => setEditImageUrl('')}
                            className="text-[11px] font-bold text-red-600 hover:underline"
                          >
                            Quitar foto
                          </button>
                        )}
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingCat(null)}
                          className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={savingEdit}
                          className="rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          {savingEdit ? 'Guardando...' : 'Guardar cambios'}
                        </button>
                      </div>
                    </form>
                  )}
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
                        <button
                          type="button"
                          title="Eliminar característica"
                          onClick={() => void handleDeleteTag(tag)}
                          className="inline-flex items-center rounded-lg bg-red-50 p-1 text-red-600 hover:bg-red-100"
                        >
                          <Trash2 className="h-3 w-3" />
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