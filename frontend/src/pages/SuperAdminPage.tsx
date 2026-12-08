import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Banknote,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  DollarSign,
  ExternalLink,
  Eye,
  Globe,
  KeyRound,
  Layers,
  MoreVertical,
  Palette,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
  Store,
  TrendingUp,
  X,
} from 'lucide-react';
import { SuperAdminLayout } from '../components/SuperAdminLayout';
import { api, extractErrorMessage } from '../lib/api';
import { formatClp, isValidChileanWhatsapp } from '../lib/format';
import { getStoreInitials } from '../lib/tenant';
import { useAuthStore } from '../store/useAuthStore';
import type {
  AdminPasswordResetResponse,
  AuditLogItem,
  CreateTenantPayload,
  PlatformMetrics,
  RecordTenantPaymentPayload,
  ResetAdminPasswordPayload,
  TenantPayment,
  TenantPlan,
  TenantSummary,
  UpdateTenantPayload,
  WebpayEnv,
} from '../types/api';

const SLUG_REGEX = /^[a-z0-9-]{2,60}$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{10,100}$/;

type StatusFilter = 'ALL' | 'ACTIVE' | 'SUSPENDED';
type PlanFilter = 'ALL' | TenantPlan;
type EditTab = 'brand' | 'webpay' | 'support';

function slugifyName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function decodeHtmlEntities(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .replace(/&#43;/g, '+')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&#34;/g, '"');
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

function buildQuickStorefrontUrl(slug: string): string {
  return `https://${encodeURIComponent(slug)}.fodtech.cl`;
}

function formatShortDate(isoDate: string | null | undefined): string {
  if (!isoDate) return 'Sin fecha';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return new Intl.DateTimeFormat('es-CL', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(y, m - 1, d));
}

function getBillingBadge(tenant: TenantSummary): {
  label: string;
  classes: string;
} {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let diffDays = 30;
  if (tenant.nextBillingDate) {
    const [y, m, d] = tenant.nextBillingDate.split('-').map(Number);
    if (y && m && d) {
      const due = new Date(y, m - 1, d);
      diffDays = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    }
  }

  if (tenant.billingStatus === 'OVERDUE' || diffDays < 0) {
    return {
      label: 'Vencido',
      classes: 'border-red-500/30 bg-red-500/15 text-red-400',
    };
  }
  if (diffDays <= 7) {
    return {
      label: 'Por vencer',
      classes: 'border-amber-500/30 bg-amber-500/15 text-amber-300',
    };
  }
  return {
    label: 'Al día',
    classes: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400',
  };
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
  tagline: string;
  announcementBar: string;
  heroTitle: string;
  heroSubtitle: string;
  heroImageUrl: string;
  monthlyFeeClp: string;
  graceDays: string;
  allowClientAdmin: boolean;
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
  tagline: '',
  announcementBar: '',
  heroTitle: '',
  heroSubtitle: '',
  heroImageUrl: '',
  monthlyFeeClp: '29990',
  graceDays: '3',
  allowClientAdmin: true,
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
  tagline: string;
  announcementBar: string;
  heroTitle: string;
  heroSubtitle: string;
  heroImageUrl: string;
  monthlyFeeClp: string;
  graceDays: string;
  allowClientAdmin: boolean;
  webpayEnv: WebpayEnv;
  webpayCommerceCode: string;
  webpayApiKey: string;
}

interface LivePreviewCardProps {
  name: string;
  slug: string;
  primaryColor: string;
  logoUrl: string;
  tagline: string;
  announcementBar: string;
  heroTitle: string;
  heroSubtitle: string;
  heroImageUrl: string;
  plan: TenantPlan;
  whatsappNumber: string;
  webpayEnv: WebpayEnv;
}

function LivePreviewCard({
  name,
  slug,
  primaryColor,
  logoUrl,
  tagline,
  announcementBar,
  heroTitle,
  heroSubtitle,
  heroImageUrl,
  plan,
  whatsappNumber,
  webpayEnv,
}: LivePreviewCardProps) {
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    setLogoFailed(false);
  }, [logoUrl]);

  const safeColor = HEX_COLOR_REGEX.test(primaryColor) ? primaryColor : '#10b981';
  const displayName = name.trim() || 'Tu Comercio White-Label';
  const displaySlug = slug.trim() || 'mi-tienda';
  const displayHeroTitle = heroTitle.trim() || `Bienvenido a ${displayName}`;
  const displayHeroSubtitle =
    heroSubtitle.trim() ||
    `Catálogo optimizado con checkout Webpay (${webpayEnv}) y pedidos directos.`;
  const cleanLogo = logoUrl.trim();
  const showLogo = Boolean(cleanLogo) && !logoFailed;

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
          <Eye className="h-3.5 w-3.5 text-emerald-400" />
          Vista Previa en Vivo
        </span>
        <span className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-slate-300">
          {plan}
        </span>
      </div>

      {/* Simulated storefront window */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#FAF8F4] text-slate-900 shadow-xl">
        {announcementBar.trim() && (
          <div
            className="px-3 py-1 text-center text-[10px] font-semibold text-white"
            style={{ backgroundColor: safeColor }}
          >
            {announcementBar.trim()}
          </div>
        )}

        {/* Mini Navbar */}
        <div className="flex items-center justify-between border-b border-stone-200 bg-white/95 px-3.5 py-2.5">
          <div className="flex items-center gap-2.5">
            {showLogo ? (
              <img
                src={cleanLogo}
                alt={displayName}
                onError={() => setLogoFailed(true)}
                className="h-9 w-9 rounded-xl border border-stone-200 bg-white object-cover"
              />
            ) : (
              <div
                className="flex h-9 w-9 items-center justify-center rounded-xl text-xs font-extrabold text-white shadow-xs"
                style={{ backgroundColor: safeColor }}
              >
                {getStoreInitials(displayName)}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-extrabold text-slate-900">{displayName}</p>
              <p className="truncate font-mono text-[10px] text-slate-500">
                {tagline.trim() || `${displaySlug}.fodtech.cl`}
              </p>
            </div>
          </div>

          <span
            className="rounded-full px-2.5 py-1 text-[10px] font-bold text-white"
            style={{ backgroundColor: safeColor }}
          >
            Carrito (2)
          </span>
        </div>

        {/* Mini Hero */}
        <div
          className="px-4 py-5 text-white"
          style={{
            background: `linear-gradient(135deg, ${safeColor}, #0F172A)`,
          }}
        >
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              {tagline.trim() && (
                <span className="inline-block rounded-full bg-white/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                  {tagline.trim()}
                </span>
              )}
              <h4 className="mt-1.5 text-sm font-extrabold leading-snug">{displayHeroTitle}</h4>
              <p className="mt-1 line-clamp-2 text-[11px] text-white/80">
                {displayHeroSubtitle}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-white px-2.5 py-1 text-[10px] font-bold text-slate-900">
                  Ver catálogo
                </span>
                {decodeHtmlEntities(whatsappNumber).trim() &&
                  decodeHtmlEntities(whatsappNumber).trim() !== '+569' && (
                  <span className="rounded-lg bg-white/15 px-2.5 py-1 text-[10px] font-semibold text-white">
                    WA {decodeHtmlEntities(whatsappNumber).trim()}
                  </span>
                )}
              </div>
            </div>
            {heroImageUrl.trim() && (
              <img
                src={heroImageUrl.trim()}
                alt="Hero preview"
                className="h-20 w-20 shrink-0 rounded-xl border border-white/25 object-cover"
              />
            )}
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
        <span>Subdominio limpio:</span>
        <span className="font-mono text-slate-200">{displaySlug}.fodtech.cl</span>
      </div>
    </div>
  );
}

export function SuperAdminPage() {
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);

  const [tenants, setTenants] = useState<TenantSummary[]>([]);
  const [metrics, setMetrics] = useState<PlatformMetrics | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Filters & Table actions
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [planFilter, setPlanFilter] = useState<PlanFilter>('ALL');
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [togglingSelfServiceId, setTogglingSelfServiceId] = useState<number | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<'tenants' | 'audit'>('tenants');
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [loadingLogs, setLoadingLogs] = useState<boolean>(false);
  const [auditActionFilter, setAuditActionFilter] = useState<string>('');

  // Create Drawer
  const [createOpen, setCreateOpen] = useState<boolean>(false);
  const [createForm, setCreateForm] = useState<CreateFormState>(INITIAL_CREATE_FORM);
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState<boolean>(false);

  // Edit Drawer (3 Tabs)
  const [editingTenant, setEditingTenant] = useState<TenantSummary | null>(null);
  const [editForm, setEditForm] = useState<EditFormState | null>(null);
  const [editTab, setEditTab] = useState<EditTab>('brand');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState<boolean>(false);

  // Admin Password Reset inside Edit Drawer (Tab 3)
  const [resetPassword, setResetPassword] = useState<string>('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState<string>('');
  const [resettingPassword, setResettingPassword] = useState<boolean>(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<AdminPasswordResetResponse | null>(null);

  // Modal "Registrar Pago" + Historial real
  const [paymentTenant, setPaymentTenant] = useState<TenantSummary | null>(null);
  const [paymentHistory, setPaymentHistory] = useState<TenantPayment[]>([]);
  const [loadingPayments, setLoadingPayments] = useState<boolean>(false);
  const [payAmountClp, setPayAmountClp] = useState<string>('29990');
  const [payMethod, setPayMethod] = useState<string>('TRANSFERENCIA');
  const [payReference, setPayReference] = useState<string>('');
  const [payMonths, setPayMonths] = useState<number>(1);
  const [payNotes, setPayNotes] = useState<string>('');
  const [recordingPayment, setRecordingPayment] = useState<boolean>(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'FodTech SaaS Control Plane';
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const loadAuditLogs = useCallback(async (actionFilter?: string) => {
    setLoadingLogs(true);
    try {
      const { data } = await api.get<AuditLogItem[]>('/superadmin/audit-logs', {
        params: actionFilter ? { action: actionFilter } : undefined,
      });
      setAuditLogs(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'No se pudieron cargar los logs de seguridad.'));
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [metricsRes, tenantsRes, logsRes] = await Promise.all([
        api.get<PlatformMetrics>('/superadmin/metrics'),
        api.get<TenantSummary[]>('/superadmin/tenants'),
        api.get<AuditLogItem[]>('/superadmin/audit-logs'),
      ]);
      setMetrics(metricsRes.data);
      setTenants(tenantsRes.data);
      setAuditLogs(logsRes.data);
    } catch (err) {
      setError(extractErrorMessage(err, 'No se pudieron cargar las métricas y comercios SaaS.'));
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshMetricsOnly = useCallback(async () => {
    try {
      const { data } = await api.get<PlatformMetrics>('/superadmin/metrics');
      setMetrics(data);
    } catch {
      // Non-blocking refresh
    }
  }, []);

  useEffect(() => {
    if (initialized && user?.role === 'ROLE_SUPER_ADMIN') {
      void loadDashboard();
    }
  }, [initialized, user, loadDashboard]);

  const filteredTenants = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return tenants.filter((tenant) => {
      const matchesSearch =
        !query ||
        tenant.name.toLowerCase().includes(query) ||
        tenant.slug.toLowerCase().includes(query) ||
        (tenant.customDomain ?? '').toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'ACTIVE' && tenant.active) ||
        (statusFilter === 'SUSPENDED' && !tenant.active);

      const matchesPlan =
        planFilter === 'ALL' || normalizePlan(tenant.plan) === planFilter;

      return matchesSearch && matchesStatus && matchesPlan;
    });
  }, [tenants, searchQuery, statusFilter, planFilter]);

  if (!initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm font-medium text-slate-400">
        Verificando credenciales de SuperAdmin...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login?redirect=/superadmin" replace />;
  }

  if (user.role !== 'ROLE_SUPER_ADMIN') {
    return <Navigate to="/" replace />;
  }

  const handleCopyStoreUrl = async (slug: string) => {
    const url = buildQuickStorefrontUrl(slug);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(slug);
      showToast(`URL copiada: ${url}`);
      window.setTimeout(() => {
        setCopiedSlug((prev) => (prev === slug ? null : prev));
      }, 2500);
    } catch {
      setError('No se pudo copiar al portapapeles.');
    }
  };

  const handleToggleStatus = async (tenant: TenantSummary) => {
    setTogglingId(tenant.id);
    setError(null);
    try {
      const { data } = await api.patch<TenantSummary>(
        `/superadmin/tenants/${tenant.id}/status`,
        { active: !tenant.active }
      );
      setTenants((prev) => prev.map((t) => (t.id === tenant.id ? data : t)));
      void refreshMetricsOnly();
      showToast(
        `Comercio "${data.name}" ${data.active ? 'activado' : 'suspendido'} correctamente.`
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'No se pudo cambiar el estado del comercio.'));
    } finally {
      setTogglingId(null);
    }
  };

  const handleToggleClientAdmin = async (tenant: TenantSummary) => {
    setTogglingSelfServiceId(tenant.id);
    setError(null);
    try {
      const { data } = await api.patch<TenantSummary>(
        `/superadmin/tenants/${tenant.id}`,
        { allowClientAdmin: !tenant.allowClientAdmin }
      );
      setTenants((prev) => prev.map((t) => (t.id === tenant.id ? data : t)));
      showToast(
        data.allowClientAdmin
          ? `Autogestión /admin habilitada para "${data.name}".`
          : `"${data.name}" configurado como Web Administrada (/admin bloqueado).`
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'No se pudo actualizar el modo de autogestión.'));
    } finally {
      setTogglingSelfServiceId(null);
    }
  };

  const handleOpenCreate = () => {
    setEditingTenant(null);
    setEditForm(null);
    setPaymentTenant(null);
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
      setCreateError('El nombre del comercio es obligatorio.');
      return;
    }
    if (!SLUG_REGEX.test(normalizedSlug)) {
      setCreateError(
        'El slug debe usar solo minúsculas, números y guiones (2 a 60 caracteres).'
      );
      return;
    }
    if (trimmedColor && !HEX_COLOR_REGEX.test(trimmedColor)) {
      setCreateError('El color primario debe ser hexadecimal (#RRGGBB).');
      return;
    }
    if (!trimmedAdminName || !trimmedAdminEmail) {
      setCreateError('Completa el nombre y correo del administrador inicial.');
      return;
    }
    if (!STRONG_PASSWORD_REGEX.test(createForm.adminPassword)) {
      setCreateError(
        'La contraseña inicial debe tener mínimo 10 caracteres, mayúscula, minúscula, número y símbolo.'
      );
      return;
    }
    if (!isValidChileanWhatsapp(trimmedAdminWhatsapp)) {
      setCreateError('El WhatsApp del administrador debe tener formato +569XXXXXXXX.');
      return;
    }

    const feeNum = Number(createForm.monthlyFeeClp);
    const graceNum = Number(createForm.graceDays);

    const payload: CreateTenantPayload = {
      slug: normalizedSlug,
      name: trimmedName,
      plan: createForm.plan,
      allowClientAdmin: createForm.allowClientAdmin,
      webpayEnv: createForm.webpayEnv,
      adminFullName: trimmedAdminName,
      adminEmail: trimmedAdminEmail,
      adminPassword: createForm.adminPassword,
      adminPhoneWhatsapp: trimmedAdminWhatsapp,
    };

    if (trimmedColor) payload.primaryColor = trimmedColor;
    if (createForm.customDomain.trim()) payload.customDomain = createForm.customDomain.trim();
    const storeWhatsapp = createForm.whatsappNumber.trim();
    if (storeWhatsapp && storeWhatsapp !== '+569') payload.whatsappNumber = storeWhatsapp;
    if (createForm.logoUrl.trim()) payload.logoUrl = createForm.logoUrl.trim();
    if (createForm.tagline.trim()) payload.tagline = createForm.tagline.trim();
    if (createForm.announcementBar.trim()) payload.announcementBar = createForm.announcementBar.trim();
    if (createForm.heroTitle.trim()) payload.heroTitle = createForm.heroTitle.trim();
    if (createForm.heroSubtitle.trim()) payload.heroSubtitle = createForm.heroSubtitle.trim();
    if (createForm.heroImageUrl.trim()) payload.heroImageUrl = createForm.heroImageUrl.trim();
    if (!Number.isNaN(feeNum) && feeNum >= 0) payload.monthlyFeeClp = feeNum;
    if (!Number.isNaN(graceNum) && graceNum >= 0 && graceNum <= 60) payload.graceDays = graceNum;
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
      void refreshMetricsOnly();
      showToast(`Comercio "${data.name}" provisionado con éxito.`);
    } catch (err) {
      setCreateError(extractErrorMessage(err, 'No se pudo provisionar el nuevo comercio.'));
    } finally {
      setCreating(false);
    }
  };

  const handleOpenEdit = (tenant: TenantSummary, initialTab: EditTab = 'brand') => {
    setCreateOpen(false);
    setPaymentTenant(null);
    setOpenMenuId(null);
    setEditingTenant(tenant);
    setEditTab(initialTab);
    setEditError(null);
    setResetPassword('');
    setResetConfirmPassword('');
    setResetError(null);
    setResetSuccess(null);
    setEditForm({
      name: tenant.name,
      plan: normalizePlan(tenant.plan),
      primaryColor: HEX_COLOR_REGEX.test(tenant.primaryColor ?? '')
        ? (tenant.primaryColor as string)
        : '#10b981',
      whatsappNumber: decodeHtmlEntities(tenant.whatsappNumber),
      customDomain: tenant.customDomain ?? '',
      logoUrl: tenant.logoUrl ?? '',
      tagline: tenant.tagline ?? '',
      announcementBar: tenant.announcementBar ?? '',
      heroTitle: tenant.heroTitle ?? '',
      heroSubtitle: tenant.heroSubtitle ?? '',
      heroImageUrl: tenant.heroImageUrl ?? '',
      monthlyFeeClp: String(tenant.monthlyFeeClp ?? 29990),
      graceDays: String(tenant.graceDays ?? 3),
      allowClientAdmin: tenant.allowClientAdmin ?? true,
      webpayEnv: normalizeWebpayEnv(tenant.webpayEnv),
      webpayCommerceCode: '',
      webpayApiKey: '',
    });
  };

  const handleCloseEdit = () => {
    setEditingTenant(null);
    setEditForm(null);
    setEditError(null);
    setResetError(null);
    setResetSuccess(null);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTenant || !editForm) return;
    setEditError(null);

    const trimmedName = editForm.name.trim();
    const trimmedColor = editForm.primaryColor.trim();

    if (!trimmedName) {
      setEditError('El nombre del comercio no puede estar vacío.');
      return;
    }
    if (trimmedColor && !HEX_COLOR_REGEX.test(trimmedColor)) {
      setEditError('El color primario debe ser hexadecimal (#RRGGBB).');
      return;
    }

    const feeNum = Number(editForm.monthlyFeeClp);
    const graceNum = Number(editForm.graceDays);

    const payload: UpdateTenantPayload = {
      name: trimmedName,
      plan: editForm.plan,
      allowClientAdmin: editForm.allowClientAdmin,
      webpayEnv: editForm.webpayEnv,
      customDomain: editForm.customDomain.trim(),
      whatsappNumber: editForm.whatsappNumber.trim(),
      logoUrl: editForm.logoUrl.trim(),
      tagline: editForm.tagline.trim(),
      announcementBar: editForm.announcementBar.trim(),
      heroTitle: editForm.heroTitle.trim(),
      heroSubtitle: editForm.heroSubtitle.trim(),
      heroImageUrl: editForm.heroImageUrl.trim(),
    };

    if (trimmedColor) payload.primaryColor = trimmedColor;
    if (!Number.isNaN(feeNum) && feeNum >= 0) payload.monthlyFeeClp = feeNum;
    if (!Number.isNaN(graceNum) && graceNum >= 0 && graceNum <= 60) payload.graceDays = graceNum;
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
      setEditingTenant(data);
      void refreshMetricsOnly();
      showToast(`Configuración de "${data.name}" guardada.`);
    } catch (err) {
      setEditError(extractErrorMessage(err, 'No se pudo actualizar el comercio.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleResetAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTenant) return;
    setResetError(null);
    setResetSuccess(null);

    if (!STRONG_PASSWORD_REGEX.test(resetPassword)) {
      setResetError(
        'La contraseña debe tener mínimo 10 caracteres (mayúscula, minúscula, número y símbolo).'
      );
      return;
    }
    if (resetPassword !== resetConfirmPassword) {
      setResetError('Las contraseñas ingresadas no coinciden.');
      return;
    }

    setResettingPassword(true);
    try {
      const payload: ResetAdminPasswordPayload = { newPassword: resetPassword };
      const { data } = await api.patch<AdminPasswordResetResponse>(
        `/superadmin/tenants/${editingTenant.id}/admin-password`,
        payload
      );
      setResetSuccess(data);
      setResetPassword('');
      setResetConfirmPassword('');
      showToast(`Clave restablecida para ${data.adminEmail}.`);
    } catch (err) {
      setResetError(extractErrorMessage(err, 'No se pudo restablecer la contraseña del admin.'));
    } finally {
      setResettingPassword(false);
    }
  };

  // Modal Registrar Pago + Historial
  const handleOpenPayments = async (tenant: TenantSummary) => {
    setCreateOpen(false);
    setEditingTenant(null);
    setOpenMenuId(null);
    setPaymentTenant(tenant);
    setPaymentError(null);
    setPayMonths(1);
    setPayAmountClp(String(Math.round(Number(tenant.monthlyFeeClp ?? 29990))));
    setPayMethod('TRANSFERENCIA');
    setPayReference('');
    setPayNotes('');
    setLoadingPayments(true);
    try {
      const { data } = await api.get<TenantPayment[]>(
        `/superadmin/tenants/${tenant.id}/payments`
      );
      setPaymentHistory(data);
    } catch (err) {
      setPaymentError(extractErrorMessage(err, 'No se pudo cargar el historial de pagos.'));
      setPaymentHistory([]);
    } finally {
      setLoadingPayments(false);
    }
  };

  const handleMonthsChange = (months: number) => {
    setPayMonths(months);
    if (paymentTenant) {
      const unitFee = Number(paymentTenant.monthlyFeeClp ?? 29990);
      setPayAmountClp(String(Math.round(unitFee * months)));
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentTenant) return;
    setPaymentError(null);

    const amount = Number(payAmountClp);
    if (Number.isNaN(amount) || amount <= 0) {
      setPaymentError('El monto del pago debe ser mayor a $0.');
      return;
    }

    const payload: RecordTenantPaymentPayload = {
      amountClp: amount,
      paymentMethod: payMethod,
      monthsPaid: payMonths,
    };
    if (payReference.trim()) payload.referenceCode = payReference.trim();
    if (payNotes.trim()) payload.notes = payNotes.trim();

    setRecordingPayment(true);
    try {
      const { data: createdPayment } = await api.post<TenantPayment>(
        `/superadmin/tenants/${paymentTenant.id}/payments`,
        payload
      );
      setPaymentHistory((prev) => [createdPayment, ...prev]);
      setPayReference('');
      setPayNotes('');
      await loadDashboard();
      setPaymentTenant((prev) =>
        prev
          ? {
              ...prev,
              active: true,
              billingStatus: 'PAID',
              nextBillingDate: createdPayment.periodEnd,
            }
          : null
      );
      showToast(
        `Pago de ${formatClp(amount)} registrado. Licencia vigente hasta ${formatShortDate(
          createdPayment.periodEnd
        )}.`
      );
    } catch (err) {
      setPaymentError(extractErrorMessage(err, 'No se pudo registrar el pago.'));
    } finally {
      setRecordingPayment(false);
    }
  };

  const planDistribution = {
    BASIC: metrics?.tenantsByPlan?.BASIC ?? 0,
    PRO: metrics?.tenantsByPlan?.PRO ?? 0,
    ENTERPRISE: metrics?.tenantsByPlan?.ENTERPRISE ?? 0,
  };

  return (
    <SuperAdminLayout>
      {/* Top Hero / Actions */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-400">
            Mis Pagos, Licencias y Control SaaS · PostgreSQL Live
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            Panel Multi-Tenant FodTech
          </h1>
          <p className="mt-1 text-xs text-slate-400 sm:text-sm">
            Controla tu MRR recurrente, registra pagos de suscripciones, gestiona vencimientos y administra portadas white-label.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadDashboard()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-slate-700 hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 text-slate-400 ${loading ? 'animate-spin' : ''}`} />
            Sincronizar
          </button>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" />
            Nuevo Comercio
          </button>
        </div>
      </div>

      {/* 4 KPI Cards: MRR, Alertas de Cobranza, GMV Global, Planes */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-emerald-500/25 bg-slate-900/90 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">
              MRR (Ingresos Recurrentes)
            </span>
            <TrendingUp className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-3 text-3xl font-extrabold tracking-tight text-emerald-400">
            {metrics ? formatClp(Number(metrics.monthlyRecurringRevenueClp ?? 0)) : '—'}
          </p>
          <p className="mt-2 text-[11px] text-slate-400">
            {metrics
              ? `${metrics.activeTenants} activos de ${metrics.totalTenants} comercios`
              : 'Consultando PostgreSQL...'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">
              Cobranza y Vencimientos
            </span>
            <AlertTriangle className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/15 px-2.5 py-1 text-sm font-extrabold text-red-400">
              {metrics ? metrics.overdueTenantsCount : '—'} vencido(s)
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/15 px-2.5 py-1 text-sm font-extrabold text-amber-300">
              {metrics ? metrics.upcomingRenewalsCount : '—'} por vencer
            </span>
          </div>
          <p className="mt-2 text-[11px] text-slate-400">
            Renovaciones dentro de los próximos 7 días
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">GMV Transaccionado</span>
            <DollarSign className="h-4 w-4 text-sky-400" />
          </div>
          <p className="mt-3 text-3xl font-extrabold tracking-tight text-white">
            {metrics ? formatClp(Number(metrics.totalGrossRevenue ?? 0)) : '—'}
          </p>
          <p className="mt-2 text-[11px] text-slate-400">
            {metrics
              ? `${metrics.totalGlobalOrders.toLocaleString('es-CL')} pedidos procesados`
              : 'Órdenes confirmadas globales'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400">Distribución de Planes</span>
            <Layers className="h-4 w-4 text-violet-400" />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <span className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-200">
              BASIC <span className="ml-1 text-slate-400">{planDistribution.BASIC}</span>
            </span>
            <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-300">
              PRO <span className="ml-1 text-emerald-400">{planDistribution.PRO}</span>
            </span>
            <span className="rounded-lg border border-violet-500/30 bg-violet-500/10 px-2.5 py-1 text-xs font-bold text-violet-300">
              ENT <span className="ml-1 text-violet-400">{planDistribution.ENTERPRISE}</span>
            </span>
          </div>
          <p className="mt-2 text-[11px] text-slate-400">Suscripciones SaaS registradas</p>
        </div>
      </div>

      {/* Notifications */}
      {toast && (
        <div className="mt-5 flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="mt-5 flex items-center gap-2 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs font-semibold text-red-300">
          <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />
          <span>{error}</span>
        </div>
      )}

      {/* View Mode Switch + Search & Filters */}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setViewMode('tenants')}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition ${
            viewMode === 'tenants'
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
              : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Store className="h-4 w-4" />
          Comercios SaaS ({tenants.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setViewMode('audit');
            void loadAuditLogs(auditActionFilter || undefined);
          }}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition ${
            viewMode === 'audit'
              ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
              : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
          }`}
        >
          <ShieldAlert className="h-4 w-4" />
          Logs de Seguridad ({auditLogs.length})
        </button>
      </div>

      {viewMode === 'audit' ? (
        <div className="mt-4 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/90">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
            <div>
              <h2 className="text-sm font-extrabold text-white">
                Registro de Auditoría y Seguridad en PostgreSQL
              </h2>
              <p className="text-[11px] text-slate-400">
                Logins fallidos/bloqueados, accesos cross-tenant, pagos, cambios de clave y bloqueos de cancelación.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={auditActionFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setAuditActionFilter(val);
                  void loadAuditLogs(val || undefined);
                }}
                className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200"
              >
                <option value="">Todos los eventos</option>
                <option value="LOGIN_FAILED">LOGIN_FAILED</option>
                <option value="LOGIN_LOCKED">LOGIN_LOCKED</option>
                <option value="CROSS_TENANT_BLOCKED">CROSS_TENANT_BLOCKED</option>
                <option value="PASSWORD_CHANGED">PASSWORD_CHANGED</option>
                <option value="ORDER_CANCEL_BLOCKED">ORDER_CANCEL_BLOCKED</option>
                <option value="ORDER_STATUS_CHANGED">ORDER_STATUS_CHANGED</option>
                <option value="PAYMENT_APPROVED">PAYMENT_APPROVED</option>
                <option value="PRICE_CHANGED">PRICE_CHANGED</option>
                <option value="USER_CREATED">USER_CREATED</option>
                <option value="USER_STATUS_CHANGED">USER_STATUS_CHANGED</option>
              </select>
              <button
                type="button"
                onClick={() => void loadAuditLogs(auditActionFilter || undefined)}
                className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
              >
                Actualizar
              </button>
            </div>
          </div>

          {loadingLogs && auditLogs.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400">
              Cargando eventos de auditoría...
            </div>
          ) : auditLogs.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400">
              No hay eventos registrados para este filtro.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-800 text-left text-xs">
                <thead className="bg-slate-950/70 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Fecha</th>
                    <th className="px-4 py-3">Acción</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Tenant</th>
                    <th className="px-4 py-3">Objetivo</th>
                    <th className="px-4 py-3">IP</th>
                    <th className="px-4 py-3">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {auditLogs.map((logItem) => (
                    <tr key={logItem.id} className="hover:bg-slate-800/40">
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-slate-400">
                        {new Date(logItem.timestamp).toLocaleString('es-CL')}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
                            logItem.action.includes('BLOCKED') ||
                            logItem.action.includes('LOCKED') ||
                            logItem.action.includes('FAILED')
                              ? 'bg-red-500/15 text-red-300'
                              : 'bg-emerald-500/15 text-emerald-300'
                          }`}
                        >
                          {logItem.action}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-200">{logItem.actorEmail ?? '—'}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-400">
                        {logItem.tenantId ?? '—'}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-300">
                        {logItem.targetEntity ? `${logItem.targetEntity}: ` : ''}
                        {logItem.targetId ?? '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-slate-400">
                        {logItem.ipAddress ?? '—'}
                      </td>
                      <td className="px-4 py-2.5 text-slate-300">{logItem.details ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <>
      {/* Search & Filters */}
      <div className="mt-4 flex flex-col justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/90 p-4 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar comercio por nombre, slug o dominio personalizado..."
            className="w-full rounded-xl border border-slate-800 bg-slate-950 py-2.5 pl-10 pr-4 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex rounded-xl border border-slate-800 bg-slate-950 p-1 text-xs">
            {(
              [
                { value: 'ALL', label: 'Todos' },
                { value: 'ACTIVE', label: 'Activos' },
                { value: 'SUSPENDED', label: 'Suspendidos' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatusFilter(opt.value)}
                className={`rounded-lg px-3 py-1.5 font-semibold transition ${
                  statusFilter === opt.value
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value as PlanFilter)}
            className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 focus:border-emerald-500 focus:outline-none"
          >
            <option value="ALL">Todos los planes</option>
            <option value="BASIC">Plan BASIC</option>
            <option value="PRO">Plan PRO</option>
            <option value="ENTERPRISE">Plan ENTERPRISE</option>
          </select>
        </div>
      </div>

      {/* Tenants Table */}
      <div className="mt-4 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/90">
        {loading && tenants.length === 0 ? (
          <div className="p-14 text-center text-sm text-slate-400">
            Consultando tiendas, licencias y actividad en PostgreSQL...
          </div>
        ) : filteredTenants.length === 0 ? (
          <div className="p-14 text-center">
            <Store className="mx-auto h-10 w-10 text-slate-600" />
            <p className="mt-3 text-sm font-bold text-slate-200">
              {tenants.length === 0
                ? 'No hay comercios registrados en la plataforma.'
                : 'Ningún comercio coincide con los filtros actuales.'}
            </p>
            {tenants.length === 0 && (
              <button
                type="button"
                onClick={handleOpenCreate}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950"
              >
                <Plus className="h-4 w-4" />
                Provisionar primer comercio
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-800 text-left text-xs">
              <thead className="bg-slate-950/70 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3.5">Comercio</th>
                  <th className="px-4 py-3.5">Suscripción / Vencimiento</th>
                  <th className="px-4 py-3.5">Actividad</th>
                  <th className="px-4 py-3.5">Webpay</th>
                  <th className="px-4 py-3.5">Vitrina</th>
                  <th className="px-4 py-3.5">Autogestión /admin</th>
                  <th className="px-4 py-3.5">Estado</th>
                  <th className="px-4 py-3.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {filteredTenants.map((tenant) => {
                  const swatchColor = tenant.primaryColor || '#10b981';
                  const isToggling = togglingId === tenant.id;
                  const isTogglingSelfService = togglingSelfServiceId === tenant.id;
                  const quickUrl = buildQuickStorefrontUrl(tenant.slug);
                  const billingBadge = getBillingBadge(tenant);
                  const webpayBadge = !tenant.hasCustomWebpayCredentials
                    ? {
                        label: 'Sin configurar',
                        classes: 'border-slate-700 bg-slate-800/80 text-slate-400',
                      }
                    : tenant.webpayEnv === 'LIVE'
                    ? {
                        label: 'LIVE',
                        classes: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400',
                      }
                    : {
                        label: 'TEST',
                        classes: 'border-amber-500/30 bg-amber-500/15 text-amber-300',
                      };

                  return (
                    <tr key={tenant.id} className="transition hover:bg-slate-800/40">
                      {/* Comercio */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          {tenant.logoUrl ? (
                            <img
                              src={tenant.logoUrl}
                              alt={tenant.name}
                              className="h-10 w-10 shrink-0 rounded-xl border border-slate-700 bg-white object-cover"
                            />
                          ) : (
                            <span
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold text-white shadow-xs"
                              style={{ backgroundColor: swatchColor }}
                            >
                              {getStoreInitials(tenant.name)}
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="truncate font-bold text-white">{tenant.name}</p>
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                                {tenant.plan}
                              </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                              <code className="rounded bg-slate-950 px-1.5 py-0.5 font-mono text-slate-300">
                                {tenant.slug}
                              </code>
                              {tenant.customDomain && (
                                <span className="inline-flex items-center gap-1 text-slate-400">
                                  <Globe className="h-3 w-3" />
                                  {tenant.customDomain}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Suscripción / Vencimiento */}
                      <td className="px-4 py-3.5">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-white">
                              {formatClp(Number(tenant.monthlyFeeClp ?? 29990))}/mes
                            </span>
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${billingBadge.classes}`}
                            >
                              {billingBadge.label}
                            </span>
                          </div>
                          <p className="flex items-center gap-1 text-[11px] text-slate-400">
                            <CalendarClock className="h-3 w-3 text-slate-500" />
                            Vence {formatShortDate(tenant.nextBillingDate)}
                          </p>
                        </div>
                      </td>

                      {/* Actividad */}
                      <td className="px-4 py-3.5">
                        <div className="inline-flex items-center gap-1.5 text-slate-300">
                          <Activity className="h-3.5 w-3.5 text-slate-500" />
                          <span className="font-semibold text-white">{tenant.productCount}</span>
                          <span className="text-slate-400">prod.</span>
                          <span className="text-slate-600">·</span>
                          <span className="font-semibold text-white">{tenant.orderCount}</span>
                          <span className="text-slate-400">ped.</span>
                        </div>
                      </td>

                      {/* Webpay */}
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${webpayBadge.classes}`}
                        >
                          <CreditCard className="h-3 w-3" />
                          {webpayBadge.label}
                        </span>
                      </td>

                      {/* Vitrina */}
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleCopyStoreUrl(tenant.slug)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-semibold text-slate-300 transition hover:border-slate-600 hover:text-white"
                            title={quickUrl}
                          >
                            {copiedSlug === tenant.slug ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-400" />
                                <span className="text-emerald-400">Copiado</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3 text-slate-400" />
                                <span>Copiar URL</span>
                              </>
                            )}
                          </button>

                          <a
                            href={quickUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-semibold text-emerald-400 transition hover:border-emerald-500/40 hover:bg-emerald-500/10"
                          >
                            <span>Abrir Tienda</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </td>

                      {/* Autogestión /admin */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={tenant.allowClientAdmin}
                            disabled={isTogglingSelfService}
                            onClick={() => void handleToggleClientAdmin(tenant)}
                            className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
                              tenant.allowClientAdmin ? 'bg-sky-500' : 'bg-slate-700'
                            }`}
                            title={
                              tenant.allowClientAdmin
                                ? 'Deshabilitar /admin (pasar a Web Administrada)'
                                : 'Habilitar /admin (autogestión cliente)'
                            }
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                                tenant.allowClientAdmin ? 'translate-x-5' : 'translate-x-1'
                              }`}
                            />
                          </button>
                          <span
                            className={`text-[11px] font-semibold ${
                              tenant.allowClientAdmin ? 'text-sky-300' : 'text-amber-300'
                            }`}
                          >
                            {tenant.allowClientAdmin ? 'Autogestión' : 'Administrada'}
                          </span>
                        </div>
                      </td>

                      {/* Estado */}
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={tenant.active}
                            disabled={isToggling}
                            onClick={() => void handleToggleStatus(tenant)}
                            className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
                              tenant.active ? 'bg-emerald-500' : 'bg-slate-700'
                            }`}
                            title={tenant.active ? 'Suspender comercio' : 'Activar comercio'}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                                tenant.active ? 'translate-x-5' : 'translate-x-1'
                              }`}
                            />
                          </button>
                          <span
                            className={`text-[11px] font-bold ${
                              tenant.active ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {tenant.active ? 'Activa' : 'Suspendida'}
                          </span>
                        </div>
                      </td>

                      {/* Acciones */}
                      <td className="relative px-4 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleOpenPayments(tenant)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300 transition hover:bg-emerald-500/20"
                          >
                            <Banknote className="h-3.5 w-3.5" />
                            Registrar Pago
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenEdit(tenant, 'brand')}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
                          >
                            <Pencil className="h-3.5 w-3.5 text-slate-400" />
                            Editar
                          </button>

                          <div className="relative">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenMenuId((prev) => (prev === tenant.id ? null : tenant.id))
                              }
                              className="rounded-lg border border-slate-800 bg-slate-950 p-1.5 text-slate-400 transition hover:border-slate-700 hover:text-white"
                              aria-label="Más acciones"
                            >
                              <MoreVertical className="h-3.5 w-3.5" />
                            </button>

                            {openMenuId === tenant.id && (
                              <div className="absolute right-0 z-20 mt-1.5 w-48 rounded-xl border border-slate-700 bg-slate-900 p-1.5 text-left shadow-2xl">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(tenant, 'brand')}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                                >
                                  <Palette className="h-3.5 w-3.5 text-emerald-400" />
                                  Marca, Portada y Plan
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(tenant, 'webpay')}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                                >
                                  <CreditCard className="h-3.5 w-3.5 text-sky-400" />
                                  Pasarela Webpay
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(tenant, 'support')}
                                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-amber-300 hover:bg-slate-800"
                                >
                                  <KeyRound className="h-3.5 w-3.5" />
                                  Resetear clave Admin
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </>
      )}

      {/* Modal: Registrar Pago & Historial SaaS */}
      {paymentTenant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-800 bg-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                  <Receipt className="h-3.5 w-3.5" />
                  Suscripción SaaS · {paymentTenant.slug}
                </span>
                <h2 className="mt-0.5 text-lg font-extrabold text-white">
                  Pagos de {paymentTenant.name}
                </h2>
                <p className="text-xs text-slate-400">
                  Tarifa mensual: {formatClp(Number(paymentTenant.monthlyFeeClp ?? 29990))} · Vencimiento actual:{' '}
                  <strong className="text-white">{formatShortDate(paymentTenant.nextBillingDate)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentTenant(null)}
                className="rounded-xl border border-slate-800 bg-slate-950 p-2 text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto p-6">
              {paymentError && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs font-semibold text-red-300">
                  {paymentError}
                </div>
              )}

              <form
                onSubmit={handleRecordPayment}
                className="space-y-4 rounded-2xl border border-slate-800 bg-slate-950/70 p-4"
              >
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                  Registrar Nuevo Pago de Cliente
                </h3>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300">
                      Meses pagados *
                    </label>
                    <select
                      value={payMonths}
                      onChange={(e) => handleMonthsChange(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm font-semibold text-white focus:border-emerald-500 focus:outline-none"
                    >
                      <option value={1}>1 mes (30 días)</option>
                      <option value={2}>2 meses (60 días)</option>
                      <option value={3}>3 meses (90 días)</option>
                      <option value={6}>6 meses (180 días)</option>
                      <option value={12}>12 meses (360 días)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300">
                      Monto recibido (CLP) *
                    </label>
                    <input
                      required
                      min={1}
                      step="1"
                      type="number"
                      value={payAmountClp}
                      onChange={(e) => setPayAmountClp(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm font-bold text-white focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300">
                      Método de pago *
                    </label>
                    <select
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm font-semibold text-white focus:border-emerald-500 focus:outline-none"
                    >
                      <option value="TRANSFERENCIA">Transferencia Bancaria</option>
                      <option value="WEBPAY">Webpay</option>
                      <option value="EFECTIVO">Efectivo</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300">
                      N° Comprobante / Referencia
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={payReference}
                      onChange={(e) => setPayReference(e.target.value)}
                      placeholder="Ej: TRF-2026-9941"
                      className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-300">
                      Notas internas (Opcional)
                    </label>
                    <input
                      type="text"
                      value={payNotes}
                      onChange={(e) => setPayNotes(e.target.value)}
                      placeholder="Ej: Pago verificado en cartola banco"
                      className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <p className="text-[11px] text-slate-400">
                    Al confirmar, la tienda pasa a <strong className="text-emerald-400">PAID / Activa</strong> automáticamente.
                  </p>
                  <button
                    type="submit"
                    disabled={recordingPayment}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
                  >
                    <Banknote className="h-4 w-4" />
                    {recordingPayment ? 'Registrando...' : 'Confirmar y Renovar'}
                  </button>
                </div>
              </form>

              {/* Historial real */}
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                  Historial de Pagos ({paymentHistory.length})
                </h3>
                {loadingPayments ? (
                  <p className="mt-3 text-xs text-slate-500">Cargando historial de pagos...</p>
                ) : paymentHistory.length === 0 ? (
                  <div className="mt-3 rounded-2xl border border-slate-800 bg-slate-950/40 p-6 text-center text-xs text-slate-500">
                    Aún no hay pagos registrados para este comercio.
                  </div>
                ) : (
                  <div className="mt-3 divide-y divide-slate-800 overflow-hidden rounded-2xl border border-slate-800 bg-slate-950/60">
                    {paymentHistory.map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-col justify-between gap-2 px-4 py-3 text-xs sm:flex-row sm:items-center"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-extrabold text-emerald-400">
                              {formatClp(Number(p.amountClp))}
                            </span>
                            <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                              {p.paymentMethod}
                            </span>
                            {p.referenceCode && (
                              <code className="font-mono text-[11px] text-slate-400">
                                {p.referenceCode}
                              </code>
                            )}
                          </div>
                          {p.notes && <p className="mt-0.5 text-[11px] text-slate-400">{p.notes}</p>}
                        </div>
                        <div className="text-left text-[11px] text-slate-400 sm:text-right">
                          <p>
                            Cobertura: {formatShortDate(p.periodStart)} →{' '}
                            <strong className="text-slate-200">{formatShortDate(p.periodEnd)}</strong>
                          </p>
                          <p className="text-[10px] text-slate-500">
                            Registrado {new Date(p.recordedAt).toLocaleDateString('es-CL')}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Lateral Drawer: Crear Nuevo Comercio */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/75 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-5xl flex-col border-l border-slate-800 bg-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
              <div>
                <h2 className="text-lg font-extrabold text-white">Provisionar Nuevo Comercio</h2>
                <p className="text-xs text-slate-400">
                  Configura marca white-label, portada, tarifa mensual y administrador inicial.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-xl border border-slate-800 bg-slate-950 p-2 text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleCreateSubmit}
              className="grid flex-1 gap-6 overflow-y-auto p-6 lg:grid-cols-12"
            >
              <div className="space-y-6 lg:col-span-7">
                {createError && (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs font-semibold text-red-300">
                    {createError}
                  </div>
                )}

                {/* Marca, Portada & Suscripción */}
                <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                    1. Marca, Portada y Tarifa SaaS
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        Nombre del Comercio *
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
                        placeholder="Ej: Boutique Urbana Chile"
                        className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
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
                        placeholder="boutique-urbana"
                        className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 font-mono text-sm text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300">Plan SaaS</label>
                      <select
                        value={createForm.plan}
                        onChange={(e) =>
                          setCreateForm((prev) => ({
                            ...prev,
                            plan: e.target.value as TenantPlan,
                          }))
                        }
                        className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm font-semibold text-white focus:border-emerald-500 focus:outline-none"
                      >
                        <option value="BASIC">BASIC</option>
                        <option value="PRO">PRO</option>
                        <option value="ENTERPRISE">ENTERPRISE</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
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
                          className="h-10 w-12 cursor-pointer rounded-xl border border-slate-700 bg-slate-900 p-1"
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
                          className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 font-mono text-sm text-white focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        Tarifa Mensual (CLP)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        value={createForm.monthlyFeeClp}
                        onChange={(e) =>
                          setCreateForm((prev) => ({
                            ...prev,
                            monthlyFeeClp: e.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        Días de Gracia
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={createForm.graceDays}
                        onChange={(e) =>
                          setCreateForm((prev) => ({
                            ...prev,
                            graceDays: e.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        WhatsApp Comercio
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
                        className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        Tagline (Subtítulo Navbar)
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={createForm.tagline}
                        onChange={(e) =>
                          setCreateForm((prev) => ({
                            ...prev,
                            tagline: e.target.value,
                          }))
                        }
                        placeholder="Ej: Moda Sustentable · Chile"
                        className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-300">
                        Barra Superior de Anuncio (Opcional)
                      </label>
                      <input
                        type="text"
                        maxLength={200}
                        value={createForm.announcementBar}
                        onChange={(e) =>
                          setCreateForm((prev) => ({
                            ...prev,
                            announcementBar: e.target.value,
                          }))
                        }
                        placeholder="Ej: Envíos a todo Chile · 3 cuotas sin interés"
                        className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-300">
                        Título Portada (Hero Title)
                      </label>
                      <input
                        type="text"
                        maxLength={180}
                        value={createForm.heroTitle}
                        onChange={(e) =>
                          setCreateForm((prev) => ({
                            ...prev,
                            heroTitle: e.target.value,
                          }))
                        }
                        placeholder="Ej: Nueva colección de temporada"
                        className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-300">
                        Subtítulo Portada (Hero Subtitle)
                      </label>
                      <textarea
                        rows={2}
                        value={createForm.heroSubtitle}
                        onChange={(e) =>
                          setCreateForm((prev) => ({
                            ...prev,
                            heroSubtitle: e.target.value,
                          }))
                        }
                        placeholder="Descripción breve para tu portada..."
                        className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        URL del Logo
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
                        className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        URL Imagen Portada (Hero Image)
                      </label>
                      <input
                        type="url"
                        value={createForm.heroImageUrl}
                        onChange={(e) =>
                          setCreateForm((prev) => ({
                            ...prev,
                            heroImageUrl: e.target.value,
                          }))
                        }
                        placeholder="https://cdn.tudominio.cl/hero.jpg"
                        className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-300">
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
                        className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5">
                        <div>
                          <span className="block text-xs font-bold text-white">
                            Permitir autogestión del cliente (/admin)
                          </span>
                          <span className="block text-[11px] text-slate-400">
                            Si se desactiva, el comercio operará como plan Web Administrada.
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={createForm.allowClientAdmin}
                          onChange={(e) =>
                            setCreateForm((prev) => ({
                              ...prev,
                              allowClientAdmin: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 accent-emerald-500"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                {/* Pasarela Webpay */}
                <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-sky-400">
                    2. Pasarela Webpay Plus (Opcional)
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300">Ambiente</label>
                      <select
                        value={createForm.webpayEnv}
                        onChange={(e) =>
                          setCreateForm((prev) => ({
                            ...prev,
                            webpayEnv: e.target.value as WebpayEnv,
                          }))
                        }
                        className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm font-semibold text-white focus:border-emerald-500 focus:outline-none"
                      >
                        <option value="TEST">TEST</option>
                        <option value="LIVE">LIVE</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        Código Comercio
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
                        placeholder="5970..."
                        className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300">API Key</label>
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
                        className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Admin Inicial */}
                <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
                    3. Administrador Inicial *
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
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
                        className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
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
                        className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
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
                        className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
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
                        className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="rounded-xl border border-slate-700 px-4 py-2.5 text-xs font-bold text-slate-300 hover:bg-slate-800"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
                  >
                    {creating ? 'Provisionando...' : 'Crear Comercio'}
                  </button>
                </div>
              </div>

              {/* Right Column: Live Preview */}
              <div className="lg:col-span-5">
                <div className="sticky top-0">
                  <LivePreviewCard
                    name={createForm.name}
                    slug={createForm.slug}
                    primaryColor={createForm.primaryColor}
                    logoUrl={createForm.logoUrl}
                    tagline={createForm.tagline}
                    announcementBar={createForm.announcementBar}
                    heroTitle={createForm.heroTitle}
                    heroSubtitle={createForm.heroSubtitle}
                    heroImageUrl={createForm.heroImageUrl}
                    plan={createForm.plan}
                    whatsappNumber={createForm.whatsappNumber}
                    webpayEnv={createForm.webpayEnv}
                  />
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lateral Drawer: Editar Comercio (3 Tabs + Live Preview) */}
      {editingTenant && editForm && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/75 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-5xl flex-col border-l border-slate-800 bg-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-lg font-extrabold text-white">{editingTenant.name}</h2>
                  <code className="rounded bg-slate-950 px-2 py-0.5 font-mono text-xs text-slate-400">
                    {editingTenant.slug}
                  </code>
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  {editingTenant.productCount} productos · {editingTenant.orderCount} pedidos · Vence{' '}
                  {formatShortDate(editingTenant.nextBillingDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseEdit}
                className="rounded-xl border border-slate-800 bg-slate-950 p-2 text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* 3 Tabs */}
            <div className="flex gap-2 border-b border-slate-800 bg-slate-950/60 px-6 py-3">
              {(
                [
                  { id: 'brand', label: 'Marca, Portada y Plan', icon: Palette },
                  { id: 'webpay', label: 'Pasarela Webpay', icon: CreditCard },
                  { id: 'support', label: 'Soporte y Acceso Admin', icon: KeyRound },
                ] as const
              ).map((tabItem) => (
                <button
                  key={tabItem.id}
                  type="button"
                  onClick={() => setEditTab(tabItem.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                    editTab === tabItem.id
                      ? 'bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/40'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  <tabItem.icon className="h-3.5 w-3.5" />
                  {tabItem.label}
                </button>
              ))}
            </div>

            <div className="grid flex-1 gap-6 overflow-y-auto p-6 lg:grid-cols-12">
              {/* Left Column */}
              <div className="lg:col-span-7">
                {editTab !== 'support' ? (
                  <form onSubmit={handleEditSubmit} className="space-y-5">
                    {editError && (
                      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs font-semibold text-red-300">
                        {editError}
                      </div>
                    )}

                    {editTab === 'brand' && (
                      <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="block text-xs font-semibold text-slate-300">
                              Nombre del Comercio *
                            </label>
                            <input
                              required
                              maxLength={120}
                              type="text"
                              value={editForm.name}
                              onChange={(e) =>
                                setEditForm((prev) =>
                                  prev ? { ...prev, name: e.target.value } : prev
                                )
                              }
                              className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-300">
                              Slug (Inmutable)
                            </label>
                            <input
                              readOnly
                              type="text"
                              value={editingTenant.slug}
                              className="mt-1 w-full cursor-not-allowed rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2 font-mono text-sm text-slate-500"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-300">
                              Plan SaaS
                            </label>
                            <select
                              value={editForm.plan}
                              onChange={(e) =>
                                setEditForm((prev) =>
                                  prev
                                    ? { ...prev, plan: e.target.value as TenantPlan }
                                    : prev
                                )
                              }
                              className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm font-semibold text-white focus:border-emerald-500 focus:outline-none"
                            >
                              <option value="BASIC">BASIC</option>
                              <option value="PRO">PRO</option>
                              <option value="ENTERPRISE">ENTERPRISE</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-300">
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
                                className="h-10 w-12 cursor-pointer rounded-xl border border-slate-700 bg-slate-900 p-1"
                              />
                              <input
                                type="text"
                                value={editForm.primaryColor}
                                onChange={(e) =>
                                  setEditForm((prev) =>
                                    prev ? { ...prev, primaryColor: e.target.value } : prev
                                  )
                                }
                                className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 font-mono text-sm text-white focus:border-emerald-500 focus:outline-none"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-300">
                              Tarifa Mensual (CLP)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="1"
                              value={editForm.monthlyFeeClp}
                              onChange={(e) =>
                                setEditForm((prev) =>
                                  prev ? { ...prev, monthlyFeeClp: e.target.value } : prev
                                )
                              }
                              className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-300">
                              Días de Gracia
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={60}
                              value={editForm.graceDays}
                              onChange={(e) =>
                                setEditForm((prev) =>
                                  prev ? { ...prev, graceDays: e.target.value } : prev
                                )
                              }
                              className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-300">
                              WhatsApp Comercio
                            </label>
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
                              className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-300">
                              Tagline
                            </label>
                            <input
                              type="text"
                              maxLength={120}
                              value={editForm.tagline}
                              onChange={(e) =>
                                setEditForm((prev) =>
                                  prev ? { ...prev, tagline: e.target.value } : prev
                                )
                              }
                              className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-slate-300">
                              Barra Superior de Anuncio
                            </label>
                            <input
                              type="text"
                              maxLength={200}
                              value={editForm.announcementBar}
                              onChange={(e) =>
                                setEditForm((prev) =>
                                  prev ? { ...prev, announcementBar: e.target.value } : prev
                                )
                              }
                              className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-slate-300">
                              Título Portada (Hero Title)
                            </label>
                            <input
                              type="text"
                              maxLength={180}
                              value={editForm.heroTitle}
                              onChange={(e) =>
                                setEditForm((prev) =>
                                  prev ? { ...prev, heroTitle: e.target.value } : prev
                                )
                              }
                              className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-slate-300">
                              Subtítulo Portada (Hero Subtitle)
                            </label>
                            <textarea
                              rows={2}
                              value={editForm.heroSubtitle}
                              onChange={(e) =>
                                setEditForm((prev) =>
                                  prev ? { ...prev, heroSubtitle: e.target.value } : prev
                                )
                              }
                              className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-300">
                              URL del Logo
                            </label>
                            <input
                              type="url"
                              value={editForm.logoUrl}
                              onChange={(e) =>
                                setEditForm((prev) =>
                                  prev ? { ...prev, logoUrl: e.target.value } : prev
                                )
                              }
                              placeholder="https://cdn.tudominio.cl/logo.png"
                              className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-300">
                              URL Imagen Portada
                            </label>
                            <input
                              type="url"
                              value={editForm.heroImageUrl}
                              onChange={(e) =>
                                setEditForm((prev) =>
                                  prev ? { ...prev, heroImageUrl: e.target.value } : prev
                                )
                              }
                              placeholder="https://cdn.tudominio.cl/hero.jpg"
                              className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-slate-300">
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
                              className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5">
                              <div>
                                <span className="block text-xs font-bold text-white">
                                  Permitir autogestión del cliente (/admin)
                                </span>
                                <span className="block text-[11px] text-slate-400">
                                  Si se desactiva, el rol admin del cliente verá plan Web Administrada.
                                </span>
                              </div>
                              <input
                                type="checkbox"
                                checked={editForm.allowClientAdmin}
                                onChange={(e) =>
                                  setEditForm((prev) =>
                                    prev ? { ...prev, allowClientAdmin: e.target.checked } : prev
                                  )
                                }
                                className="h-4 w-4 accent-emerald-500"
                              />
                            </label>
                          </div>
                        </div>
                      </div>
                    )}

                    {editTab === 'webpay' && (
                      <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs text-slate-300">
                          Estado actual:{' '}
                          <span className="font-bold text-white">
                            {editingTenant.hasCustomWebpayCredentials
                              ? `Credenciales propias (${editingTenant.webpayEnv || 'TEST'})`
                              : 'Sin configurar (usa credenciales globales de plataforma)'}
                          </span>
                        </div>

                        <div className="grid gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-300">
                              Ambiente Webpay Plus
                            </label>
                            <select
                              value={editForm.webpayEnv}
                              onChange={(e) =>
                                setEditForm((prev) =>
                                  prev
                                    ? { ...prev, webpayEnv: e.target.value as WebpayEnv }
                                    : prev
                                )
                              }
                              className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm font-semibold text-white focus:border-emerald-500 focus:outline-none"
                            >
                              <option value="TEST">TEST (Integración Transbank)</option>
                              <option value="LIVE">LIVE (Producción Transbank)</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-300">
                              Nuevo Código de Comercio
                            </label>
                            <input
                              type="text"
                              maxLength={50}
                              value={editForm.webpayCommerceCode}
                              onChange={(e) =>
                                setEditForm((prev) =>
                                  prev
                                    ? { ...prev, webpayCommerceCode: e.target.value }
                                    : prev
                                )
                              }
                              placeholder="Dejar vacío para conservar el actual"
                              className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-300">
                              Nueva API Key Transbank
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
                              placeholder="Dejar vacío para conservar la actual"
                              className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-3 pt-2">
                      <button
                        type="button"
                        onClick={handleCloseEdit}
                        className="rounded-xl border border-slate-700 px-4 py-2.5 text-xs font-bold text-slate-300 hover:bg-slate-800"
                      >
                        Cerrar
                      </button>
                      <button
                        type="submit"
                        disabled={savingEdit}
                        className="rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
                      >
                        {savingEdit ? 'Guardando...' : 'Guardar Cambios'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <form
                    onSubmit={handleResetAdminPassword}
                    className="space-y-4 rounded-2xl border border-slate-800 bg-slate-950/60 p-5"
                  >
                    <div>
                      <h3 className="text-sm font-extrabold text-white">
                        Soporte Operativo · Restablecer Acceso Admin
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">
                        Asigna una nueva contraseña al usuario{' '}
                        <code className="text-slate-200">ROLE_ADMIN</code> principal de{' '}
                        <strong className="text-white">{editingTenant.name}</strong> cuando el cliente haya perdido su acceso.
                      </p>
                    </div>

                    {resetError && (
                      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs font-semibold text-red-300">
                        {resetError}
                      </div>
                    )}

                    {resetSuccess && (
                      <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-300">
                        {resetSuccess.message} Cuenta actualizada:{' '}
                        <span className="font-mono text-white">{resetSuccess.adminEmail}</span>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        Nueva contraseña (mínimo 10 caracteres: mayúscula, minúscula, número y símbolo) *
                      </label>
                      <input
                        required
                        minLength={10}
                        maxLength={100}
                        type="password"
                        value={resetPassword}
                        onChange={(e) => setResetPassword(e.target.value)}
                        placeholder="Ej: NuevaClave2026!"
                        className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300">
                        Confirmar contraseña *
                      </label>
                      <input
                        required
                        minLength={10}
                        maxLength={100}
                        type="password"
                        value={resetConfirmPassword}
                        onChange={(e) => setResetConfirmPassword(e.target.value)}
                        placeholder="Repite la nueva contraseña"
                        className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center justify-end gap-3 pt-2">
                      <button
                        type="button"
                        onClick={handleCloseEdit}
                        className="rounded-xl border border-slate-700 px-4 py-2.5 text-xs font-bold text-slate-300 hover:bg-slate-800"
                      >
                        Cerrar
                      </button>
                      <button
                        type="submit"
                        disabled={resettingPassword}
                        className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-extrabold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        {resettingPassword ? 'Actualizando...' : 'Restablecer Contraseña'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Right Column: Live Brand Preview */}
              <div className="lg:col-span-5">
                <div className="sticky top-0">
                  <LivePreviewCard
                    name={editForm.name}
                    slug={editingTenant.slug}
                    primaryColor={editForm.primaryColor}
                    logoUrl={editForm.logoUrl}
                    tagline={editForm.tagline}
                    announcementBar={editForm.announcementBar}
                    heroTitle={editForm.heroTitle}
                    heroSubtitle={editForm.heroSubtitle}
                    heroImageUrl={editForm.heroImageUrl}
                    plan={editForm.plan}
                    whatsappNumber={editForm.whatsappNumber}
                    webpayEnv={editForm.webpayEnv}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </SuperAdminLayout>
  );
}
