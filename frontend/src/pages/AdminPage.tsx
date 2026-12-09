import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  Eye,
  Flame,
  FolderTree,
  Lock,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  Printer,
  Save,
  Settings,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { AdminLayout } from '../components/AdminLayout';
import { AdminCategoriesTab } from '../components/admin/AdminCategoriesTab';
import { AdminCouponsTab } from '../components/admin/AdminCouponsTab';
import { AdminUsersTab } from '../components/admin/AdminUsersTab';
import { api, extractErrorMessage } from '../lib/api';
import {
  DELIVERY_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
  formatClp,
  formatVariantTierLabel,
  formatWeight,
} from '../lib/format';
import { useAuthStore } from '../store/useAuthStore';
import { useTenantStore } from '../store/useTenantStore';
import { AdminOrdersPanel } from './AdminOrdersPage';
import type {
  CategoryItem,
  CouponItem,
  DispatchRouteResponse,
  FoodType,
  LifeStage,
  OrderResponse,
  OrderStatus,
  OrderSummaryResponse,
  PetType,
  Product,
  ProductDeleteResponse,
  ProductVariant,
  StoreDriver,
  StoreSettings,
  StoreUserSummary,
  UpdateStoreSettingsPayload,
} from '../types/api';

type AdminTab =
  | 'overview'
  | 'orders'
  | 'routes'
  | 'catalog'
  | 'categories'
  | 'offers'
  | 'coupons'
  | 'users'
  | 'settings';

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const DELIVERY_WEEKDAYS = [
  { code: '1', label: 'Lun' },
  { code: '2', label: 'Mar' },
  { code: '3', label: 'Mié' },
  { code: '4', label: 'Jue' },
  { code: '5', label: 'Vie' },
  { code: '6', label: 'Sáb' },
  { code: '7', label: 'Dom' },
] as const;

interface VariantDraft {
  priceClp: string;
  discountPercent: string;
  stock: string;
}

export function AdminPage() {
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);
  const allowClientAdmin = useTenantStore((s) => s.allowClientAdmin);
  const storeName = useTenantStore((s) => s.name);
  const fetchStorefrontConfig = useTenantStore((s) => s.fetchStorefrontConfig);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [routes, setRoutes] = useState<DispatchRouteResponse | null>(null);
  const [orders, setOrders] = useState<OrderResponse[]>([]);
  const [orderSummary, setOrderSummary] = useState<OrderSummaryResponse | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [storeUsers, setStoreUsers] = useState<StoreUserSummary[]>([]);
  const [drivers, setDrivers] = useState<StoreDriver[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState<boolean>(true);
  const isOperator = user?.role === 'ROLE_OPERATOR';

  // Nuevo producto rápido
  const [newName, setNewName] = useState('');
  const [newBrand, setNewBrand] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newPetType, setNewPetType] = useState<PetType>('DOG');
  const [newLifeStage, setNewLifeStage] = useState<LifeStage>('ADULT');
  const [newFoodType, setNewFoodType] = useState<FoodType>('DRY');
  const [newPrice, setNewPrice] = useState('29990');
  const [newWeight, setNewWeight] = useState('3.0');
  const [newStock, setNewStock] = useState('15');
  const [newDiscount, setNewDiscount] = useState('10');
  const [newCategoryId, setNewCategoryId] = useState('');

  // Editar / Eliminar producto existente
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editProdName, setEditProdName] = useState('');
  const [editProdBrand, setEditProdBrand] = useState('');
  const [editProdDescription, setEditProdDescription] = useState('');
  const [editProdImageUrl, setEditProdImageUrl] = useState('');
  const [editProdCategoryId, setEditProdCategoryId] = useState('');
  const [editProdActive, setEditProdActive] = useState(true);
  const [savingEditProduct, setSavingEditProduct] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);

  // Agregar variante a producto existente
  const [variantTargetProductId, setVariantTargetProductId] = useState<string>('');
  const [addVarWeight, setAddVarWeight] = useState('15');
  const [addVarPrice, setAddVarPrice] = useState('54990');
  const [addVarStock, setAddVarStock] = useState('10');
  const [addVarDiscount, setAddVarDiscount] = useState('12');

  // Edición rápida de variantes (Stock, Precio, Oferta/Descuento)
  const [variantDrafts, setVariantDrafts] = useState<Record<string, VariantDraft>>({});
  const [savingVariantId, setSavingVariantId] = useState<string | null>(null);

  // Configuración de datos y contacto de tienda
  const [settingsForm, setSettingsForm] = useState<UpdateStoreSettingsPayload>({
    name: '',
    whatsappNumber: '',
    primaryColor: '#4A6B5D',
    logoUrl: '',
    tagline: '',
    announcementBar: '',
    heroTitle: '',
    heroSubtitle: '',
    heroImageUrl: '',
    deliveryDaysLabel: 'Lun / Mié / Vie',
    deliveryDaysOfWeek: '1,3,5',
    bankTransferInfo: '',
  });
  const [savingSettings, setSavingSettings] = useState(false);

  const loadAll = useCallback(async () => {
    setLoadingData(true);
    try {
      if (isOperator) {
        const [routesRes, ordersRes, driversRes] = await Promise.all([
          api.get<DispatchRouteResponse>('/admin/dispatch-routes'),
          api.get<OrderResponse[]>('/admin/orders'),
          api.get<StoreDriver[]>('/admin/drivers'),
        ]);
        setRoutes(routesRes.data);
        setOrders(ordersRes.data);
        setDrivers(driversRes.data);
        setError(null);
        return;
      }

      const [
        routesRes,
        ordersRes,
        summaryRes,
        prodRes,
        catRes,
        couponRes,
        usersRes,
        driversRes,
        settingsRes,
      ] = await Promise.all([
        api.get<DispatchRouteResponse>('/admin/dispatch-routes'),
        api.get<OrderResponse[]>('/admin/orders'),
        api.get<OrderSummaryResponse>('/admin/orders/summary'),
        api.get<Product[]>('/admin/products'),
        api.get<CategoryItem[]>('/admin/categories'),
        api.get<CouponItem[]>('/admin/coupons'),
        api.get<StoreUserSummary[]>('/admin/users'),
        api.get<StoreDriver[]>('/admin/drivers'),
        api.get<StoreSettings>('/admin/store-settings'),
      ]);
      setRoutes(routesRes.data);
      setOrders(ordersRes.data);
      setOrderSummary(summaryRes.data);
      setProducts(prodRes.data);
      setCategories(catRes.data);
      setCoupons(couponRes.data);
      setStoreUsers(usersRes.data);
      setDrivers(driversRes.data);

      const drafts: Record<string, VariantDraft> = {};
      for (const p of prodRes.data) {
        for (const v of p.variants) {
          drafts[v.id] = {
            priceClp: String(v.priceClp),
            discountPercent: String(v.subscriptionDiscountPercent),
            stock: String(v.stock),
          };
        }
      }
      setVariantDrafts(drafts);

      if (!variantTargetProductId && prodRes.data.length > 0) {
        setVariantTargetProductId(prodRes.data[0].id);
      }

      const st = settingsRes.data;
      setSettingsForm({
        name: st.name ?? '',
        whatsappNumber: st.whatsappNumber ?? '',
        primaryColor: st.primaryColor ?? '#4A6B5D',
        logoUrl: st.logoUrl ?? '',
        tagline: st.tagline ?? '',
        announcementBar: st.announcementBar ?? '',
        heroTitle: st.heroTitle ?? '',
        heroSubtitle: st.heroSubtitle ?? '',
        heroImageUrl: st.heroImageUrl ?? '',
        deliveryDaysLabel: st.deliveryDaysLabel ?? 'Lun / Mié / Vie',
        deliveryDaysOfWeek: st.deliveryDaysOfWeek ?? '1,3,5',
        bankTransferInfo: st.bankTransferInfo ?? '',
      });

      setError(null);
    } catch (err) {
      setError(extractErrorMessage(err, 'No se pudo cargar el panel de administración.'));
    } finally {
      setLoadingData(false);
    }
  }, [isOperator, variantTargetProductId]);

  useEffect(() => {
    document.title = storeName ? `${storeName} · Panel de Tienda` : 'Panel de Administración';
  }, [storeName]);

  useEffect(() => {
    if (isOperator && tab !== 'orders' && tab !== 'routes') {
      setTab('orders');
    }
  }, [isOperator, tab]);

  useEffect(() => {
    if (
      initialized &&
      (user?.role === 'ROLE_ADMIN' || user?.role === 'ROLE_OPERATOR') &&
      allowClientAdmin
    ) {
      void loadAll();
    }
  }, [initialized, user?.role, allowClientAdmin, loadAll]);

  const metrics = useMemo(() => {
    const validOrders = orders.filter((o) => o.orderStatus !== 'CANCELLED');
    const revenueClp = validOrders.reduce((acc, o) => acc + o.totalClp, 0);
    const pendingDispatch = orders.filter(
      (o) => o.orderStatus !== 'CANCELLED' && o.deliveryStatus !== 'DELIVERED'
    ).length;

    const allVariants = products.flatMap((p) => p.variants);
    const lowStockCount = allVariants.filter((v) => v.stock <= 5).length;
    const activeOffersCount = allVariants.filter(
      (v) => v.subscriptionDiscountPercent > 0 || v.weightKg >= 10
    ).length;

    return {
      revenueClp,
      totalOrders: orders.length,
      pendingDispatch,
      totalProducts: products.length,
      totalVariants: allVariants.length,
      lowStockCount,
      activeOffersCount,
    };
  }, [orders, products]);

  if (!initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Verificando permisos de administrador...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login?redirect=/admin" replace />;
  }

  if (user.role === 'ROLE_SUPER_ADMIN') {
    return <Navigate to="/superadmin" replace />;
  }

  if (user.role !== 'ROLE_ADMIN' && user.role !== 'ROLE_OPERATOR') {
    return <Navigate to="/account" replace />;
  }

  if (!allowClientAdmin) {
    return (
      <AdminLayout>
        <div className="mx-auto max-w-2xl py-12 text-center">
          <div className="rounded-3xl border border-amber-200 bg-white p-8 shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
              <Lock className="h-7 w-7" />
            </div>
            <h1 className="mt-4 text-xl font-extrabold text-slate-900">Plan Web Administrada</h1>
            <p className="mt-2 text-sm text-slate-600">
              La tienda <strong>{storeName || 'actual'}</strong> opera bajo la modalidad{' '}
              <strong>Web Administrada por FodTech</strong>. La autogestión del panel{' '}
              <code>/admin</code> no está habilitada en tu plan actual.
            </p>
            <Link
              to="/"
              className="mt-6 inline-block rounded-2xl bg-slate-900 px-6 py-3 text-sm font-bold text-white"
            >
              Volver a la vitrina
            </Link>
          </div>
        </div>
      </AdminLayout>
    );
  }

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3500);
  };

  const handleApproveTransfer = async (orderId: string) => {
    try {
      await api.post(`/admin/orders/${orderId}/approve-transfer`);
      notify('Transferencia aprobada y stock descontado.');
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleRejectTransfer = async (orderId: string) => {
    try {
      await api.post(`/admin/orders/${orderId}/reject-transfer`);
      notify('Transferencia rechazada y orden anulada.');
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleSettleCod = async (orderId: string) => {
    try {
      await api.post(`/admin/orders/${orderId}/settle-cod`);
      notify('Rendición de dinero contra entrega confirmada en caja.');
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'No se pudo confirmar la rendición contra entrega.'));
    }
  };

  const handleStatusChange = async (orderId: string, orderStatus: OrderStatus) => {
    try {
      await api.patch(`/admin/orders/${orderId}/status`, { orderStatus });
      notify('Estado de orden actualizado.');
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const slug =
      newName
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') +
      '-' +
      Math.floor(Math.random() * 900 + 100);
    const sku = `SKU-${Math.floor(Math.random() * 90000 + 10000)}`;

    try {
      await api.post('/admin/products', {
        name: newName.trim(),
        slug,
        description: newDescription.trim() || `${newName.trim()} - ${newBrand.trim()}`,
        petType: newPetType,
        lifeStage: newLifeStage,
        foodType: newFoodType,
        brand: newBrand.trim(),
        imageUrl:
          newImageUrl.trim() ||
          'https://images.unsplash.com/photo-1589924691995-400dc9ecc119?auto=format&fit=crop&w=800&q=80',
        active: true,
        categoryId: newCategoryId || undefined,
        variants: [
          {
            weightKg: Number(newWeight),
            sku,
            priceClp: Number(newPrice),
            subscriptionDiscountPercent: Number(newDiscount),
            stock: Number(newStock),
          },
        ],
      });
      setNewName('');
      setNewBrand('');
      setNewDescription('');
      setNewImageUrl('');
      setNewCategoryId('');
      notify('Producto creado en el catálogo.');
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'No se pudo crear el producto.'));
    }
  };

  const handleAddVariant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!variantTargetProductId) return;
    setError(null);
    const sku = `VAR-${Math.floor(Math.random() * 90000 + 10000)}`;
    try {
      await api.post(`/admin/products/${variantTargetProductId}/variants`, {
        weightKg: Number(addVarWeight),
        sku,
        priceClp: Number(addVarPrice),
        subscriptionDiscountPercent: Number(addVarDiscount),
        stock: Number(addVarStock),
      });
      notify('Nueva presentación agregada al producto.');
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'No se pudo agregar la variante.'));
    }
  };

  const handleUpdateVariant = async (variant: ProductVariant) => {
    const draft = variantDrafts[variant.id];
    if (!draft) return;
    setSavingVariantId(variant.id);
    setError(null);
    try {
      await api.put(`/admin/variants/${variant.id}`, {
        weightKg: variant.weightKg,
        sku: variant.sku,
        priceClp: Number(draft.priceClp),
        subscriptionDiscountPercent: Number(draft.discountPercent),
        stock: Number(draft.stock),
      });
      notify(`Variante ${variant.sku} actualizada.`);
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'No se pudo actualizar la variante.'));
    } finally {
      setSavingVariantId(null);
    }
  };

  const handleToggleProductActive = async (product: Product) => {
    setError(null);
    try {
      await api.patch(`/admin/products/${product.id}/active`, { active: !product.active });
      notify(`Producto "${product.name}" ${product.active ? 'desactivado' : 'activado'}.`);
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'No se pudo actualizar el estado del producto.'));
    }
  };

  const handleOpenEditProduct = (product: Product) => {
    setEditingProduct(product);
    setEditProdName(product.name);
    setEditProdBrand(product.brand);
    setEditProdDescription(product.description);
    setEditProdImageUrl(product.imageUrl);
    setEditProdCategoryId(product.categoryId ?? '');
    setEditProdActive(product.active);
    setError(null);
  };

  const handleSaveEditProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setSavingEditProduct(true);
    setError(null);
    try {
      await api.put(`/admin/products/${editingProduct.id}`, {
        name: editProdName.trim(),
        slug: editingProduct.slug,
        description: editProdDescription.trim(),
        petType: editingProduct.petType,
        lifeStage: editingProduct.lifeStage,
        foodType: editingProduct.foodType,
        brand: editProdBrand.trim(),
        imageUrl: editProdImageUrl.trim(),
        active: editProdActive,
        categoryId: editProdCategoryId || undefined,
      });
      notify(`Producto "${editProdName.trim()}" actualizado correctamente.`);
      setEditingProduct(null);
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'No se pudo actualizar el producto.'));
    } finally {
      setSavingEditProduct(false);
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    setDeletingProductId(product.id);
    setError(null);
    try {
      const { data } = await api.delete<ProductDeleteResponse>(`/admin/products/${product.id}`);
      notify(data.message);
      setConfirmDeleteId(null);
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'No se pudo eliminar el producto.'));
    } finally {
      setDeletingProductId(null);
    }
  };

  const handleToggleDeliveryDay = (dayCode: string) => {
    const current = new Set(
      (settingsForm.deliveryDaysOfWeek || '')
        .split(',')
        .map((s) => s.trim())
        .filter((s) => /^[1-7]$/.test(s))
    );
    if (current.has(dayCode)) {
      if (current.size <= 1) {
        setError('Debes mantener al menos un día activo de reparto.');
        return;
      }
      current.delete(dayCode);
    } else {
      current.add(dayCode);
    }
    const nextCsv = Array.from(current).sort((a, b) => Number(a) - Number(b)).join(',');
    setSettingsForm((prev) => ({ ...prev, deliveryDaysOfWeek: nextCsv }));
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!settingsForm.deliveryDaysOfWeek?.trim()) {
      setError('Debes seleccionar al menos un día activo de reparto.');
      return;
    }

    const payload: UpdateStoreSettingsPayload = {
      name: settingsForm.name?.trim(),
      whatsappNumber: settingsForm.whatsappNumber?.trim(),
      logoUrl: settingsForm.logoUrl?.trim(),
      tagline: settingsForm.tagline?.trim(),
      announcementBar: settingsForm.announcementBar?.trim(),
      heroTitle: settingsForm.heroTitle?.trim(),
      heroSubtitle: settingsForm.heroSubtitle?.trim(),
      heroImageUrl: settingsForm.heroImageUrl?.trim(),
      deliveryDaysLabel: settingsForm.deliveryDaysLabel?.trim(),
      deliveryDaysOfWeek: settingsForm.deliveryDaysOfWeek?.trim(),
      bankTransferInfo: settingsForm.bankTransferInfo ?? '',
    };
    if (settingsForm.primaryColor && HEX_COLOR_REGEX.test(settingsForm.primaryColor.trim())) {
      payload.primaryColor = settingsForm.primaryColor.trim();
    }

    setSavingSettings(true);
    try {
      await api.put<StoreSettings>('/admin/tenant/settings', payload);
      await fetchStorefrontConfig();
      notify('Datos, días de despacho y cuenta bancaria actualizados.');
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err, 'No se pudieron guardar los datos de la tienda.'));
    } finally {
      setSavingSettings(false);
    }
  };

  const tabs: Array<{ id: AdminTab; label: string; icon: typeof BarChart3 }> = isOperator
    ? [
        { id: 'orders', label: 'Pedidos y Reparto', icon: ClipboardList },
        { id: 'routes', label: 'Hoja de Ruta', icon: Truck },
      ]
    : [
        { id: 'overview', label: 'Resumen', icon: BarChart3 },
        { id: 'orders', label: 'Pedidos y Reparto', icon: ClipboardList },
        { id: 'routes', label: 'Hoja de Ruta', icon: Truck },
        { id: 'catalog', label: 'Catálogo', icon: Package },
        { id: 'categories', label: 'Categorías', icon: FolderTree },
        { id: 'offers', label: 'Ofertas', icon: Flame },
        { id: 'coupons', label: 'Cupones', icon: Tag },
        { id: 'users', label: 'Usuarios / Equipo', icon: Users },
        { id: 'settings', label: 'Tienda', icon: Settings },
      ];

  return (
    <AdminLayout>
      {/* Navegación interna de tabs */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            {isOperator ? 'Panel Operativo de Reparto' : 'Gestión Integral de la Tienda'}
          </h1>
          <p className="text-xs text-slate-500">
            {isOperator
              ? 'Prepara pedidos, asigna repartidores y gestiona hojas de ruta diarias.'
              : 'Controla ingresos, catálogo, categorías, cupones, equipo, despachos y apariencia.'}
          </p>
        </div>

        <div className="no-scrollbar flex w-full max-w-full items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs lg:w-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold transition ${
                tab === t.id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <t.icon className="h-3.5 w-3.5 shrink-0" />
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {toast && (
        <div className="mt-4 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-bold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
      {error && (
        <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs font-bold text-red-700">
          {error}
        </div>
      )}

      {loadingData && products.length === 0 && orders.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
          Cargando datos de la tienda...
        </div>
      ) : (
        <>
          {/* TAB 1: RESUMEN */}
          {tab === 'overview' && (
            <div className="mt-6 space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                    <span>Recaudación Confirmada</span>
                    <DollarSign className="h-4 w-4 text-emerald-600" />
                  </div>
                  <p className="mt-3 text-3xl font-extrabold text-slate-900">
                    {formatClp(orderSummary?.paidRevenueClp ?? metrics.revenueClp)}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {orderSummary?.totalOrders ?? metrics.totalOrders} pedidos totales ·{' '}
                    {orderSummary?.deliveredCount ?? 0} entregados
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                    <span>Por Despachar / En Ruta</span>
                    <ShoppingBag className="h-4 w-4 text-sky-600" />
                  </div>
                  <p className="mt-3 text-3xl font-extrabold text-slate-900">
                    {metrics.pendingDispatch}
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('orders')}
                    className="mt-1 text-[11px] font-bold text-emerald-700 hover:underline"
                  >
                    {orderSummary?.pendingPaymentCount ?? 0} por confirmar pago →
                  </button>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                    <span>Catálogo & Ofertas</span>
                    <Package className="h-4 w-4 text-indigo-600" />
                  </div>
                  <p className="mt-3 text-3xl font-extrabold text-slate-900">
                    {metrics.totalProducts}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {metrics.totalVariants} formatos · {metrics.activeOffersCount} ofertas/packs
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                    <span>Alertas Stock Bajo (≤ 5)</span>
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                  </div>
                  <p className="mt-3 text-3xl font-extrabold text-amber-600">
                    {metrics.lowStockCount}
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('catalog')}
                    className="mt-1 text-[11px] font-bold text-slate-600 hover:underline"
                  >
                    Revisar inventario →
                  </button>
                </div>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-slate-900">Últimos Pedidos</h2>
                  <button
                    type="button"
                    onClick={() => setTab('orders')}
                    className="text-xs font-bold text-emerald-700 hover:underline"
                  >
                    Ver todos →
                  </button>
                </div>

                {orders.length === 0 ? (
                  <p className="mt-4 text-xs text-slate-500">Aún no hay pedidos registrados.</p>
                ) : (
                  <div className="mt-4 divide-y divide-slate-100">
                    {orders.slice(0, 6).map((o) => {
                      const isCodPendingCash =
                        (o.deliveryStatus === 'DELIVERED' || o.orderStatus === 'DELIVERED') &&
                        (o.payment?.paymentMethod === 'CASH_ON_DELIVERY' ||
                          o.payment?.paymentMethod === 'POS_ON_DELIVERY') &&
                        o.payment?.status === 'PENDING';

                      return (
                      <div
                        key={o.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
                      >
                        <div>
                          <span className="font-extrabold text-slate-900">{o.orderNumber}</span>
                          <span className="ml-2 text-slate-500">
                            {o.customerName} · {o.commune ?? 'Retiro'}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          {isCodPendingCash && (
                            <span className="rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-800">
                              Entregado • Dinero por rendir
                            </span>
                          )}
                          <Link
                            to={`/boleta/${o.orderNumber}`}
                            className="rounded-lg border border-slate-200 px-2.5 py-0.5 font-bold text-slate-600 hover:bg-slate-50"
                          >
                            Boleta
                          </Link>
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-bold text-slate-700">
                            {DELIVERY_STATUS_LABEL[o.deliveryStatus ?? 'PENDING']}
                          </span>
                          <span className="font-extrabold text-slate-900">
                            {formatClp(o.totalClp)}
                          </span>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: PEDIDOS Y REPARTO */}
          {tab === 'orders' && (
            <div className="mt-6">
              <AdminOrdersPanel
                orders={orders}
                drivers={drivers}
                isOperator={isOperator}
                onApproveTransfer={handleApproveTransfer}
                onRejectTransfer={handleRejectTransfer}
                onSettleCod={handleSettleCod}
                onStatusChange={handleStatusChange}
                onReload={loadAll}
                onError={(msg) => setError(msg)}
                onNotify={notify}
              />
            </div>
          )}

          {/* TAB 3: HOJA DE RUTA */}
          {tab === 'routes' && routes && (
            <div className="mt-6 space-y-6">
              <div className="no-print flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4">
                <div className="text-xs text-slate-600">
                  Mostrando despachos desde <strong>{routes.fromDate}</strong> hasta{' '}
                  <strong>{routes.toDate}</strong> · Total programados:{' '}
                  <strong>{routes.totalScheduledOrders}</strong>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                >
                  <Printer className="h-4 w-4" />
                  Imprimir hoja de ruta
                </button>
              </div>

              {routes.sheets.length === 0 ? (
                <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                  No hay despachos programados para el período consultado.
                </div>
              ) : (
                routes.sheets.map((sheet) => (
                  <div
                    key={sheet.deliveryDate}
                    className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-slate-100/80 px-6 py-4">
                      <div>
                        <h2 className="text-lg font-extrabold text-slate-900">
                          {sheet.dayLabelEs} ({sheet.deliveryDate})
                        </h2>
                        <p className="text-xs text-slate-600">
                          Ventana: {sheet.timeWindow} hrs · {sheet.totalOrders} paradas
                        </p>
                      </div>
                      <div className="flex gap-6 text-right text-xs">
                        <div>
                          <span className="block text-slate-500">Total despachado</span>
                          <span className="text-sm font-extrabold text-slate-900">
                            {formatClp(sheet.totalAmountClp)}
                          </span>
                        </div>
                        <div>
                          <span className="block text-amber-700">Por cobrar en ruta</span>
                          <span className="text-sm font-extrabold text-amber-700">
                            {formatClp(sheet.totalToCollectOnRouteClp)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {sheet.stops.map((stop, idx) => (
                        <div
                          key={stop.orderId}
                          className="flex flex-col justify-between gap-3 px-6 py-4 sm:flex-row sm:items-center"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-extrabold text-white">
                                {idx + 1}
                              </span>
                              <span className="text-sm font-extrabold text-slate-900">
                                {stop.commune} — {stop.shippingAddress}
                              </span>
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold">
                                {stop.orderNumber}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600">
                              <strong>{stop.customerName}</strong> · {stop.customerWhatsapp}
                            </p>
                            <p className="text-xs text-slate-500">{stop.itemsSummary.join(' | ')}</p>
                          </div>

                          <div className="flex items-center gap-3">
                            <div className="text-right text-xs">
                              <span className="block font-bold text-slate-900">
                                {PAYMENT_METHOD_LABEL[stop.paymentMethod]}
                              </span>
                              {stop.amountToCollectClp > 0 ? (
                                <span className="font-extrabold text-amber-700">
                                  Cobrar: {formatClp(stop.amountToCollectClp)}
                                </span>
                              ) : (
                                <span className="font-semibold text-emerald-700">
                                  {PAYMENT_STATUS_LABEL[stop.paymentStatus]}
                                </span>
                              )}
                            </div>
                            <a
                              href={`https://wa.me/${stop.customerWhatsapp.replace(/\D/g, '')}`}
                              target="_blank"
                              rel="noreferrer"
                              className="no-print rounded-xl bg-emerald-100 p-2 text-emerald-800 hover:bg-emerald-200"
                              title="Contactar cliente por WhatsApp"
                            >
                              <MessageCircle className="h-4 w-4" />
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 4: CATÁLOGO Y VARIANTES */}
          {tab === 'catalog' && (
            <div className="mt-6 grid gap-6 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-4">
                <form
                  onSubmit={handleCreateProduct}
                  className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
                    <Plus className="h-4 w-4 text-emerald-600" />
                    Nuevo Producto
                  </h2>
                  <input
                    required
                    placeholder="Nombre del producto"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                  />
                  <input
                    required
                    placeholder="Marca / Línea"
                    value={newBrand}
                    onChange={(e) => setNewBrand(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                  />
                  <textarea
                    rows={2}
                    placeholder="Descripción breve"
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                  />
                  <input
                    type="url"
                    placeholder="URL de imagen (opcional)"
                    value={newImageUrl}
                    onChange={(e) => setNewImageUrl(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                  />
                  {categories.length > 0 && (
                    <select
                      value={newCategoryId}
                      onChange={(e) => setNewCategoryId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                    >
                      <option value="">Sin categoría asignada</option>
                      {categories
                        .filter((c) => c.active)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            Categoría: {c.name}
                          </option>
                        ))}
                    </select>
                  )}
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={newPetType}
                      onChange={(e) => setNewPetType(e.target.value as PetType)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs"
                    >
                      <option value="DOG">Línea A</option>
                      <option value="CAT">Línea B</option>
                    </select>
                    <select
                      value={newLifeStage}
                      onChange={(e) => setNewLifeStage(e.target.value as LifeStage)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs"
                    >
                      <option value="PUPPY">Inicial</option>
                      <option value="ADULT">Estándar</option>
                      <option value="SENIOR">Especial</option>
                    </select>
                    <select
                      value={newFoodType}
                      onChange={(e) => setNewFoodType(e.target.value as FoodType)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs"
                    >
                      <option value="DRY">Estándar</option>
                      <option value="WET">Pack</option>
                      <option value="BARF">Mayorista</option>
                      <option value="SNACKS">Complemento</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      type="number"
                      step="0.1"
                      min="0.1"
                      placeholder="Formato (Kg)"
                      value={newWeight}
                      onChange={(e) => setNewWeight(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                    />
                    <input
                      required
                      type="number"
                      min="100"
                      placeholder="Precio CLP"
                      value={newPrice}
                      onChange={(e) => setNewPrice(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                    />
                    <input
                      required
                      type="number"
                      min="0"
                      placeholder="Stock"
                      value={newStock}
                      onChange={(e) => setNewStock(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                    />
                    <input
                      required
                      type="number"
                      min="0"
                      max="50"
                      placeholder="% Desc."
                      value={newDiscount}
                      onChange={(e) => setNewDiscount(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    Crear producto
                  </button>
                </form>

                {products.length > 0 && (
                  <form
                    onSubmit={handleAddVariant}
                    className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <h2 className="text-sm font-extrabold text-slate-900">
                      Agregar Formato (Kilo / Saco)
                    </h2>
                    <select
                      value={variantTargetProductId}
                      onChange={(e) => setVariantTargetProductId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        required
                        type="number"
                        step="0.1"
                        min="0.1"
                        placeholder="Kg (ej. 15)"
                        value={addVarWeight}
                        onChange={(e) => setAddVarWeight(e.target.value)}
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      />
                      <input
                        required
                        type="number"
                        min="100"
                        placeholder="Precio CLP"
                        value={addVarPrice}
                        onChange={(e) => setAddVarPrice(e.target.value)}
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      />
                      <input
                        required
                        type="number"
                        min="0"
                        placeholder="Stock"
                        value={addVarStock}
                        onChange={(e) => setAddVarStock(e.target.value)}
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      />
                      <input
                        required
                        type="number"
                        min="0"
                        max="50"
                        placeholder="% Oferta"
                        value={addVarDiscount}
                        onChange={(e) => setAddVarDiscount(e.target.value)}
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      Agregar formato / variante
                    </button>
                  </form>
                )}
              </div>

              <div className="space-y-3 lg:col-span-8">
                {products.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-extrabold text-slate-900">{p.name}</h3>
                          {p.categoryName && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                              {p.categoryName}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          {p.brand} · /{p.slug}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            p.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {p.active ? 'Activo' : 'Inactivo'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleOpenEditProduct(p)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                        >
                          <Pencil className="h-3 w-3" />
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleProductActive(p)}
                          className="rounded-xl border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                        >
                          {p.active ? 'Desactivar' : 'Activar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId((prev) => (prev === p.id ? null : p.id))}
                          className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-700 hover:bg-red-100"
                        >
                          <Trash2 className="h-3 w-3" />
                          Eliminar
                        </button>
                      </div>
                    </div>

                    {confirmDeleteId === p.id && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-900">
                        <span className="font-semibold">
                          ¿Eliminar "{p.name}"? Si ya registra ventas se archivará para conservar el historial.
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={deletingProductId === p.id}
                            onClick={() => void handleDeleteProduct(p)}
                            className="rounded-xl bg-red-600 px-3 py-1 text-[11px] font-extrabold text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            {deletingProductId === p.id ? 'Procesando...' : 'Confirmar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-xl border border-red-200 bg-white px-3 py-1 text-[11px] font-bold text-red-800"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="mt-4 space-y-2">
                      {p.variants.map((v) => {
                        const draft = variantDrafts[v.id] ?? {
                          priceClp: String(v.priceClp),
                          discountPercent: String(v.subscriptionDiscountPercent),
                          stock: String(v.stock),
                        };
                        return (
                          <div
                            key={v.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs"
                          >
                            <div className="min-w-[140px]">
                              <span className="font-extrabold text-slate-900">
                                {formatWeight(v.weightKg)}
                              </span>
                              <span className="ml-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                                {formatVariantTierLabel(v.weightKg)}
                              </span>
                              <p className="font-mono text-[10px] text-slate-400">{v.sku}</p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                                Precio:
                                <input
                                  type="number"
                                  min="100"
                                  value={draft.priceClp}
                                  onChange={(e) =>
                                    setVariantDrafts((prev) => ({
                                      ...prev,
                                      [v.id]: { ...draft, priceClp: e.target.value },
                                    }))
                                  }
                                  className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold"
                                />
                              </label>
                              <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                                Stock:
                                <input
                                  type="number"
                                  min="0"
                                  value={draft.stock}
                                  onChange={(e) =>
                                    setVariantDrafts((prev) => ({
                                      ...prev,
                                      [v.id]: { ...draft, stock: e.target.value },
                                    }))
                                  }
                                  className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold"
                                />
                              </label>
                              <button
                                type="button"
                                disabled={savingVariantId === v.id}
                                onClick={() => void handleUpdateVariant(v)}
                                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                              >
                                <Save className="h-3 w-3" />
                                Guardar
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: OFERTAS Y DESCUENTOS */}
          {tab === 'offers' && (
            <div className="mt-6 space-y-4">
              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
                <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
                  <Flame className="h-4 w-4 text-orange-500" />
                  Gestión de Ofertas, Packs Mayoristas y Descuentos por Volumen
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Configura el porcentaje de descuento (0% a 50%) o ajusta precios especiales directamente por presentación.
                </p>

                <div className="mt-4 divide-y divide-slate-100">
                  {products.flatMap((p) =>
                    p.variants.map((v) => {
                      const draft = variantDrafts[v.id] ?? {
                        priceClp: String(v.priceClp),
                        discountPercent: String(v.subscriptionDiscountPercent),
                        stock: String(v.stock),
                      };
                      const discountedPreview = Math.round(
                        Number(draft.priceClp) * (1 - Number(draft.discountPercent) / 100)
                      );
                      return (
                        <div
                          key={v.id}
                          className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-xs"
                        >
                          <div>
                            <p className="font-extrabold text-slate-900">
                              {p.name} · {formatWeight(v.weightKg)}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {formatVariantTierLabel(v.weightKg)} · SKU: {v.sku} · Precio oferta:{' '}
                              <strong className="text-emerald-700">
                                {formatClp(Number.isNaN(discountedPreview) ? 0 : discountedPreview)}
                              </strong>
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <label className="flex items-center gap-1 font-semibold text-slate-600">
                              Precio base:
                              <input
                                type="number"
                                min="100"
                                value={draft.priceClp}
                                onChange={(e) =>
                                  setVariantDrafts((prev) => ({
                                    ...prev,
                                    [v.id]: { ...draft, priceClp: e.target.value },
                                  }))
                                }
                                className="w-24 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 font-bold"
                              />
                            </label>
                            <label className="flex items-center gap-1 font-semibold text-slate-600">
                              Descuento (%):
                              <input
                                type="number"
                                min="0"
                                max="50"
                                value={draft.discountPercent}
                                onChange={(e) =>
                                  setVariantDrafts((prev) => ({
                                    ...prev,
                                    [v.id]: { ...draft, discountPercent: e.target.value },
                                  }))
                                }
                                className="w-16 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 font-bold"
                              />
                            </label>
                            <button
                              type="button"
                              disabled={savingVariantId === v.id}
                              onClick={() => void handleUpdateVariant(v)}
                              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              <Save className="h-3.5 w-3.5" />
                              Aplicar oferta
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: DATOS Y CONTACTO DE LA TIENDA */}
          {!isOperator && tab === 'categories' && (
            <AdminCategoriesTab
              categories={categories}
              onReload={loadAll}
              onError={setError}
              onNotify={notify}
            />
          )}

          {!isOperator && tab === 'coupons' && (
            <AdminCouponsTab
              coupons={coupons}
              onReload={loadAll}
              onError={setError}
              onNotify={notify}
            />
          )}

          {!isOperator && tab === 'users' && (
            <AdminUsersTab
              users={storeUsers}
              drivers={drivers}
              currentUserId={user.id}
              onReload={loadAll}
              onError={setError}
              onNotify={notify}
            />
          )}

          {/* TAB: DATOS Y CONTACTO DE LA TIENDA */}
          {!isOperator && tab === 'settings' && (
            <form
              onSubmit={handleSaveSettings}
              className="mt-6 max-w-3xl space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    Datos Públicos y Contacto de tu Tienda
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Los cambios se reflejan inmediatamente en tu vitrina pública y enlaces de WhatsApp.
                  </p>
                </div>
                <Link
                  to="/"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:border-slate-300 hover:bg-slate-100"
                >
                  <Eye className="h-3.5 w-3.5 text-slate-500" />
                  Abrir vista previa de vitrina
                </Link>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Nombre comercial *
                  </label>
                  <input
                    required
                    maxLength={120}
                    type="text"
                    value={settingsForm.name ?? ''}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({ ...prev, name: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    WhatsApp de Ventas (+569...)
                  </label>
                  <input
                    maxLength={30}
                    type="tel"
                    value={settingsForm.whatsappNumber ?? ''}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({
                        ...prev,
                        whatsappNumber: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Color Primario (#RRGGBB)
                  </label>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="color"
                      value={
                        HEX_COLOR_REGEX.test(settingsForm.primaryColor ?? '')
                          ? (settingsForm.primaryColor as string)
                          : '#4A6B5D'
                      }
                      onChange={(e) =>
                        setSettingsForm((prev) => ({
                          ...prev,
                          primaryColor: e.target.value,
                        }))
                      }
                      className="h-10 w-12 cursor-pointer rounded-xl border border-slate-200 p-1"
                    />
                    <input
                      type="text"
                      value={settingsForm.primaryColor ?? ''}
                      onChange={(e) =>
                        setSettingsForm((prev) => ({
                          ...prev,
                          primaryColor: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Tagline / Subtítulo encabezado
                  </label>
                  <input
                    maxLength={120}
                    type="text"
                    value={settingsForm.tagline ?? ''}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({ ...prev, tagline: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700">
                    Barra superior de anuncio
                  </label>
                  <input
                    maxLength={200}
                    type="text"
                    value={settingsForm.announcementBar ?? ''}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({
                        ...prev,
                        announcementBar: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700">
                    Título principal de portada
                  </label>
                  <input
                    maxLength={180}
                    type="text"
                    value={settingsForm.heroTitle ?? ''}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({ ...prev, heroTitle: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700">
                    Subtítulo de portada
                  </label>
                  <textarea
                    rows={2}
                    value={settingsForm.heroSubtitle ?? ''}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({
                        ...prev,
                        heroSubtitle: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">URL del Logo</label>
                  <input
                    type="url"
                    value={settingsForm.logoUrl ?? ''}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({ ...prev, logoUrl: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    URL Imagen Portada
                  </label>
                  <input
                    type="url"
                    value={settingsForm.heroImageUrl ?? ''}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({
                        ...prev,
                        heroImageUrl: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Días de despacho (etiqueta portada)
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    placeholder="Ej: Lun / Mié / Vie"
                    value={settingsForm.deliveryDaysLabel ?? ''}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({
                        ...prev,
                        deliveryDaysLabel: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <span className="block text-xs font-bold text-slate-700">
                    Días activos de reparto
                  </span>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {DELIVERY_WEEKDAYS.map((day) => {
                      const activeSet = new Set(
                        (settingsForm.deliveryDaysOfWeek ?? '1,3,5')
                          .split(',')
                          .map((s) => s.trim())
                      );
                      const checked = activeSet.has(day.code);
                      return (
                        <label
                          key={day.code}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                            checked
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-slate-50 text-slate-600'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleDeliveryDay(day.code)}
                            className="h-3.5 w-3.5 accent-emerald-600"
                          />
                          <span>{day.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700">
                    Datos bancarios para transferencia
                  </label>
                  <textarea
                    rows={4}
                    maxLength={2000}
                    placeholder={'Banco de Chile\nCuenta Corriente 00-123-45678-09\nTitular: Tu Tienda SpA\nRUT: 77.123.456-7\nCorreo: pagos@tutienda.cl'}
                    value={settingsForm.bankTransferInfo ?? ''}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({
                        ...prev,
                        bankTransferInfo: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-6 py-3 text-xs font-extrabold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {savingSettings ? 'Guardando cambios...' : 'Guardar datos de la tienda'}
              </button>
            </form>
          )}
        </>
      )}

      {/* Modal: Editar Producto */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">Editar Producto</h2>
                <p className="text-xs text-slate-500">/{editingProduct.slug}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditProduct} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700">Nombre *</label>
                <input
                  required
                  maxLength={180}
                  value={editProdName}
                  onChange={(e) => setEditProdName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">Marca / Línea *</label>
                  <input
                    required
                    maxLength={100}
                    value={editProdBrand}
                    onChange={(e) => setEditProdBrand(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">Categoría</label>
                  <select
                    value={editProdCategoryId}
                    onChange={(e) => setEditProdCategoryId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                  >
                    <option value="">Sin categoría</option>
                    {categories
                      .filter((c) => c.active)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">Descripción *</label>
                <textarea
                  required
                  rows={3}
                  value={editProdDescription}
                  onChange={(e) => setEditProdDescription(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">URL de imagen *</label>
                <input
                  required
                  type="url"
                  maxLength={500}
                  value={editProdImageUrl}
                  onChange={(e) => setEditProdImageUrl(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={editProdActive}
                  onChange={(e) => setEditProdActive(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Visible en catálogo público
              </label>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEditProduct}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-extrabold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingEditProduct ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
