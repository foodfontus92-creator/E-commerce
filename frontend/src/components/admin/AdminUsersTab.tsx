import { useState } from 'react';
import { ShieldAlert, Truck, UserPlus, Users } from 'lucide-react';
import { api, extractErrorMessage } from '../../lib/api';
import { isValidChileanWhatsapp } from '../../lib/format';
import type { StoreDriver, StoreUserSummary } from '../../types/api';

interface AdminUsersTabProps {
  users: StoreUserSummary[];
  drivers: StoreDriver[];
  currentUserId: string;
  onReload: () => Promise<void>;
  onError: (msg: string) => void;
  onNotify: (msg: string) => void;
}

const ROLE_BADGE: Record<string, { label: string; classes: string }> = {
  ROLE_ADMIN: { label: 'Admin Tienda', classes: 'bg-emerald-100 text-emerald-800' },
  ROLE_OPERATOR: { label: 'Operador Reparto', classes: 'bg-sky-100 text-sky-800' },
  ROLE_CUSTOMER: { label: 'Cliente', classes: 'bg-slate-100 text-slate-700' },
};

export function AdminUsersTab({
  users,
  drivers,
  currentUserId,
  onReload,
  onError,
  onNotify,
}: AdminUsersTabProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneWhatsapp, setPhoneWhatsapp] = useState('+569');
  const [role, setRole] = useState<'ROLE_OPERATOR' | 'ROLE_ADMIN'>('ROLE_OPERATOR');
  const [saving, setSaving] = useState(false);

  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('+569');
  const [driverVehicle, setDriverVehicle] = useState('');
  const [savingDriver, setSavingDriver] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidChileanWhatsapp(phoneWhatsapp)) {
      onError('El WhatsApp debe tener formato chileno +569XXXXXXXX.');
      return;
    }

    setSaving(true);
    try {
      await api.post('/admin/users', {
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
        phoneWhatsapp: phoneWhatsapp.trim(),
        role,
      });
      setFullName('');
      setEmail('');
      setPassword('');
      setPhoneWhatsapp('+569');
      onNotify(`Cuenta creada correctamente con rol ${ROLE_BADGE[role]?.label ?? role}.`);
      await onReload();
    } catch (err) {
      onError(extractErrorMessage(err, 'No se pudo crear la cuenta.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleUserStatus = async (target: StoreUserSummary) => {
    try {
      await api.patch(`/admin/users/${target.id}/status`, { enabled: !target.enabled });
      onNotify(
        `Cuenta ${target.email} ${target.enabled ? 'desactivada' : 'reactivada'}.`
      );
      await onReload();
    } catch (err) {
      onError(extractErrorMessage(err, 'No se pudo actualizar el estado de la cuenta.'));
    }
  };

  const handleCreateDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidChileanWhatsapp(driverPhone)) {
      onError('El WhatsApp del repartidor debe tener formato chileno +569XXXXXXXX.');
      return;
    }
    setSavingDriver(true);
    try {
      await api.post('/admin/drivers', {
        name: driverName.trim(),
        phone: driverPhone.trim(),
        vehicleInfo: driverVehicle.trim() || undefined,
      });
      setDriverName('');
      setDriverPhone('+569');
      setDriverVehicle('');
      onNotify(`Repartidor "${driverName.trim()}" registrado en la tienda.`);
      await onReload();
    } catch (err) {
      onError(extractErrorMessage(err, 'No se pudo registrar el repartidor.'));
    } finally {
      setSavingDriver(false);
    }
  };

  const handleToggleDriver = async (driver: StoreDriver) => {
    try {
      await api.patch(`/admin/drivers/${driver.id}/toggle`);
      onNotify(
        `Repartidor ${driver.name} ${driver.active ? 'desactivado' : 'activado'}.`
      );
      await onReload();
    } catch (err) {
      onError(extractErrorMessage(err, 'No se pudo actualizar el estado del repartidor.'));
    }
  };

  return (
    <div className="mt-6 space-y-10">
      <div className="grid gap-8 lg:grid-cols-12">
      <section className="lg:col-span-4">
        <form
          onSubmit={handleCreate}
          className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <UserPlus className="h-4 w-4 text-emerald-600" />
            Crear Cuenta de Equipo
          </h2>
          <p className="text-[11px] text-slate-500">
            Los operadores solo acceden a Pedidos, Reparto y Hojas de Ruta. No pueden editar precios ni cancelar órdenes.
          </p>

          <div>
            <label className="block text-xs font-bold text-slate-600">Rol *</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as 'ROLE_OPERATOR' | 'ROLE_ADMIN')}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
            >
              <option value="ROLE_OPERATOR">Operador / Vendedor (Despacho)</option>
              <option value="ROLE_ADMIN">Administrador de Tienda</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600">Nombre completo *</label>
            <input
              required
              type="text"
              maxLength={150}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600">Correo electrónico *</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600">
              WhatsApp (+569XXXXXXXX) *
            </label>
            <input
              required
              type="tel"
              value={phoneWhatsapp}
              onChange={(e) => setPhoneWhatsapp(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600">Contraseña segura *</label>
            <input
              required
              minLength={10}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
            />
            <p className="mt-1 text-[10px] text-slate-500">
              Mín. 10 caracteres, mayúscula, minúscula, número y símbolo.
            </p>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {saving ? 'Creando cuenta...' : 'Crear usuario'}
          </button>
        </form>
      </section>

      <section className="space-y-3 lg:col-span-8">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
          <Users className="h-4 w-4 text-slate-600" />
          Cuentas de la Tienda ({users.length})
        </h2>

        <div className="space-y-2.5">
          {users.map((u) => {
            const badge = ROLE_BADGE[u.role] ?? {
              label: u.role,
              classes: 'bg-slate-100 text-slate-700',
            };
            const isSelf = u.id === currentUserId;
            return (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-slate-900">{u.fullName}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${badge.classes}`}>
                      {badge.label}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        u.enabled
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {u.enabled ? 'Habilitada' : 'Deshabilitada'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {u.email} · {u.phoneWhatsapp}
                  </p>
                </div>

                <div>
                  {isSelf ? (
                    <span className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-slate-500">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Tu sesión actual
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleToggleUserStatus(u)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        u.enabled
                          ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                      }`}
                    >
                      {u.enabled ? 'Deshabilitar acceso' : 'Reactivar acceso'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
      </div>

      {/* Sección: Repartidores de la Tienda */}
      <div className="grid gap-8 border-t border-slate-200 pt-8 lg:grid-cols-12">
        <section className="lg:col-span-4">
          <form
            onSubmit={handleCreateDriver}
            className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
              <Truck className="h-4 w-4 text-emerald-600" />
              Registrar Repartidor
            </h2>
            <p className="text-[11px] text-slate-500">
              Los repartidores activos aparecerán en el selector rápido de cada pedido para asignarlos con un clic.
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-600">Nombre *</label>
              <input
                required
                type="text"
                maxLength={100}
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder="Ej: Carlos Soto"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600">
                WhatsApp (+569XXXXXXXX) *
              </label>
              <input
                required
                type="tel"
                maxLength={30}
                value={driverPhone}
                onChange={(e) => setDriverPhone(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600">
                Vehículo / Patente (opcional)
              </label>
              <input
                type="text"
                maxLength={150}
                value={driverVehicle}
                onChange={(e) => setDriverVehicle(e.target.value)}
                placeholder="Ej: Furgón Blanco · ABCD12"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={savingDriver}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {savingDriver ? 'Guardando...' : 'Registrar repartidor'}
            </button>
          </form>
        </section>

        <section className="space-y-3 lg:col-span-8">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <Truck className="h-4 w-4 text-slate-600" />
            Repartidores de la Tienda ({drivers.length})
          </h2>

          {drivers.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-xs text-slate-500">
              Aún no hay repartidores registrados. Registra tu primer conductor a la izquierda.
            </div>
          ) : (
            <div className="space-y-2.5">
              {drivers.map((drv) => (
                <div
                  key={drv.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-slate-900">{drv.name}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          drv.active
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {drv.active ? 'Activo' : 'Inactivo'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {drv.phone}
                      {drv.vehicleInfo ? ` · ${drv.vehicleInfo}` : ''}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleToggleDriver(drv)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      drv.active
                        ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    {drv.active ? 'Desactivar' : 'Activar'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
