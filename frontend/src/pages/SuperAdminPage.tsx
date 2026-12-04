import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  ExternalLink,
  Globe,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  Store,
  X,
} from 'lucide-react';
import { api, extractErrorMessage } from '../lib/api';
import { isValidChileanWhatsapp } from '../lib/format';
import { getStoreInitials } from '../lib/tenant';
import { useAuthStore } from '../store/useAuthStore';
import type {
  CreateTenantPayload,
  TenantPlan,
  TenantSummary,
  UpdateTenantPayload,
  WebpayEnv,
} from '../types/api';

const SLUG_REGEX = /^[a-z0-9-]{2,60}$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{10,100}$/;

function slugifyName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

interface CreateFormState {
  name: string;
  slug: string;
  slugTouched: boolean;
  plan: TenantPlan;
  primaryColor: string;
  whatsappNumber: string;
  customDomain: string;
  logoUrl: string;
  webpayEnv: WebpayEnv;
  webpayCommerceCode: string;
  webpayApiKey: string;
  adminFullName: string;
  adminEmail: string;
  adminPassword: string;
  adminPhoneWhatsapp: string;
}

const INITIAL_CREATE_FORM: CreateFormState = {
  name: '',
  slug: '',
  slugTouched: false,
  plan: 'PRO',
  primaryColor: '#10b981',
  whatsappNumber: '+569',
  customDomain: '',
  logoUrl: '',
  webpayEnv: 'TEST',
  webpayCommerceCode: '',
  webpayApiKey: '',
  adminFullName: '',
  adminEmail: '',
  adminPassword: '',
  adminPhoneWhatsapp: '+569',
};

interface EditFormState {
  name: string;
  plan: TenantPlan;
  primaryColor: string;
  whatsappNumber: string;
  customDomain: string;
  logoUrl: string;
  webpayEnv: WebpayEnv;
  webpayCommerceCode: string;
  webpayApiKey: string;
}

function normalizePlan(plan: string): TenantPlan {
  if (plan === 'BASIC' || plan === 'PRO' || plan === 'ENTERPRISE') {
    return plan;
  }
  return 'PRO';
}

function normalizeWebpayEnv(env: string | null): WebpayEnv {
  return env === 'LIVE' ? 'LIVE' : 'TEST';
}

export function SuperAdminPage() {
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);

  const [tenants, setTenants] = useState<TenantSummary[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  // Modal Crear Nueva Tienda
  const [createOpen, setCreateOpen] = useState<boolean>(false);
  const [createForm, setCreateForm] = useState<CreateFormState>(INITIAL_CREATE_FORM);
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState<boolean>(false);

  // Modal Editar Tienda
  const [editingTenant, setEditingTenant] = useState<TenantSummary | null>(null);
  const [editForm, setEditForm] = useState<EditFormState | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState<boolean>(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const loadTenants = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.get<TenantSummary[]>('/superadmin/tenants');
      setTenants(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'No se pudo cargar la lista de tiendas SaaS.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialized && user?.role === 'ROLE_SUPER_ADMIN') {
      void loadTenants();
    }
  }, [initialized, user, loadTenants]);

  const stats = useMemo(() => {
    const activeCount = tenants.filter((t) => t.active).length;
    const enterpriseOrProCount = tenants.filter(
      (t) => t.plan === 'PRO' || t.plan === 'ENTERPRISE'
    ).length;
    return {
      total: tenants.length,
      active: activeCount,
      suspended: tenants.length - activeCount,
      paidPlans: enterpriseOrProCount,
    };
  }, [tenants]);

  if (!initialized) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16 text-center text-sm font-medium text-ink/65">
        Verificando sesión de SuperAdmin...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login?redirect=/superadmin" replace />;
  }

  if (user.role !== 'ROLE_SUPER_ADMIN') {
    return <Navigate to="/" replace />;
  }

  const handleToggleStatus = async (tenant: TenantSummary) => {
    setTogglingId(tenant.id);
    setError(null);
    try {
      const { data } = await api.patch<TenantSummary>(
        `/superadmin/tenants/${tenant.id}/status`,
        { active: !tenant.active }
      );
      setTenants((prev) => prev.map((t) => (t.id === tenant.id ? data : t)));
      showToast(
        `Tienda "${data.name}" ${data.active ? 'activada' : 'suspendida'} correctamente.`
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'No se pudo actualizar el estado de la tienda.'));
    } finally {
      setTogglingId(null);
    }
  };

  const handleOpenCreate = () => {
    setCreateForm(INITIAL_CREATE_FORM);
    setCreateError(null);
    setCreateOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    const normalizedSlug = createForm.slug.trim().toLowerCase();
    const trimmedName = createForm.name.trim();
    const trimmedColor = createForm.primaryColor.trim();
    const trimmedAdminName = createForm.adminFullName.trim();
    const trimmedAdminEmail = createForm.adminEmail.trim();
    const trimmedAdminWhatsapp = createForm.adminPhoneWhatsapp.trim();

    if (!trimmedName) {
      setCreateError('El nombre de la tienda es obligatorio.');
      return;
    }
    if (!SLUG_REGEX.test(normalizedSlug)) {
      setCreateError(
        'El slug debe usar solo minúsculas, números y guiones (2 a 60 caracteres).'
      );
      return;
    }
    if (trimmedColor && !HEX_COLOR_REGEX.test(trimmedColor)) {
      setCreateError('El color primario debe ser un código hexadecimal válido (#RRGGBB).');
      return;
    }
    if (!trimmedAdminName || !trimmedAdminEmail) {
      setCreateError('Completa el nombre y correo del administrador inicial.');
      return;
    }
    if (!STRONG_PASSWORD_REGEX.test(createForm.adminPassword)) {
      setCreateError(
        'La contraseña del administrador debe tener mínimo 10 caracteres, mayúscula, minúscula, número y símbolo.'
      );
      return;
    }
    if (!isValidChileanWhatsapp(trimmedAdminWhatsapp)) {
      setCreateError('El WhatsApp del administrador debe tener formato +569XXXXXXXX.');
      return;
    }

    const payload: CreateTenantPayload = {
      slug: normalizedSlug,
      name: trimmedName,
      plan: createForm.plan,
      webpayEnv: createForm.webpayEnv,
      adminFullName: trimmedAdminName,
      adminEmail: trimmedAdminEmail,
      adminPassword: createForm.adminPassword,
      adminPhoneWhatsapp: trimmedAdminWhatsapp,
    };

    if (trimmedColor) payload.primaryColor = trimmedColor;
    if (createForm.customDomain.trim()) {
      payload.customDomain = createForm.customDomain.trim();
    }
    const storeWhatsapp = createForm.whatsappNumber.trim();
    if (storeWhatsapp && storeWhatsapp !== '+569') {
      payload.whatsappNumber = storeWhatsapp;
    }
    if (createForm.logoUrl.trim()) {
      payload.logoUrl = createForm.logoUrl.trim();
    }
    if (createForm.webpayCommerceCode.trim()) {
      payload.webpayCommerceCode = createForm.webpayCommerceCode.trim();
    }
    if (createForm.webpayApiKey.trim()) {
      payload.webpayApiKey = createForm.webpayApiKey.trim();
    }

    setCreating(true);
    try {
      const { data } = await api.post<TenantSummary>('/superadmin/tenants', payload);
      setTenants((prev) => [data, ...prev]);
      setCreateOpen(false);
      showToast(`Tienda "${data.name}" (${data.slug}) creada con éxito.`);
    } catch (err) {
      setCreateError(extractErrorMessage(err, 'No se pudo crear la nueva tienda.'));
    } finally {
      setCreating(false);
    }
  };

  const handleOpenEdit = (tenant: TenantSummary) => {
    setEditingTenant(tenant);
    setEditError(null);
    setEditForm({
      name: tenant.name,
      plan: normalizePlan(tenant.plan),
      primaryColor: HEX_COLOR_REGEX.test(tenant.primaryColor ?? '')
        ? (tenant.primaryColor as string)
        : '#10b981',
      whatsappNumber: tenant.whatsappNumber ?? '',
      customDomain: tenant.customDomain ?? '',
      logoUrl: tenant.logoUrl ?? '',
      webpayEnv: normalizeWebpayEnv(tenant.webpayEnv),
      webpayCommerceCode: '',
      webpayApiKey: '',
    });
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTenant || !editForm) return;
    setEditError(null);

    const trimmedName = editForm.name.trim();
    const trimmedColor = editForm.primaryColor.trim();

    if (!trimmedName) {
      setEditError('El nombre de la tienda no puede estar vacío.');
      return;
    }
    if (trimmedColor && !HEX_COLOR_REGEX.test(trimmedColor)) {
      setEditError('El color primario debe ser hexadecimal (#RRGGBB).');
      return;
    }

    const payload: UpdateTenantPayload = {
      name: trimmedName,
      plan: editForm.plan,
      webpayEnv: editForm.webpayEnv,
    };

    if (trimmedColor) payload.primaryColor = trimmedColor;
    if (editForm.customDomain.trim()) {
      payload.customDomain = editForm.customDomain.trim();
    }
    if (editForm.whatsappNumber.trim()) {
      payload.whatsappNumber = editForm.whatsappNumber.trim();
    }
    if (editForm.logoUrl.trim()) {
      payload.logoUrl = editForm.logoUrl.trim();
    }
    if (editForm.webpayCommerceCode.trim()) {
      payload.webpayCommerceCode = editForm.webpayCommerceCode.trim();
    }
    if (editForm.webpayApiKey.trim()) {
      payload.webpayApiKey = editForm.webpayApiKey.trim();
    }

    setSavingEdit(true);
    try {
      const { data } = await api.patch<TenantSummary>(
        `/superadmin/tenants/${editingTenant.id}`,
        payload
      );
      setTenants((prev) => prev.map((t) => (t.id === editingTenant.id ? data : t)));
      setEditingTenant(null);
      setEditForm(null);
      showToast(`Cambios guardados en "${data.name}".`);
    } catch (err) {
      setEditError(extractErrorMessage(err, 'No se pudo actualizar la tienda.'));
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-100 px-3 py-1 text-[11px] font-bold text-sage-700">
            <Building2 className="h-3.5 w-3.5" />
            Consola SaaS Multi-Tenant · Fodtech
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            Gestión de Tiendas (Tenants)
          </h1>
          <p className="mt-1 text-xs text-ink/65 sm:text-sm">
            Crea, configura branding white-label, credenciales Webpay y suspende inquilinos en tiempo real.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadTenants()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-2xl border border-sage-200 bg-white px-4 py-2.5 text-xs font-bold text-ink transition hover:border-sage-500 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-2 rounded-2xl bg-sage-500 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-sage-600"
          >
            <Plus className="h-4 w-4" />
            Crear Nueva Tienda
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-sage-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-ink/60">Total Tiendas</p>
          <p className="mt-1 text-2xl font-extrabold text-ink">{stats.total}</p>
        </div>
        <div className="rounded-2xl border border-sage-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-ink/60">Tiendas Activas</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">{stats.active}</p>
        </div>
        <div className="rounded-2xl border border-sage-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-ink/60">Suspendidas</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-700">{stats.suspended}</p>
        </div>
        <div className="rounded-2xl border border-sage-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-ink/60">Planes PRO / ENTERPRISE</p>
          <p className="mt-1 text-2xl font-extrabold text-sage-600">{stats.paidPlans}</p>
        </div>
      </div>

      {toast && (
        <div className="mt-5 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="mt-5 flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Tabla de Tiendas */}
      <div className="mt-6 overflow-hidden rounded-3xl border border-sage-200 bg-white shadow-xs">
        {loading && tenants.length === 0 ? (
          <div className="p-12 text-center text-sm font-medium text-ink/60">
            Cargando tiendas registradas...
          </div>
        ) : tenants.length === 0 ? (
          <div className="p-12 text-center">
            <Store className="mx-auto h-10 w-10 text-ink/30" />
            <p className="mt-3 text-sm font-bold text-ink">No hay tiendas registradas aún.</p>
            <button
              type="button"
              onClick={handleOpenCreate}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-sage-500 px-4 py-2 text-xs font-bold text-white"
            >
              <Plus className="h-4 w-4" />
              Crear primera tienda
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-sage-100 text-left text-xs">
              <thead className="bg-sand/60 text-[11px] font-bold uppercase tracking-wider text-ink/70">
                <tr>
                  <th className="px-4 py-3.5">Tienda</th>
                  <th className="px-4 py-3.5">Slug</th>
                  <th className="px-4 py-3.5">URL Pública</th>
                  <th className="px-4 py-3.5">Plan</th>
                  <th className="px-4 py-3.5">Webpay</th>
                  <th className="px-4 py-3.5">Estado</th>
                  <th className="px-4 py-3.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sage-100">
                {tenants.map((tenant) => {
                  const publicUrl = `https://${tenant.slug}.tienda.fodtech.cl`;
                  const swatchColor = tenant.primaryColor || '#4A6B5D';
                  const isToggling = togglingId === tenant.id;

                  return (
                    <tr key={tenant.id} className="transition hover:bg-oat/60">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          {tenant.logoUrl ? (
                            <img
                              src={tenant.logoUrl}
                              alt={tenant.name}
                              className="h-9 w-9 rounded-xl border border-sage-200 bg-white object-cover"
                            />
                          ) : (
                            <span
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold text-white shadow-xs"
                              style={{ backgroundColor: swatchColor }}
                            >
                              {getStoreInitials(tenant.name)}
                            </span>
                          )}
                          <div>
                            <p className="font-extrabold text-ink">{tenant.name}</p>
                            {tenant.customDomain && (
                              <p className="inline-flex items-center gap-1 text-[11px] text-ink/60">
                                <Globe className="h-3 w-3" />
                                {tenant.customDomain}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <code className="rounded-lg bg-sand px-2 py-1 text-[11px] font-bold text-ink">
                          {tenant.slug}
                        </code>
                      </td>

                      <td className="px-4 py-3.5">
                        <a
                          href={publicUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-sage-700 hover:underline"
                        >
                          <span>{tenant.slug}.tienda.fodtech.cl</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                            tenant.plan === 'ENTERPRISE'
                              ? 'bg-purple-100 text-purple-800'
                              : tenant.plan === 'PRO'
                              ? 'bg-sage-100 text-sage-700'
                              : 'bg-sand text-ink/75'
                          }`}
                        >
                          {tenant.plan}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <span className="font-medium text-ink/80">
                          {tenant.hasCustomWebpayCredentials ? 'Comercio propio' : 'Global'} ·{' '}
                          {tenant.webpayEnv || 'TEST'}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={tenant.active}
                            disabled={isToggling}
                            onClick={() => void handleToggleStatus(tenant)}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
                              tenant.active ? 'bg-emerald-500' : 'bg-stone-300'
                            }`}
                            title={tenant.active ? 'Suspender tienda' : 'Activar tienda'}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                tenant.active ? 'translate-x-6' : 'translate-x-1'
                              }`}
                            />
                          </button>
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              tenant.active
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {tenant.active ? 'Activa' : 'Suspendida'}
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(tenant)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-sage-200 bg-white px-3 py-1.5 text-xs font-bold text-ink transition hover:border-sage-500 hover:bg-sage-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Editar
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Crear Nueva Tienda */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-sage-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-sage-100 pb-4">
              <div>
                <h2 className="text-lg font-extrabold text-ink">Crear Nueva Tienda SaaS</h2>
                <p className="text-xs text-ink/60">
                  Provisiona el tenant white-label y su cuenta de administrador inicial.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-xl p-2 text-ink/60 hover:bg-sand"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {createError && (
              <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs font-bold text-red-700">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="mt-5 space-y-5">
              {/* Sección Tienda & Branding */}
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-sage-700">
                  1. Identidad & Branding
                </h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-ink/75">
                      Nombre de la Tienda *
                    </label>
                    <input
                      required
                      maxLength={120}
                      type="text"
                      value={createForm.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCreateForm((prev) => ({
                          ...prev,
                          name: val,
                          slug: prev.slugTouched ? prev.slug : slugifyName(val),
                        }));
                      }}
                      placeholder="Ej: Mundo Mascota SpA"
                      className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 text-sm focus:border-sage-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-ink/75">
                      Slug Subdominio *
                    </label>
                    <input
                      required
                      maxLength={60}
                      type="text"
                      value={createForm.slug}
                      onChange={(e) => {
                        const sanitized = e.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9-]/g, '');
                        setCreateForm((prev) => ({
                          ...prev,
                          slug: sanitized,
                          slugTouched: true,
                        }));
                      }}
                      placeholder="mundo-mascota"
                      className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 font-mono text-sm focus:border-sage-500 focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-ink/55">
                      URL: https://{createForm.slug || 'slug'}.tienda.fodtech.cl
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-ink/75">Plan SaaS</label>
                    <select
                      value={createForm.plan}
                      onChange={(e) =>
                        setCreateForm((prev) => ({
                          ...prev,
                          plan: e.target.value as TenantPlan,
                        }))
                      }
                      className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 text-sm font-semibold focus:border-sage-500 focus:outline-none"
                    >
                      <option value="BASIC">BASIC</option>
                      <option value="PRO">PRO</option>
                      <option value="ENTERPRISE">ENTERPRISE</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-ink/75">
                      Color Primario (#RRGGBB)
                    </label>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="color"
                        value={
                          HEX_COLOR_REGEX.test(createForm.primaryColor)
                            ? createForm.primaryColor
                            : '#10b981'
                        }
                        onChange={(e) =>
                          setCreateForm((prev) => ({
                            ...prev,
                            primaryColor: e.target.value,
                          }))
                        }
                        className="h-10 w-12 cursor-pointer rounded-xl border border-sage-200 bg-white p-1"
                      />
                      <input
                        type="text"
                        value={createForm.primaryColor}
                        onChange={(e) =>
                          setCreateForm((prev) => ({
                            ...prev,
                            primaryColor: e.target.value,
                          }))
                        }
                        placeholder="#10b981"
                        className="w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 font-mono text-sm focus:border-sage-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-ink/75">
                      WhatsApp de la Tienda (Opcional)
                    </label>
                    <input
                      type="tel"
                      maxLength={30}
                      value={createForm.whatsappNumber}
                      onChange={(e) =>
                        setCreateForm((prev) => ({
                          ...prev,
                          whatsappNumber: e.target.value,
                        }))
                      }
                      placeholder="+56912345678"
                      className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 text-sm focus:border-sage-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-ink/75">
                      Dominio Personalizado (Opcional)
                    </label>
                    <input
                      type="text"
                      maxLength={180}
                      value={createForm.customDomain}
                      onChange={(e) =>
                        setCreateForm((prev) => ({
                          ...prev,
                          customDomain: e.target.value,
                        }))
                      }
                      placeholder="tienda.cliente.cl"
                      className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 text-sm focus:border-sage-500 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-ink/75">
                      URL del Logo (Opcional)
                    </label>
                    <input
                      type="url"
                      value={createForm.logoUrl}
                      onChange={(e) =>
                        setCreateForm((prev) => ({
                          ...prev,
                          logoUrl: e.target.value,
                        }))
                      }
                      placeholder="https://cdn.tudominio.cl/logo.png"
                      className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 text-sm focus:border-sage-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Sección Webpay Opcional */}
              <div className="border-t border-sage-100 pt-4">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-sage-700">
                  2. Transbank Webpay Plus (Opcional)
                </h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-bold text-ink/75">Ambiente</label>
                    <select
                      value={createForm.webpayEnv}
                      onChange={(e) =>
                        setCreateForm((prev) => ({
                          ...prev,
                          webpayEnv: e.target.value as WebpayEnv,
                        }))
                      }
                      className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 text-sm font-semibold focus:border-sage-500 focus:outline-none"
                    >
                      <option value="TEST">TEST (Integración)</option>
                      <option value="LIVE">LIVE (Producción)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-ink/75">
                      Código de Comercio
                    </label>
                    <input
                      type="text"
                      maxLength={50}
                      value={createForm.webpayCommerceCode}
                      onChange={(e) =>
                        setCreateForm((prev) => ({
                          ...prev,
                          webpayCommerceCode: e.target.value,
                        }))
                      }
                      placeholder="Opcional"
                      className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 text-sm focus:border-sage-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-ink/75">API Key</label>
                    <input
                      type="password"
                      maxLength={120}
                      value={createForm.webpayApiKey}
                      onChange={(e) =>
                        setCreateForm((prev) => ({
                          ...prev,
                          webpayApiKey: e.target.value,
                        }))
                      }
                      placeholder="Opcional"
                      className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 text-sm focus:border-sage-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Sección Admin Inicial */}
              <div className="border-t border-sage-100 pt-4">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-sage-700">
                  3. Administrador Inicial de la Tienda *
                </h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-ink/75">
                      Nombre completo *
                    </label>
                    <input
                      required
                      maxLength={150}
                      type="text"
                      value={createForm.adminFullName}
                      onChange={(e) =>
                        setCreateForm((prev) => ({
                          ...prev,
                          adminFullName: e.target.value,
                        }))
                      }
                      placeholder="Camila Rojas"
                      className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 text-sm focus:border-sage-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-ink/75">
                      Correo electrónico *
                    </label>
                    <input
                      required
                      type="email"
                      value={createForm.adminEmail}
                      onChange={(e) =>
                        setCreateForm((prev) => ({
                          ...prev,
                          adminEmail: e.target.value,
                        }))
                      }
                      placeholder="admin@nuevatienda.cl"
                      className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 text-sm focus:border-sage-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-ink/75">
                      Contraseña inicial *
                    </label>
                    <input
                      required
                      minLength={10}
                      type="password"
                      value={createForm.adminPassword}
                      onChange={(e) =>
                        setCreateForm((prev) => ({
                          ...prev,
                          adminPassword: e.target.value,
                        }))
                      }
                      placeholder="Mín. 10 chars, Mayús/Min/Núm/Símb"
                      className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 text-sm focus:border-sage-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-ink/75">
                      WhatsApp Admin (+569XXXXXXXX) *
                    </label>
                    <input
                      required
                      type="tel"
                      value={createForm.adminPhoneWhatsapp}
                      onChange={(e) =>
                        setCreateForm((prev) => ({
                          ...prev,
                          adminPhoneWhatsapp: e.target.value,
                        }))
                      }
                      placeholder="+56987654321"
                      className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 text-sm focus:border-sage-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-sage-100 pt-4">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-2xl border border-sage-200 px-4 py-2.5 text-xs font-bold text-ink hover:bg-sand"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-2xl bg-sage-500 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-sage-600 disabled:opacity-60"
                >
                  {creating ? 'Creando tienda...' : 'Crear Tienda'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Editar Tienda */}
      {editingTenant && editForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-sage-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-sage-100 pb-4">
              <div>
                <h2 className="text-lg font-extrabold text-ink">
                  Editar Tienda · {editingTenant.name}
                </h2>
                <p className="text-xs text-ink/60">
                  Slug fijo: <code>{editingTenant.slug}</code>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingTenant(null);
                  setEditForm(null);
                }}
                className="rounded-xl p-2 text-ink/60 hover:bg-sand"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {editError && (
              <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs font-bold text-red-700">
                {editError}
              </div>
            )}

            <form onSubmit={handleEditSubmit} className="mt-5 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-ink/75">Nombre *</label>
                  <input
                    required
                    maxLength={120}
                    type="text"
                    value={editForm.name}
                    onChange={(e) =>
                      setEditForm((prev) => (prev ? { ...prev, name: e.target.value } : prev))
                    }
                    className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 text-sm focus:border-sage-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-ink/75">Plan SaaS</label>
                  <select
                    value={editForm.plan}
                    onChange={(e) =>
                      setEditForm((prev) =>
                        prev ? { ...prev, plan: e.target.value as TenantPlan } : prev
                      )
                    }
                    className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 text-sm font-semibold focus:border-sage-500 focus:outline-none"
                  >
                    <option value="BASIC">BASIC</option>
                    <option value="PRO">PRO</option>
                    <option value="ENTERPRISE">ENTERPRISE</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-ink/75">
                    Color Primario (#RRGGBB)
                  </label>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="color"
                      value={
                        HEX_COLOR_REGEX.test(editForm.primaryColor)
                          ? editForm.primaryColor
                          : '#10b981'
                      }
                      onChange={(e) =>
                        setEditForm((prev) =>
                          prev ? { ...prev, primaryColor: e.target.value } : prev
                        )
                      }
                      className="h-10 w-12 cursor-pointer rounded-xl border border-sage-200 bg-white p-1"
                    />
                    <input
                      type="text"
                      value={editForm.primaryColor}
                      onChange={(e) =>
                        setEditForm((prev) =>
                          prev ? { ...prev, primaryColor: e.target.value } : prev
                        )
                      }
                      className="w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 font-mono text-sm focus:border-sage-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-ink/75">WhatsApp Tienda</label>
                  <input
                    type="tel"
                    maxLength={30}
                    value={editForm.whatsappNumber}
                    onChange={(e) =>
                      setEditForm((prev) =>
                        prev ? { ...prev, whatsappNumber: e.target.value } : prev
                      )
                    }
                    placeholder="+56912345678"
                    className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 text-sm focus:border-sage-500 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-ink/75">
                    Dominio Personalizado
                  </label>
                  <input
                    type="text"
                    maxLength={180}
                    value={editForm.customDomain}
                    onChange={(e) =>
                      setEditForm((prev) =>
                        prev ? { ...prev, customDomain: e.target.value } : prev
                      )
                    }
                    placeholder="tienda.cliente.cl"
                    className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 text-sm focus:border-sage-500 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-ink/75">URL del Logo</label>
                  <input
                    type="url"
                    value={editForm.logoUrl}
                    onChange={(e) =>
                      setEditForm((prev) =>
                        prev ? { ...prev, logoUrl: e.target.value } : prev
                      )
                    }
                    placeholder="https://cdn.tudominio.cl/logo.png"
                    className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 text-sm focus:border-sage-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="border-t border-sage-100 pt-4">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-sage-700">
                  Credenciales Transbank Webpay
                </h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-bold text-ink/75">Ambiente</label>
                    <select
                      value={editForm.webpayEnv}
                      onChange={(e) =>
                        setEditForm((prev) =>
                          prev ? { ...prev, webpayEnv: e.target.value as WebpayEnv } : prev
                        )
                      }
                      className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 text-sm font-semibold focus:border-sage-500 focus:outline-none"
                    >
                      <option value="TEST">TEST</option>
                      <option value="LIVE">LIVE</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-ink/75">
                      Nuevo Código Comercio
                    </label>
                    <input
                      type="text"
                      maxLength={50}
                      value={editForm.webpayCommerceCode}
                      onChange={(e) =>
                        setEditForm((prev) =>
                          prev ? { ...prev, webpayCommerceCode: e.target.value } : prev
                        )
                      }
                      placeholder="Vacío = mantener"
                      className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 text-sm focus:border-sage-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-ink/75">
                      Nueva API Key
                    </label>
                    <input
                      type="password"
                      maxLength={120}
                      value={editForm.webpayApiKey}
                      onChange={(e) =>
                        setEditForm((prev) =>
                          prev ? { ...prev, webpayApiKey: e.target.value } : prev
                        )
                      }
                      placeholder="Vacío = mantener"
                      className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 text-sm focus:border-sage-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-sage-100 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setEditingTenant(null);
                    setEditForm(null);
                  }}
                  className="rounded-2xl border border-sage-200 px-4 py-2.5 text-xs font-bold text-ink hover:bg-sand"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="rounded-2xl bg-sage-500 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-sage-600 disabled:opacity-60"
                >
                  {savingEdit ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
