import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Lock,
  MessageCircle,
  PackageCheck,
  Phone,
  Truck,
  UserCheck,
} from 'lucide-react';
import { api, extractErrorMessage } from '../lib/api';
import {
  DELIVERY_STATUS_LABEL,
  DELIVERY_STATUS_STEPS,
  ORDER_STATUS_LABEL,
  buildOrderTrackingAbsoluteUrl,
  formatClp,
  formatWeight,
} from '../lib/format';
import { useAuthStore } from '../store/useAuthStore';
import { useTenantStore } from '../store/useTenantStore';
import type { PublicOrderTrackingResponse } from '../types/api';

export function OrderTrackingPage() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token')?.trim() || '';
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);
  const storeName = useTenantStore((s) => s.name) || 'Tienda Online';
  const isCustomer = user?.role === 'ROLE_CUSTOMER';
  const [tracking, setTracking] = useState<PublicOrderTrackingResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const missingCredentials = initialized && !token && !user;

  useEffect(() => {
    if (!orderNumber || !initialized) return;
    if (!token && !user) {
      setLoading(false);
      setError(null);
      setTracking(null);
      return;
    }

    setLoading(true);
    api
      .get<PublicOrderTrackingResponse>(`/orders/track/${encodeURIComponent(orderNumber)}`, {
        params: token ? { token } : undefined,
      })
      .then((res) => {
        setTracking(res.data);
        setError(null);
      })
      .catch((err) => {
        setError(extractErrorMessage(err, 'No pudimos encontrar el seguimiento de este pedido.'));
      })
      .finally(() => setLoading(false));
  }, [orderNumber, token, user, initialized]);

  if (!initialized || loading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center text-sm text-ink/60">
        Consultando estado de despacho en tiempo real...
      </div>
    );
  }

  const loginRedirectUrl = `/login?redirect=${encodeURIComponent(
    `/seguimiento/${orderNumber ?? ''}`
  )}`;

  if (missingCredentials || error || !tracking) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <div className="rounded-3xl border border-sage-200 bg-white p-8 shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sage-50 text-sage-700">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-extrabold text-ink">
            {missingCredentials
              ? 'Seguimiento protegido por privacidad'
              : 'No se pudo cargar el seguimiento'}
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-ink/70">
            {missingCredentials
              ? 'Para proteger tus datos y los del repartidor, accede usando el enlace con token enviado tras tu compra o inicia sesión en tu cuenta.'
              : error ?? 'Pedido no encontrado o enlace de seguimiento inválido.'}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {!user && (
              <Link
                to={loginRedirectUrl}
                className="rounded-2xl bg-sage-500 px-5 py-2.5 text-xs font-extrabold text-white transition hover:bg-sage-600"
              >
                Iniciar sesión para ver mi pedido
              </Link>
            )}
            <Link
              to={isCustomer ? '/account' : '/'}
              className="rounded-2xl border border-sage-200 px-5 py-2.5 text-xs font-bold text-ink hover:bg-oat"
            >
              {isCustomer ? 'Volver a Mis Pedidos' : 'Volver a la tienda'}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const activeIdx = DELIVERY_STATUS_STEPS.findIndex(
    (step) => step.key === tracking.deliveryStatus
  );
  const isDelivered =
    tracking.orderStatus === 'DELIVERED' || tracking.deliveryStatus === 'DELIVERED';

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="rounded-3xl border border-sage-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span
              className={`text-xs font-bold uppercase tracking-wider ${
                isDelivered
                  ? 'inline-block rounded-full bg-emerald-50 px-3 py-1 text-emerald-700'
                  : 'text-sage-600'
              }`}
            >
              {isDelivered
                ? 'RESUMEN DE ENTREGA COMPLETADA'
                : 'Seguimiento Público de Despacho'}
            </span>
            <h1 className="mt-1 text-2xl font-extrabold text-ink">
              Pedido {tracking.orderNumber}
            </h1>
            <p className="mt-1 text-xs text-ink/70">
              Fecha programada: <strong>{tracking.scheduledDeliveryDate}</strong> (
              {tracking.deliveryTimeWindow}) ·{' '}
              {tracking.commune ?? 'Retiro en tienda'}
            </p>
          </div>
          <span className="rounded-full bg-sage-100 px-3.5 py-1.5 text-xs font-extrabold text-sage-700">
            {DELIVERY_STATUS_LABEL[tracking.deliveryStatus]}
          </span>
        </div>

        {/* Barra de progreso 4 pasos */}
        <div className="mt-8 grid gap-3 sm:grid-cols-4">
          {DELIVERY_STATUS_STEPS.map((step, idx) => {
            const reached = activeIdx >= idx;
            return (
              <div
                key={step.key}
                className={`rounded-2xl border p-3.5 transition ${
                  reached
                    ? 'border-sage-500 bg-sage-50 text-sage-800'
                    : 'border-sage-200 bg-oat/70 text-ink/50'
                }`}
              >
                <div className="flex items-center gap-2">
                  {idx === 0 && <Clock className="h-4 w-4" />}
                  {idx === 1 && <PackageCheck className="h-4 w-4" />}
                  {idx === 2 && <Truck className="h-4 w-4" />}
                  {idx === 3 && <CheckCircle2 className="h-4 w-4" />}
                  <span className="text-xs font-extrabold">{step.label}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Datos del repartidor */}
        {(tracking.driverName || tracking.driverPhone || tracking.deliveryNotes) && (
          <div className="mt-6 rounded-2xl border border-sage-200 bg-oat p-4">
            <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-sage-700">
              <UserCheck className="h-4 w-4" />
              Información del Repartidor Asignado
            </h2>
            <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-ink">
              {tracking.driverName && (
                <span>
                  <strong>Repartidor:</strong> {tracking.driverName}
                </span>
              )}
              {tracking.driverPhone && (
                <a
                  href={`https://wa.me/${tracking.driverPhone.replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-sage-700 hover:underline"
                >
                  <Phone className="h-3.5 w-3.5" />
                  {tracking.driverPhone}
                </a>
              )}
            </div>
            {tracking.deliveryNotes && (
              <p className="mt-2 text-xs text-ink/75">
                <strong>Notas de ruta:</strong> {tracking.deliveryNotes}
              </p>
            )}
          </div>
        )}

        {/* Resumen de ítems */}
        <div className="mt-6 border-t border-sage-100 pt-5">
          <div className="flex items-center justify-between text-xs text-ink/60">
            <span>Estado general de orden: {ORDER_STATUS_LABEL[tracking.orderStatus]}</span>
            <span className="font-bold text-ink">Total: {formatClp(tracking.totalClp)}</span>
          </div>
          <div className="mt-3 divide-y divide-sage-100">
            {tracking.items.map((item) => (
              <div key={item.id} className="flex justify-between py-2.5 text-sm">
                <span>
                  <strong>
                    {item.quantity}x {item.productName}
                  </strong>{' '}
                  <span className="text-xs text-ink/60">({formatWeight(item.weightKg)})</span>
                </span>
                <span className="font-bold text-ink">{formatClp(item.lineTotalClp)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {token && (
            <a
              href={`https://wa.me/?text=${encodeURIComponent(
                `Sigue el estado de mi pedido ${tracking.orderNumber} en ${storeName}: ${buildOrderTrackingAbsoluteUrl(
                  tracking.orderNumber,
                  token
                )}`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-2xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white transition hover:bg-emerald-700"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Compartir seguimiento por WhatsApp
            </a>
          )}
          <Link
            to={isCustomer ? '/account' : '/'}
            className="rounded-2xl border border-sage-200 px-5 py-2.5 text-xs font-bold text-ink hover:bg-oat"
          >
            {isCustomer ? 'Volver a Mis Pedidos' : 'Volver al catálogo'}
          </Link>
        </div>
      </div>
    </div>
  );
}
