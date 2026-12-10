import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  KeyRound,
  LogOut,
  MapPin,
  Package,
  Printer,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Truck,
  User as UserIcon,
} from 'lucide-react';
import { api, extractErrorMessage } from '../lib/api';
import {
  DELIVERY_STATUS_LABEL,
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  buildOrderTrackingPath,
  formatClp,
  formatWeight,
  isValidChileanWhatsapp,
} from '../lib/format';
import {
  CHILE_REGIONS,
  DEFAULT_REGION_NAME,
  findRegionByCommune,
  getCommunesForRegion,
} from '../data/chileLocations';
import { useAuthStore } from '../store/useAuthStore';
import { useCartStore } from '../store/useCartStore';
import type {
  ChangePasswordPayload,
  DeliveryDay,
  OrderResponse,
  Product,
  SubscriptionResponse,
  UpdateProfilePayload,
} from '../types/api';

type AccountTab = 'orders' | 'subscriptions' | 'profile' | 'security';

export function AccountPage() {
  const navigate = useNavigate();
  const { user, initialized, logout, refreshProfile } = useAuthStore();
  const addItem = useCartStore((s) => s.addItem);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);

  const [tab, setTab] = useState<AccountTab>('orders');
  const [orders, setOrders] = useState<OrderResponse[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionResponse[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [reorderingOrderId, setReorderingOrderId] = useState<string | null>(null);

  // Perfil y dirección
  const [fullName, setFullName] = useState('');
  const [phoneWhatsapp, setPhoneWhatsapp] = useState('+569');
  const [address, setAddress] = useState('');
  const [region, setRegion] = useState(DEFAULT_REGION_NAME);
  const [commune, setCommune] = useState('Providencia');
  const [savingProfile, setSavingProfile] = useState(false);
  const [confirmPauseSubId, setConfirmPauseSubId] = useState<string | null>(null);

  // Cambio de contraseña
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (!initialized || !user || user.role !== 'ROLE_CUSTOMER') return;
    setFullName(user.fullName);
    setPhoneWhatsapp(user.phoneWhatsapp);
    setAddress(user.address ?? '');
    const detectedRegion = findRegionByCommune(user.commune);
    setRegion(detectedRegion);
    setCommune(user.commune || getCommunesForRegion(detectedRegion)[0] || 'Providencia');

    Promise.all([
      api.get<OrderResponse[]>('/orders/my-orders'),
      api.get<SubscriptionResponse[]>('/subscriptions'),
    ])
      .then(([ordersRes, subsRes]) => {
        setOrders(ordersRes.data);
        setSubscriptions(subsRes.data);
      })
      .catch((err) =>
        setError(extractErrorMessage(err, 'No pudimos cargar tu historial de compras.'))
      );
  }, [initialized, user]);

  if (!initialized) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 text-center text-sm text-ink/60">
        Verificando sesión segura...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role === 'ROLE_ADMIN' || user.role === 'ROLE_OPERATOR') {
    return <Navigate to="/admin" replace />;
  }

  if (user.role === 'ROLE_SUPER_ADMIN') {
    return <Navigate to="/superadmin" replace />;
  }

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 4000);
  };

  const updateSubscription = async (
    id: string,
    payload: { preferredDeliveryDay?: DeliveryDay; active?: boolean }
  ) => {
    setError(null);
    try {
      const { data } = await api.patch<SubscriptionResponse>(`/subscriptions/${id}`, payload);
      setSubscriptions((prev) => prev.map((s) => (s.id === id ? data : s)));
      showToast('Suscripción actualizada.');
    } catch (err) {
      setError(extractErrorMessage(err, 'No se pudo actualizar la suscripción.'));
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isValidChileanWhatsapp(phoneWhatsapp)) {
      setError('El WhatsApp debe tener formato +569XXXXXXXX.');
      return;
    }

    setSavingProfile(true);
    try {
      const payload: UpdateProfilePayload = {
        fullName: fullName.trim(),
        phoneWhatsapp: phoneWhatsapp.trim(),
        address: address.trim() || undefined,
        commune,
      };
      await api.patch('/auth/profile', payload);
      await refreshProfile();
      showToast('Tus datos personales y dirección fueron actualizados.');
    } catch (err) {
      setError(extractErrorMessage(err, 'No pudimos guardar tus datos.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword !== confirmPassword) {
      setError('Las contraseñas nuevas no coinciden.');
      return;
    }

    setSavingPassword(true);
    try {
      const payload: ChangePasswordPayload = {
        currentPassword,
        newPassword,
      };
      const { data } = await api.patch<{ message: string }>('/auth/password', payload);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast(data.message || 'Contraseña actualizada correctamente.');
    } catch (err) {
      setError(extractErrorMessage(err, 'No se pudo cambiar la contraseña.'));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleOrderSubscriptionNow = async (sub: SubscriptionResponse) => {
    setError(null);
    try {
      const { data: catalog } = await api.get<Product[]>('/products');
      for (const product of catalog) {
        if (!product.active) continue;
        const variant = product.variants.find((v) => v.id === sub.variantId);
        if (variant) {
          if (variant.stock <= 0) {
            setError('Este formato no tiene stock disponible en este momento.');
            return;
          }
          addItem(product, variant, true, 1);
          setDrawerOpen(true);
          showToast(`Agregado al carrito con descuento de suscripción: ${sub.productName}`);
          return;
        }
      }
      setError('No encontramos el producto activo en el catálogo actual.');
    } catch (err) {
      setError(extractErrorMessage(err, 'No pudimos agregar la suscripción al carrito.'));
    }
  };
  const handleReorder = async (order: OrderResponse) => {
    setReorderingOrderId(order.id);
    setError(null);
    try {
      const { data: catalog } = await api.get<Product[]>('/products');
      const variantLookup = new Map<string, { product: Product; variant: Product['variants'][number] }>();
      for (const product of catalog) {
        if (!product.active) continue;
        for (const variant of product.variants) {
          variantLookup.set(variant.id, { product, variant });
        }
      }

      let addedCount = 0;
      let unavailableCount = 0;
      for (const item of order.items) {
        const match = variantLookup.get(item.variantId);
        if (!match || match.variant.stock <= 0) {
          unavailableCount++;
          continue;
        }
        addItem(
          match.product,
          match.variant,
          item.isSubscription,
          Math.min(match.variant.stock, item.quantity)
        );
        addedCount++;
      }

      if (addedCount === 0) {
        setError('Los productos de este pedido no tienen stock disponible en este momento.');
        return;
      }

      setDrawerOpen(true);
      showToast(
        unavailableCount > 0
          ? `Se agregaron ${addedCount} productos al carrito (${unavailableCount} sin stock disponible).`
          : `Productos del pedido ${order.orderNumber} agregados al carrito.`
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'No pudimos cargar el catálogo para repetir tu pedido.'));
    } finally {
      setReorderingOrderId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Cabecera Exclusiva Cliente */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-sage-200 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sage-100 text-sage-700">
            <UserIcon className="h-6 w-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-sage-600">
              Portal de Cliente
            </span>
            <h1 className="text-xl font-extrabold text-ink sm:text-2xl">
              Hola, {user.fullName}
            </h1>
            <p className="text-xs text-ink/65">
              {user.email} · {user.phoneWhatsapp}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/catalogo"
            className="inline-flex items-center gap-1.5 rounded-xl bg-sage-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-sage-600"
          >
            <ShoppingBag className="h-4 w-4" />
            Seguir comprando
          </Link>
          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate('/');
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-sage-200 px-4 py-2 text-xs font-bold text-ink hover:bg-oat"
          >
            <LogOut className="h-4 w-4" />
            Cerrar sesión
          </button>
        </div>
      </div>

      {/* Tabs de Portal Cliente */}
      <div className="mt-5 flex flex-wrap gap-2 rounded-2xl border border-sage-200 bg-white p-1.5 w-fit">
        {(
          [
            { id: 'orders', label: 'Mis Compras y Seguimiento', icon: Package },
            { id: 'subscriptions', label: `Suscripciones (${subscriptions.filter((s) => s.active).length})`, icon: RefreshCw },
            { id: 'profile', label: 'Datos y Dirección', icon: MapPin },
            { id: 'security', label: 'Cambiar Contraseña', icon: KeyRound },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === item.id
                ? 'bg-sage-500 text-white shadow-xs'
                : 'text-ink/75 hover:bg-oat'
            }`}
          >
            <item.icon className="h-4 w-4" />
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {toast && (
        <div className="mt-4 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-bold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {/* TAB 1 y TAB SUSCRIPCIONES */}
      {(tab === 'orders' || tab === 'subscriptions') && (
        <div className="mt-6 grid gap-8 lg:grid-cols-12">
          {tab === 'orders' && (
          <section className="space-y-4 lg:col-span-7">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink">
              <Package className="h-5 w-5 text-sage-600" />
              Historial de Compras ({orders.length})
            </h2>
            {orders.length === 0 ? (
              <div className="rounded-3xl border border-sage-200 bg-white p-8 text-center">
                <p className="text-sm font-bold text-ink">
                  Todavía no registras pedidos con esta cuenta.
                </p>
                <Link
                  to="/catalogo"
                  className="mt-4 inline-block rounded-xl bg-sage-500 px-4 py-2 text-xs font-bold text-white"
                >
                  Explorar catálogo
                </Link>
              </div>
            ) : (
              orders.map((order) => {
                const isDelivered =
                  order.orderStatus === 'DELIVERED' || order.deliveryStatus === 'DELIVERED';

                return (
                <div
                  key={order.id}
                  className="space-y-3 rounded-3xl border border-sage-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/checkout/confirmation/${order.orderNumber}`}
                          className="text-sm font-extrabold text-sage-600 hover:underline"
                        >
                          {order.orderNumber}
                        </Link>
                        {isDelivered ? (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                            Pedido Entregado
                          </span>
                        ) : (
                          <>
                            <span className="rounded-full bg-sage-100 px-2.5 py-0.5 text-[11px] font-bold text-sage-700">
                              {ORDER_STATUS_LABEL[order.orderStatus]}
                            </span>
                            <span className="rounded-full bg-terracotta-50 px-2.5 py-0.5 text-[11px] font-bold text-terracotta-600">
                              Despacho: {DELIVERY_STATUS_LABEL[order.deliveryStatus ?? 'PENDING']}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-ink/60">
                        Entrega: <strong>{order.scheduledDeliveryDate}</strong> (
                        {order.deliveryTimeWindow}) ·{' '}
                        {order.deliveryType === 'STORE_PICKUP'
                          ? 'Retiro en tienda'
                          : `${order.shippingAddress ?? ''}, ${order.commune ?? ''}`}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="block text-base font-extrabold text-ink">
                        {formatClp(order.totalClp)}
                      </span>
                      {order.discountClp > 0 && (
                        <span className="block text-[11px] font-bold text-emerald-700">
                          Desc. -{formatClp(order.discountClp)}
                          {order.couponCode ? ` (${order.couponCode})` : ''}
                        </span>
                      )}
                      {order.payment && (
                        <span className="inline-block rounded-full bg-sand px-2.5 py-0.5 text-[11px] font-bold text-ink">
                          {PAYMENT_STATUS_LABEL[order.payment.status]}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-oat px-3.5 py-2.5 text-xs text-ink/80">
                    {order.items
                      .map((i) => `${i.quantity}x ${i.productName} (${formatWeight(i.weightKg)})`)
                      .join(' · ')}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-3">
                      <Link
                        to={`/checkout/confirmation/${order.orderNumber}`}
                        className="text-xs font-bold text-ink/70 hover:text-sage-600 hover:underline"
                      >
                        Ver comprobante y detalle
                      </Link>
                      <Link
                        to={`/boleta/${order.orderNumber}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-sage-200 bg-oat px-2.5 py-1 text-xs font-bold text-ink hover:border-sage-400"
                      >
                        <Printer className="h-3.5 w-3.5 text-sage-600" />
                        Boleta
                      </Link>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={reorderingOrderId === order.id}
                        onClick={() => void handleReorder(order)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-sage-300 bg-oat px-3 py-1.5 text-xs font-bold text-ink transition hover:border-sage-500 hover:bg-sand disabled:opacity-60"
                      >
                        <RotateCcw className="h-3.5 w-3.5 text-sage-700" />
                        {reorderingOrderId === order.id ? 'Agregando...' : 'Volver a pedir'}
                      </button>
                      <Link
                        to={buildOrderTrackingPath(order.orderNumber, order.trackingToken)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-sage-500 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-sage-600"
                      >
                        <Truck className="h-3.5 w-3.5" />
                        {isDelivered ? 'Ver detalle de entrega' : 'Seguimiento en vivo →'}
                      </Link>
                    </div>
                  </div>
                </div>
                );
              })
            )}
          </section>

          )}

          <section className={tab === 'subscriptions' ? 'space-y-4 lg:col-span-12' : 'space-y-4 lg:col-span-5'}>
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink">
              <RefreshCw className="h-5 w-5 text-terracotta-500" />
              Mis Suscripciones Mensuales
            </h2>
            {subscriptions.length === 0 ? (
              <div className="rounded-3xl border border-sage-200 bg-white p-6 text-xs text-ink/65">
                Aún no tienes suscripciones activas. Activa la opción "Suscripción mensual" al agregar un producto al carrito.
              </div>
            ) : (
              subscriptions.map((sub) => (
                <div
                  key={sub.id}
                  className="rounded-3xl border border-sage-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-ink">{sub.productName}</h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        sub.active
                          ? 'bg-sage-100 text-sage-700'
                          : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {sub.active ? 'Activa' : 'Pausada'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-ink/65">
                    {formatWeight(sub.weightKg)} · {formatClp(sub.subscriptionPriceClp)} (-
                    {sub.discountPercent}%) · Próximo ciclo: {sub.nextBillingDate}
                  </p>

                  {!sub.active && (
                    <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
                      Suscripción pausada: no se generarán cobros ni despachos automáticos hasta reactivarla.
                    </p>
                  )}

                  {confirmPauseSubId === sub.id && sub.active && (
                    <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      <p className="font-bold">¿Pausar suscripción mensual?</p>
                      <p className="mt-0.5 text-[11px]">
                        Mientras esté pausada, no se generarán cobros ni despachos automáticos. Puedes reactivarla cuando quieras.
                      </p>
                      <div className="mt-2.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await updateSubscription(sub.id, { active: false });
                            setConfirmPauseSubId(null);
                          }}
                          className="rounded-xl bg-amber-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-amber-700"
                        >
                          Confirmar pausa
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmPauseSubId(null)}
                          className="rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-[11px] font-bold text-amber-900"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => void handleOrderSubscriptionNow(sub)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-terracotta-500 px-3 py-1.5 text-xs font-extrabold text-white transition hover:bg-terracotta-600"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                      Pedir entrega ahora
                    </button>
                    <select
                      value={sub.preferredDeliveryDay}
                      onChange={(e) =>
                        void updateSubscription(sub.id, {
                          preferredDeliveryDay: e.target.value as DeliveryDay,
                        })
                      }
                      className="rounded-xl border border-sage-200 bg-oat px-3 py-1.5 text-xs font-semibold"
                    >
                      <option value="MONDAY">Día preferido: Lunes</option>
                      <option value="WEDNESDAY">Día preferido: Miércoles</option>
                      <option value="FRIDAY">Día preferido: Viernes</option>
                    </select>

                    {sub.active ? (
                      <button
                        type="button"
                        onClick={() => setConfirmPauseSubId(sub.id)}
                        className="rounded-xl border border-sage-200 px-3 py-1.5 text-xs font-bold text-ink hover:border-amber-300 hover:bg-amber-50"
                      >
                        Pausar suscripción
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void updateSubscription(sub.id, { active: true })}
                        className="rounded-xl bg-sage-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-sage-600"
                      >
                        Reactivar suscripción
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {/* TAB 2: Datos Personales y Dirección */}
      {tab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="mt-6 max-w-xl space-y-4 rounded-3xl border border-sage-200 bg-white p-6 shadow-xs"
        >
          <h2 className="text-base font-extrabold text-ink">Datos Personales y Dirección de Entrega</h2>
          <div>
            <label className="block text-xs font-bold text-ink/75">Nombre completo</label>
            <input
              required
              type="text"
              maxLength={150}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3.5 py-2.5 text-sm focus:border-sage-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-ink/75">Correo electrónico</label>
            <input
              readOnly
              type="email"
              value={user.email}
              className="mt-1 w-full cursor-not-allowed rounded-xl border border-sage-200 bg-sand/70 px-3.5 py-2.5 text-sm text-ink/60"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-ink/75">WhatsApp (+569XXXXXXXX)</label>
            <input
              required
              type="tel"
              value={phoneWhatsapp}
              onChange={(e) => setPhoneWhatsapp(e.target.value)}
              className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3.5 py-2.5 text-sm focus:border-sage-500 focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-ink/75">Región</label>
              <select
                value={region}
                onChange={(e) => {
                  const nextRegion = e.target.value;
                  setRegion(nextRegion);
                  setCommune(getCommunesForRegion(nextRegion)[0] ?? '');
                }}
                className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2.5 text-sm font-semibold focus:border-sage-500 focus:outline-none"
              >
                {CHILE_REGIONS.map((r) => (
                  <option key={r.code} value={r.name}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-ink/75">Comuna</label>
              <select
                value={commune}
                onChange={(e) => setCommune(e.target.value)}
                className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3 py-2.5 text-sm font-semibold focus:border-sage-500 focus:outline-none"
              >
                {getCommunesForRegion(region).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-ink/75">Dirección habitual</label>
              <input
                type="text"
                maxLength={255}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Calle, número y depto"
                className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3.5 py-2.5 text-sm focus:border-sage-500 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="rounded-2xl bg-sage-500 px-6 py-3 text-xs font-extrabold text-white transition hover:bg-sage-600 disabled:opacity-60"
          >
            {savingProfile ? 'Guardando...' : 'Guardar mis datos'}
          </button>
        </form>
      )}

      {/* TAB 3: Cambio de Contraseña */}
      {tab === 'security' && (
        <form
          onSubmit={handleChangePassword}
          className="mt-6 max-w-lg space-y-4 rounded-3xl border border-sage-200 bg-white p-6 shadow-xs"
        >
          <h2 className="text-base font-extrabold text-ink">Cambiar Contraseña de Acceso</h2>

          <div>
            <label className="block text-xs font-bold text-ink/75">Contraseña actual</label>
            <input
              required
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3.5 py-2.5 text-sm focus:border-sage-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-ink/75">Nueva contraseña</label>
            <input
              required
              minLength={10}
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3.5 py-2.5 text-sm focus:border-sage-500 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-ink/60">
              Mínimo 10 caracteres, incluyendo mayúscula, minúscula, número y símbolo.
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-ink/75">Confirmar nueva contraseña</label>
            <input
              required
              minLength={10}
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3.5 py-2.5 text-sm focus:border-sage-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={savingPassword}
            className="rounded-2xl bg-sage-500 px-6 py-3 text-xs font-extrabold text-white transition hover:bg-sage-600 disabled:opacity-60"
          >
            {savingPassword ? 'Actualizando...' : 'Actualizar contraseña'}
          </button>
        </form>
      )}
    </div>
  );
}
