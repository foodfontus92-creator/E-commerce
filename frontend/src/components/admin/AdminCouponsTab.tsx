import { useState } from 'react';
import { Plus, Tag, Trash2 } from 'lucide-react';
import { api, extractErrorMessage } from '../../lib/api';
import { formatClp } from '../../lib/format';
import type { CouponDiscountType, CouponItem } from '../../types/api';

interface AdminCouponsTabProps {
  coupons: CouponItem[];
  onReload: () => Promise<void>;
  onError: (msg: string) => void;
  onNotify: (msg: string) => void;
}

export function AdminCouponsTab({
  coupons,
  onReload,
  onError,
  onNotify,
}: AdminCouponsTabProps) {
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [discountType, setDiscountType] = useState<CouponDiscountType>('PERCENTAGE');
  const [discountValue, setDiscountValue] = useState('10');
  const [minOrderClp, setMinOrderClp] = useState('0');
  const [maxUses, setMaxUses] = useState('');
  const [validUntilDate, setValidUntilDate] = useState('');
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/admin/coupons', {
        code: code.trim().toUpperCase(),
        description: description.trim() || undefined,
        discountType,
        discountValue: Number(discountValue),
        minOrderClp: Number(minOrderClp || 0),
        maxUses: maxUses.trim() ? Number(maxUses) : null,
        validUntil: validUntilDate ? `${validUntilDate}T23:59:59-04:00` : null,
        active: true,
      });
      setCode('');
      setDescription('');
      setMaxUses('');
      setValidUntilDate('');
      onNotify('Cupón promocional creado correctamente.');
      await onReload();
    } catch (err) {
      onError(extractErrorMessage(err, 'No se pudo crear el cupón.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (coupon: CouponItem) => {
    try {
      await api.put(`/admin/coupons/${coupon.id}`, {
        code: coupon.code,
        description: coupon.description || undefined,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        minOrderClp: coupon.minOrderClp,
        maxUses: coupon.maxUses,
        validUntil: coupon.validUntil,
        active: !coupon.active,
      });
      onNotify(`Cupón ${coupon.code} ${coupon.active ? 'desactivado' : 'activado'}.`);
      await onReload();
    } catch (err) {
      onError(extractErrorMessage(err, 'No se pudo actualizar el cupón.'));
    }
  };

  const handleDeactivate = async (coupon: CouponItem) => {
    try {
      await api.delete(`/admin/coupons/${coupon.id}`);
      onNotify(`Cupón ${coupon.code} desactivado.`);
      await onReload();
    } catch (err) {
      onError(extractErrorMessage(err, 'No se pudo desactivar el cupón.'));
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
            Crear Cupón de Descuento
          </h2>

          <div>
            <label className="block text-xs font-bold text-slate-600">Código *</label>
            <input
              required
              maxLength={40}
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="EJ: BIENVENIDA10"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600">Descripción</label>
            <input
              maxLength={200}
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ej: 10% en primera compra"
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-bold text-slate-600">Tipo *</label>
              <select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as CouponDiscountType)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold"
              >
                <option value="PERCENTAGE">Porcentaje (%)</option>
                <option value="FIXED_CLP">Monto fijo ($ CLP)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600">
                Valor {discountType === 'PERCENTAGE' ? '(%)' : '($ CLP)'} *
              </label>
              <input
                required
                type="number"
                min={1}
                max={discountType === 'PERCENTAGE' ? 90 : undefined}
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-bold text-slate-600">Compra mín. ($ CLP)</label>
              <input
                type="number"
                min={0}
                value={minOrderClp}
                onChange={(e) => setMinOrderClp(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600">Máx. usos (opc.)</label>
              <input
                type="number"
                min={1}
                value={maxUses}
                onChange={(e) => setMaxUses(e.target.value)}
                placeholder="Ilimitado"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600">Válido hasta (opc.)</label>
            <input
              type="date"
              value={validUntilDate}
              onChange={(e) => setValidUntilDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {saving ? 'Guardando...' : 'Crear cupón'}
          </button>
        </form>
      </section>

      <section className="space-y-3 lg:col-span-8">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
          <Tag className="h-4 w-4 text-emerald-600" />
          Códigos Promocionales ({coupons.length})
        </h2>

        {coupons.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
            No has creado cupones promocionales todavía. Los cupones se validan directamente en servidor durante el checkout.
          </div>
        ) : (
          <div className="space-y-2.5">
            {coupons.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-slate-900 px-2.5 py-0.5 font-mono text-xs font-extrabold text-white">
                      {c.code}
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                      {c.discountType === 'PERCENTAGE'
                        ? `${c.discountValue}% DCTO`
                        : `${formatClp(c.discountValue)} DCTO`}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        c.active ? 'bg-sky-100 text-sky-700' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {c.active ? 'Activo' : 'Inactivo'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">
                    {c.description || 'Cupón de descuento tienda'} · Mínimo:{' '}
                    <strong>{formatClp(c.minOrderClp)}</strong> · Usos:{' '}
                    <strong>
                      {c.currentUses}
                      {c.maxUses ? ` / ${c.maxUses}` : ' (ilimitado)'}
                    </strong>
                    {c.validUntil && ` · Vence: ${c.validUntil.slice(0, 10)}`}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggle(c)}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    {c.active ? 'Pausar' : 'Activar'}
                  </button>
                  {c.active && (
                    <button
                      type="button"
                      onClick={() => void handleDeactivate(c)}
                      className="rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100"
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
