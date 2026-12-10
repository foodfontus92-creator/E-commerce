import { useMemo, useState } from 'react';
import { Check, Percent, Save, Search, X } from 'lucide-react';
import { api, extractErrorMessage } from '../../lib/api';
import { formatClp, formatWeight } from '../../lib/format';
import type { Product } from '../../types/api';

interface AdminBulkStockModalProps {
  open: boolean;
  onClose: () => void;
  products: Product[];
  onSaved: () => Promise<void>;
  notify: (msg: string) => void;
}

interface RowDraft {
  priceClp: string;
  discountPercent: string;
  stock: string;
}

export function AdminBulkStockModal({
  open,
  onClose,
  products,
  onSaved,
  notify,
}: AdminBulkStockModalProps) {
  const [query, setQuery] = useState('');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [percentAdjust, setPercentAdjust] = useState('5');
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const flatRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.flatMap((product) =>
      product.variants
        .filter((variant) => {
          if (onlyLowStock && variant.stock > 5) return false;
          if (!q) return true;
          return (
            product.name.toLowerCase().includes(q) ||
            product.brand.toLowerCase().includes(q) ||
            variant.sku.toLowerCase().includes(q)
          );
        })
        .map((variant) => ({ product, variant }))
    );
  }, [products, query, onlyLowStock]);

  if (!open) return null;

  const getDraft = (variantId: string, fallback: RowDraft): RowDraft =>
    drafts[variantId] ?? fallback;

  const updateRow = (
    variantId: string,
    fallback: RowDraft,
    patch: Partial<RowDraft>
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [variantId]: { ...(prev[variantId] ?? fallback), ...patch },
    }));
  };

  const dirtyIds = Object.keys(drafts).filter((variantId) => {
    const row = flatRows.find((r) => r.variant.id === variantId);
    if (!row) return false;
    const d = drafts[variantId];
    return (
      Number(d.priceClp) !== row.variant.priceClp ||
      Number(d.discountPercent) !== row.variant.subscriptionDiscountPercent ||
      Number(d.stock) !== row.variant.stock
    );
  });

  const handleApplyPercentToVisible = () => {
    const pct = Number(percentAdjust);
    if (!Number.isFinite(pct) || pct === 0) return;
    const factor = 1 + pct / 100;
    setDrafts((prev) => {
      const next = { ...prev };
      for (const { variant } of flatRows) {
        const current = next[variant.id] ?? {
          priceClp: String(variant.priceClp),
          discountPercent: String(variant.subscriptionDiscountPercent),
          stock: String(variant.stock),
        };
        const adjusted = Math.max(100, Math.round((Number(current.priceClp) * factor) / 10) * 10);
        next[variant.id] = { ...current, priceClp: String(adjusted) };
      }
      return next;
    });
  };

  const handleSaveAll = async () => {
    if (dirtyIds.length === 0) return;
    setSaving(true);
    setError(null);
    try {
      await Promise.all(
        dirtyIds.map((variantId) => {
          const row = flatRows.find((r) => r.variant.id === variantId)!;
          const d = drafts[variantId];
          return api.put(`/admin/variants/${variantId}`, {
            weightKg: row.variant.weightKg,
            sku: row.variant.sku,
            priceClp: Math.max(0, Number(d.priceClp)),
            subscriptionDiscountPercent: Math.min(90, Math.max(0, Number(d.discountPercent))),
            stock: Math.max(0, Number(d.stock)),
          });
        })
      );
      setDrafts({});
      await onSaved();
      notify(`Se actualizaron ${dirtyIds.length} formatos en bloque.`);
    } catch (err) {
      setError(extractErrorMessage(err, 'No se pudieron guardar todos los cambios.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:p-6">
      <div className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Edición Rápida de Precios y Stock ({flatRows.length} formatos)
            </h2>
            <p className="text-xs text-slate-500">
              Modifica precios, stock o % de suscripción en tabla y guarda todos los cambios juntos.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Barra de búsqueda y ajuste porcentual */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-6 py-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar producto, marca o SKU..."
                className="w-64 rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs focus:border-slate-400 focus:outline-none"
              />
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                checked={onlyLowStock}
                onChange={(e) => setOnlyLowStock(e.target.checked)}
                className="rounded border-slate-300"
              />
              Solo stock bajo (≤ 5)
            </label>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-600">Ajustar precios visibles:</span>
            <input
              type="number"
              step="1"
              value={percentAdjust}
              onChange={(e) => setPercentAdjust(e.target.value)}
              className="w-16 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-center text-xs font-bold"
            />
            <button
              type="button"
              onClick={handleApplyPercentToVisible}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
            >
              <Percent className="h-3.5 w-3.5" />
              Aplicar %
            </button>
          </div>
        </div>

        {error && (
          <div className="mx-6 mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700">
            {error}
          </div>
        )}

        {/* Tabla editable */}
        <div className="flex-1 overflow-auto px-6 py-3">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 pr-3">Producto / Marca</th>
                <th className="py-2.5 px-2">Formato / SKU</th>
                <th className="py-2.5 px-2">Precio Normal (CLP)</th>
                <th className="py-2.5 px-2">Dcto. Susc. (%)</th>
                <th className="py-2.5 px-2">Precio Susc.</th>
                <th className="py-2.5 pl-2">Stock (un.)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {flatRows.map(({ product, variant }) => {
                const fallback: RowDraft = {
                  priceClp: String(variant.priceClp),
                  discountPercent: String(variant.subscriptionDiscountPercent),
                  stock: String(variant.stock),
                };
                const row = getDraft(variant.id, fallback);
                const isDirty = dirtyIds.includes(variant.id);
                const previewSub = Math.round(
                  Number(row.priceClp || 0) * (1 - Number(row.discountPercent || 0) / 100)
                );

                return (
                  <tr
                    key={variant.id}
                    className={isDirty ? 'bg-amber-50/70' : 'hover:bg-slate-50'}
                  >
                    <td className="py-2.5 pr-3">
                      <p className="font-bold text-slate-900">{product.name}</p>
                      <p className="text-[11px] text-slate-500">{product.brand}</p>
                    </td>
                    <td className="py-2.5 px-2">
                      <span className="inline-block rounded-lg bg-slate-100 px-2 py-0.5 font-bold text-slate-800">
                        {formatWeight(variant.weightKg)}
                      </span>
                      <span className="mt-0.5 block font-mono text-[10px] text-slate-400">
                        {variant.sku}
                      </span>
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        min={0}
                        step={10}
                        value={row.priceClp}
                        onChange={(e) =>
                          updateRow(variant.id, fallback, { priceClp: e.target.value })
                        }
                        className="w-28 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 font-bold tabular-nums text-slate-900 focus:border-emerald-500 focus:outline-none"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        min={0}
                        max={90}
                        value={row.discountPercent}
                        onChange={(e) =>
                          updateRow(variant.id, fallback, { discountPercent: e.target.value })
                        }
                        className="w-20 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 font-bold tabular-nums text-slate-900 focus:border-emerald-500 focus:outline-none"
                      />
                    </td>
                    <td className="py-2.5 px-2 font-bold tabular-nums text-emerald-700">
                      {formatClp(previewSub)}
                    </td>
                    <td className="py-2.5 pl-2">
                      <input
                        type="number"
                        min={0}
                        value={row.stock}
                        onChange={(e) =>
                          updateRow(variant.id, fallback, { stock: e.target.value })
                        }
                        className={`w-20 rounded-xl border px-2.5 py-1.5 font-extrabold tabular-nums focus:outline-none ${Number(row.stock) <= 5 ? "border-amber-300 bg-amber-50 text-amber-900" : "border-slate-200 bg-white text-slate-900"}`}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Footer guardar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <span className="text-xs font-semibold text-slate-600">
            {dirtyIds.length > 0
              ? ` formato(s) con cambios sin guardar`
              : 'Sin cambios pendientes'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              Cerrar
            </button>
            <button
              type="button"
              disabled={saving || dirtyIds.length === 0}
              onClick={() => void handleSaveAll()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? <Save className="h-4 w-4 animate-pulse" /> : <Check className="h-4 w-4" />}
              {saving ? 'Guardando...' : `Guardar cambios (${dirtyIds.length})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}