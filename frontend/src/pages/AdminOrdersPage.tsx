import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  CheckCircle,
  Lock,
  MessageCircle,
  PackageCheck,
  Save,
  Truck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { api, extractErrorMessage } from '../lib/api';
import {
  DELIVERY_STATUS_LABEL,
  DELIVERY_STATUS_STEPS,
  ORDER_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
  buildDriverRouteWhatsappUrl,
  formatClp,
  formatWeight,
} from '../lib/format';
import { useAuthStore } from '../store/useAuthStore';
import { useTenantStore } from '../store/useTenantStore';
import { AdminLayout } from '../components/AdminLayout';
import type {
  DeliveryStatus,
  OrderResponse,
  OrderStatus,
  StoreDriver,
  UpdateOrderDeliveryPayload,
} from '../types/api';

interface DriverDraft {
  deliveryStatus: DeliveryStatus;
  driverName: string;
  driverPhone: string;
  deliveryNotes: string;
}

interface AdminOrdersPanelProps {
  orders: OrderResponse[];
  drivers?: StoreDriver[];
  isOperator?: boolean;
  onApproveTransfer: (orderId: string) => Promise<void>;
  onRejectTransfer: (orderId: string) => Promise<void>;
  onSettleCod: (orderId: string) => Promise<void>;
  onStatusChange: (orderId: string, orderStatus: OrderStatus) => Promise<void>;
  onReload: () => Promise<void>;
  onError: (msg: string) => void;
  onNotify: (msg: string) => void;
}

const NEXT_DELIVERY_STATUS: Partial<Record<DeliveryStatus, DeliveryStatus>> = {
  PENDING: 'PREPARING',
  PREPARING: 'OUT_FOR_DELIVERY',
  OUT_FOR_DELIVERY: 'DELIVERED',
};

const ORDER_STATUS_RANK: Record<OrderStatus, number> = {
  CREATED: 0,
  CONFIRMED: 1,
  PREPARING: 2,
  OUT_FOR_DELIVERY: 3,
  DELIVERED: 4,
  CANCELLED: 5,
};

export function AdminOrdersPanel({
  orders,
  drivers = [],
  isOperator = false,
  onApproveTransfer,
  onRejectTransfer,
  onSettleCod,
  onStatusChange,
  onReload,
  onError,
  onNotify,
}: AdminOrdersPanelProps) {
  const [drafts, setDrafts] = useState<Record<string, DriverDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [settlingCodId, setSettlingCodId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [orderQuery, setOrderQuery] = useState('');

  useEffect(() => {
    setDrafts((prev) => {
      const next: Record<string, DriverDraft> = { ...prev };
      for (const order of orders) {
        if (!next[order.id]) {
          next[order.id] = {
            deliveryStatus: order.deliveryStatus ?? 'PENDING',
            driverName: order.driverName ?? '',
            driverPhone: order.driverPhone ?? '',
            deliveryNotes: order.deliveryNotes ?? '',
          };
        }
      }
      return next;
    });
  }, [orders]);

  const getDraft = (order: OrderResponse): DriverDraft =>
    drafts[order.id] ?? {
      deliveryStatus: order.deliveryStatus ?? 'PENDING',
      driverName: order.driverName ?? '',
      driverPhone: order.driverPhone ?? '',
      deliveryNotes: order.deliveryNotes ?? '',
    };

  const updateDraft = (orderId: string, patch: Partial<DriverDraft>, base: DriverDraft) => {
    setDrafts((prev) => ({
      ...prev,
      [orderId]: { ...base, ...patch },
    }));
  };

  const saveDelivery = async (order: OrderResponse, overrideStatus?: DeliveryStatus) => {
    const draft = getDraft(order);
    const targetStatus = overrideStatus ?? draft.deliveryStatus;
    if (
      (targetStatus === 'OUT_FOR_DELIVERY' || targetStatus === 'DELIVERED') &&
      (!draft.driverName.trim() || !draft.driverPhone.trim())
    ) {
      onError('Debes seleccionar o ingresar un repartidor (nombre y WhatsApp) antes de pasar a En Ruta o Entregado.');
      return;
    }

    const payload: UpdateOrderDeliveryPayload = {
      deliveryStatus: targetStatus,
      driverName: draft.driverName.trim(),
      driverPhone: draft.driverPhone.trim(),
      deliveryNotes: draft.deliveryNotes.trim(),
    };

    setSavingId(order.id);
    try {
      await api.patch<OrderResponse>(`/admin/orders/${order.id}/delivery`, payload);
      updateDraft(order.id, { deliveryStatus: payload.deliveryStatus }, draft);
      onNotify(
        `Despacho de ${order.orderNumber} actualizado a "${DELIVERY_STATUS_LABEL[payload.deliveryStatus]}".`
      );
      await onReload();
    } catch (err) {
      onError(extractErrorMessage(err, 'No se pudo actualizar el despacho.'));
    } finally {
      setSavingId(null);
    }
  };

  if (orders.length === 0) {
    return (
      <div className="rounded-3xl border border-sage-200 bg-white p-10 text-center text-sm text-ink/60">
        No hay pedidos registrados todavía.
      </div>
    );
  }

  const normalizedQuery = orderQuery.trim().toLowerCase();
  const visibleOrders = orders.filter((order) => {
    const matchesStatus = statusFilter === 'ALL' || order.orderStatus === statusFilter;
    const matchesQuery =
      !normalizedQuery ||
      order.orderNumber.toLowerCase().includes(normalizedQuery) ||
      order.customerName.toLowerCase().includes(normalizedQuery) ||
      (order.commune ?? '').toLowerCase().includes(normalizedQuery);
    return matchesStatus && matchesQuery;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-sage-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'CREATED', 'CONFIRMED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'] as const).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-xl px-3 py-1.5 text-[11px] font-bold transition ${
                  statusFilter === st
                    ? 'bg-slate-900 text-white'
                    : 'border border-sage-200 bg-oat text-ink/75 hover:bg-sand'
                }`}
              >
                {st === 'ALL' ? `Todas (${orders.length})` : ORDER_STATUS_LABEL[st]}
              </button>
            )
          )}
        </div>
        <input
          type="text"
          value={orderQuery}
          onChange={(e) => setOrderQuery(e.target.value)}
          placeholder="Buscar orden, cliente o comuna..."
          className="w-full rounded-xl border border-sage-200 bg-oat px-3.5 py-2 text-xs text-ink sm:w-64 focus:border-sage-500 focus:outline-none"
        />
      </div>

      {visibleOrders.length === 0 ? (
        <div className="rounded-3xl border border-sage-200 bg-white p-8 text-center text-xs text-ink/65">
          No hay pedidos que coincidan con el filtro seleccionado.
        </div>
      ) : (
        visibleOrders.map((order) => {
        const draft = getDraft(order);
        const awaitingTransfer =
          order.payment?.paymentMethod === 'BANK_TRANSFER' &&
          order.payment?.status === 'AWAITING_VERIFICATION';
        const isCodPendingCash =
          (order.deliveryStatus === 'DELIVERED' || order.orderStatus === 'DELIVERED') &&
          (order.payment?.paymentMethod === 'CASH_ON_DELIVERY' ||
            order.payment?.paymentMethod === 'POS_ON_DELIVERY') &&
          order.payment?.status === 'PENDING';
        const isOrderLocked =
          order.orderStatus === 'DELIVERED' ||
          order.deliveryStatus === 'DELIVERED' ||
          ((order.payment?.paymentMethod === 'CASH_ON_DELIVERY' ||
            order.payment?.paymentMethod === 'POS_ON_DELIVERY') &&
            order.payment?.status === 'APPROVED');
        const activeDrivers = drivers.filter((d) => d.active);
        const missingDriverForRoute = !draft.driverName.trim() || !draft.driverPhone.trim();
        const isHomeDelivery = order.deliveryType !== 'STORE_PICKUP';
        const currentStepIdx = DELIVERY_STATUS_STEPS.findIndex(
          (step) => step.key === (order.deliveryStatus ?? 'PENDING')
        );
        const cancellationLocked =
          order.payment?.status === 'APPROVED' ||
          order.orderStatus === 'PREPARING' ||
          order.orderStatus === 'OUT_FOR_DELIVERY' ||
          order.orderStatus === 'DELIVERED';
        const nextStatus = NEXT_DELIVERY_STATUS[draft.deliveryStatus];
        const previewOrder: OrderResponse = {
          ...order,
          deliveryStatus: draft.deliveryStatus,
          driverName: draft.driverName,
          driverPhone: draft.driverPhone,
          deliveryNotes: draft.deliveryNotes,
        };
        const whatsappRouteUrl = buildDriverRouteWhatsappUrl(previewOrder);
        const isSaving = savingId === order.id;

        return (
          <div
            key={order.id}
            className="space-y-4 rounded-3xl border border-sage-200 bg-white p-5 shadow-xs"
          >
            {/* Cabecera orden */}
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-extrabold text-ink">{order.orderNumber}</span>
                  <span className="rounded-full bg-sage-100 px-2.5 py-0.5 text-[11px] font-bold text-sage-700">
                    {ORDER_STATUS_LABEL[order.orderStatus]}
                  </span>
                  <span className="rounded-full bg-terracotta-50 px-2.5 py-0.5 text-[11px] font-bold text-terracotta-600">
                    Despacho: {DELIVERY_STATUS_LABEL[order.deliveryStatus ?? 'PENDING']}
                  </span>
                  {order.payment && (
                    <span className="rounded-full bg-sand px-2.5 py-0.5 text-[11px] font-bold text-ink">
                      {PAYMENT_METHOD_LABEL[order.payment.paymentMethod]} ·{' '}
                      {PAYMENT_STATUS_LABEL[order.payment.status]}
                    </span>
                  )}
                  {isCodPendingCash && (
                    <span className="rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-800">
                      Entregado • Dinero por rendir
                    </span>
                  )}
                </div>
                <p className="text-xs text-ink/75">
                  <strong>{order.customerName}</strong> ({order.customerWhatsapp} ·{' '}
                  {order.customerEmail}) · Entrega: <strong>{order.scheduledDeliveryDate}</strong>{' '}
                  ·{' '}
                  {order.deliveryType === 'STORE_PICKUP'
                    ? 'Retiro en tienda'
                    : `${order.shippingAddress ?? ''}, ${order.commune ?? ''}`}
                </p>
                <p className="text-xs text-ink/65">
                  {order.items
                    .map((i) => `${i.quantity}x ${i.productName} (${formatWeight(i.weightKg)})`)
                    .join(' · ')}
                </p>
                {order.payment?.transferReceiptUrl && (
                  <p className="text-xs font-semibold text-terracotta-600">
                    Comprobante: {order.payment.transferReceiptUrl}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <span className="mr-1 text-base font-extrabold text-ink">
                  {formatClp(order.totalClp)}
                </span>

                <Link
                  to={`/boleta/${order.orderNumber}`}
                  className="inline-flex items-center gap-1 rounded-xl border border-sage-200 bg-oat px-3 py-2 text-xs font-bold text-ink hover:border-sage-400"
                >
                  Boleta
                </Link>

                {!isOperator && isCodPendingCash && (
                  <button
                    type="button"
                    disabled={settlingCodId === order.id}
                    onClick={async () => {
                      setSettlingCodId(order.id);
                      try {
                        await onSettleCod(order.id);
                      } finally {
                        setSettlingCodId(null);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-3 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
                  >
                    <CheckCircle className="h-3.5 w-3.5" />
                    {settlingCodId === order.id ? 'Confirmando...' : 'Confirmar Dinero Recibido'}
                  </button>
                )}

                {!isOperator && awaitingTransfer && (
                  <>
                    <button
                      type="button"
                      onClick={() => void onApproveTransfer(order.id)}
                      className="inline-flex items-center gap-1 rounded-xl bg-sage-500 px-3 py-2 text-xs font-bold text-white hover:bg-sage-600"
                    >
                      <CheckCircle className="h-3.5 w-3.5" />
                      Aprobar
                    </button>
                    <button
                      type="button"
                      onClick={() => void onRejectTransfer(order.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Rechazar
                    </button>
                  </>
                )}

                {!isOperator && (
                  <select
                    value={order.orderStatus}
                    disabled={isOrderLocked}
                    title={isOrderLocked ? 'Orden entregada/liquidada bloqueada para cambios' : undefined}
                    onChange={(e) => void onStatusChange(order.id, e.target.value as OrderStatus)}
                    className="rounded-xl border border-sage-200 bg-oat px-3 py-2 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {Object.entries(ORDER_STATUS_LABEL).map(([val, label]) => {
                      const statusKey = val as OrderStatus;
                      const isBackward =
                        statusKey !== 'CANCELLED' &&
                        ORDER_STATUS_RANK[statusKey] < ORDER_STATUS_RANK[order.orderStatus];
                      const isBlockedDelivery = statusKey === 'DELIVERED' && isHomeDelivery;
                      const isDisabled =
                        (statusKey === 'CANCELLED' && cancellationLocked) ||
                        isBackward ||
                        isBlockedDelivery;
                      return (
                        <option key={val} value={val} disabled={isDisabled}>
                          {statusKey === 'CANCELLED' && cancellationLocked
                            ? `${label} (Bloqueado)`
                            : isBlockedDelivery
                            ? `${label} (Confirma repartidor)`
                            : label}
                        </option>
                      );
                    })}
                  </select>
                )}
              </div>
            </div>

            {/* Flujo 4 etapas + Repartidor + WhatsApp Ruta */}
            <div className="rounded-2xl border border-sage-100 bg-oat/70 p-4">
              {isOrderLocked && (
                <div className="mb-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-extrabold text-emerald-800">
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  <span>Despacho finalizado (bloqueado): la orden entregada no permite retroceder estados ni editar ruta.</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {DELIVERY_STATUS_STEPS.map((step, idx) => {
                    const active = draft.deliveryStatus === step.key;
                    const isPastStep = idx < currentStepIdx;
                    const isRestrictedDelivered = step.key === 'DELIVERED' && isHomeDelivery;
                    return (
                      <button
                        key={step.key}
                        type="button"
                        disabled={isOrderLocked || isPastStep || isRestrictedDelivered}
                        title={
                          isRestrictedDelivered
                            ? 'En pedidos a domicilio solo confirma entrega el repartidor en ruta'
                            : isPastStep
                            ? 'No se puede retroceder a un estado anterior'
                            : undefined
                        }
                        onClick={() =>
                          updateDraft(order.id, { deliveryStatus: step.key }, draft)
                        }
                        className={`rounded-xl px-3 py-1.5 text-[11px] font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                          active
                            ? 'bg-sage-500 text-white shadow-xs'
                            : 'border border-sage-200 bg-white text-ink/70 hover:border-sage-400'
                        }`}
                      >
                        {step.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!isOrderLocked &&
                    nextStatus &&
                    (nextStatus === 'DELIVERED' && isHomeDelivery ? (
                      <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800">
                        Confirma el repartidor en ruta
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={
                          isSaving ||
                          ((nextStatus === 'OUT_FOR_DELIVERY' || nextStatus === 'DELIVERED') &&
                            missingDriverForRoute)
                        }
                        title={
                          (nextStatus === 'OUT_FOR_DELIVERY' || nextStatus === 'DELIVERED') &&
                          missingDriverForRoute
                            ? 'Asigna un repartidor (nombre y WhatsApp) antes de avanzar'
                            : undefined
                        }
                        onClick={() => void saveDelivery(order, nextStatus)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-terracotta-500 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-terracotta-600 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <PackageCheck className="h-3.5 w-3.5" />
                        Avanzar a {DELIVERY_STATUS_LABEL[nextStatus]}
                      </button>
                    ))}

                  <a
                    href={whatsappRouteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-700"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Enviar ruta por WhatsApp
                  </a>
                </div>
              </div>

              <div className="mt-3 grid gap-2.5 sm:grid-cols-12">
                {activeDrivers.length > 0 && (
                  <div className="sm:col-span-3">
                    <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-ink/65">
                      <UserCheck className="h-3 w-3" />
                      Repartidor registrado
                    </label>
                    <select
                      disabled={isOrderLocked}
                      value={
                        activeDrivers.find(
                          (d) => d.name === draft.driverName && d.phone === draft.driverPhone
                        )?.id ?? ''
                      }
                      onChange={(e) => {
                        const selected = activeDrivers.find((d) => d.id === e.target.value);
                        if (selected) {
                          updateDraft(
                            order.id,
                            { driverName: selected.name, driverPhone: selected.phone },
                            draft
                          );
                        }
                      }}
                      className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs font-semibold focus:border-sage-500 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-60"
                    >
                      <option value="">Seleccionar repartidor...</option>
                      {activeDrivers.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.phone})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className={activeDrivers.length > 0 ? 'sm:col-span-2' : 'sm:col-span-3'}>
                  <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-ink/65">
                    <UserCheck className="h-3 w-3" />
                    Nombre repartidor
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    disabled={isOrderLocked}
                    value={draft.driverName}
                    onChange={(e) =>
                      updateDraft(order.id, { driverName: e.target.value }, draft)
                    }
                    placeholder="Nombre del repartidor"
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs focus:border-sage-500 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-60"
                  />
                </div>

                <div className={activeDrivers.length > 0 ? 'sm:col-span-2' : 'sm:col-span-3'}>
                  <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-ink/65">
                    <Truck className="h-3 w-3" />
                    WhatsApp Repartidor
                  </label>
                  <input
                    type="tel"
                    maxLength={30}
                    disabled={isOrderLocked}
                    value={draft.driverPhone}
                    onChange={(e) =>
                      updateDraft(order.id, { driverPhone: e.target.value }, draft)
                    }
                    placeholder="+569..."
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs focus:border-sage-500 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-60"
                  />
                </div>

                <div className={activeDrivers.length > 0 ? 'sm:col-span-3' : 'sm:col-span-4'}>
                  <label className="mb-1 block text-[11px] font-bold text-ink/65">
                    Notas de entrega
                  </label>
                  <input
                    type="text"
                    maxLength={1000}
                    disabled={isOrderLocked}
                    value={draft.deliveryNotes}
                    onChange={(e) =>
                      updateDraft(order.id, { deliveryNotes: e.target.value }, draft)
                    }
                    placeholder="Ej: Conserjería, timbre 4B..."
                    className="w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs focus:border-sage-500 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-60"
                  />
                </div>

                <div className="flex items-end sm:col-span-2">
                  <button
                    type="button"
                    disabled={isSaving || isOrderLocked}
                    onClick={() => void saveDelivery(order)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-sage-500 px-3 py-2 text-xs font-bold text-white transition hover:bg-sage-600 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {isOrderLocked ? 'Bloqueado' : isSaving ? 'Guardando...' : 'Guardar ruta'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
        })
      )}
    </div>
  );
}

export function AdminOrdersPage() {
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);
  const allowClientAdmin = useTenantStore((s) => s.allowClientAdmin);
  const storeName = useTenantStore((s) => s.name);

  const [orders, setOrders] = useState<OrderResponse[]>([]);
  const [drivers, setDrivers] = useState<StoreDriver[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const [ordersRes, driversRes] = await Promise.all([
        api.get<OrderResponse[]>('/admin/orders'),
        api.get<StoreDriver[]>('/admin/drivers'),
      ]);
      setOrders(ordersRes.data);
      setDrivers(driversRes.data);
      setError(null);
    } catch (err) {
      setError(extractErrorMessage(err, 'No se pudieron cargar los pedidos.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (
      initialized &&
      (user?.role === 'ROLE_ADMIN' || user?.role === 'ROLE_OPERATOR') &&
      allowClientAdmin
    ) {
      void loadOrders();
    }
  }, [initialized, user?.role, allowClientAdmin, loadOrders]);

  if (!initialized) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-ink/60">
        Verificando permisos de tienda...
      </div>
    );
  }

  if (!user || (user.role !== 'ROLE_ADMIN' && user.role !== 'ROLE_OPERATOR')) {
    return <Navigate to="/login" replace />;
  }

  if (!allowClientAdmin) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-amber-200 bg-white p-8 shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-xl font-extrabold text-ink">Plan Web Administrada</h1>
          <p className="mt-2 text-sm text-ink/70">
            La tienda <strong>{storeName || 'actual'}</strong> opera bajo la modalidad{' '}
            <strong>Web Administrada por FodTech</strong>. La autogestión en{' '}
            <code>/admin</code> está deshabilitada para este plan.
          </p>
          <Link
            to="/"
            className="mt-6 inline-block rounded-2xl bg-sage-500 px-6 py-3 text-sm font-bold text-white"
          >
            Volver a la tienda
          </Link>
        </div>
      </div>
    );
  }

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  return (
    <AdminLayout>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Gestión de Pedidos y Repartidores
          </h1>
          <p className="text-xs text-slate-500">
            Flujo de entrega, asignación de conductor y envío de hoja de ruta por WhatsApp.
          </p>
        </div>
        <Link
          to="/admin"
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:border-slate-300"
        >
          Volver al Panel Admin
        </Link>
      </div>

      {toast && (
        <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-800">
          {toast}
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs font-bold text-red-700">
          {error}
        </div>
      )}

      {loading && orders.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Cargando pedidos...
        </div>
      ) : (
        <AdminOrdersPanel
          orders={orders}
          drivers={drivers}
          isOperator={user.role === 'ROLE_OPERATOR'}
          onApproveTransfer={async (orderId) => {
            await api.post(`/admin/orders/${orderId}/approve-transfer`);
            notify('Transferencia aprobada y stock descontado.');
            await loadOrders();
          }}
          onRejectTransfer={async (orderId) => {
            await api.post(`/admin/orders/${orderId}/reject-transfer`);
            notify('Transferencia rechazada y orden anulada.');
            await loadOrders();
          }}
          onSettleCod={async (orderId) => {
            try {
              await api.post(`/admin/orders/${orderId}/settle-cod`);
              notify('Rendición de dinero contra entrega confirmada en caja.');
              await loadOrders();
            } catch (err) {
              setError(extractErrorMessage(err, 'No se pudo confirmar la rendición contra entrega.'));
            }
          }}
          onStatusChange={async (orderId, orderStatus) => {
            await api.patch(`/admin/orders/${orderId}/status`, { orderStatus });
            notify('Estado de orden actualizado.');
            await loadOrders();
          }}
          onReload={loadOrders}
          onError={(msg) => setError(msg)}
          onNotify={notify}
        />
      )}
    </AdminLayout>
  );
}
