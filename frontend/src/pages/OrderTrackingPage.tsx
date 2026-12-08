import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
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
  formatClp,
  formatWeight,
} from '../lib/format';
import { useAuthStore } from '../store/useAuthStore';
import type { PublicOrderTrackingResponse } from '../types/api';

export function OrderTrackingPage() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const user = useAuthStore((s) => s.user);
  const isCustomer = user?.role === 'ROLE_CUSTOMER';
  const [tracking, setTracking] = useState<PublicOrderTrackingResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orderNumber) return;
    setLoading(true);
    api
      .get<PublicOrderTrackingResponse>(`/orders/track/${encodeURIComponent(orderNumber)}`)
      .then((res) => {
        setTracking(res.data);
        setError(null);
      })
      .catch((err) => {
        setError(extractErrorMessage(err, 'No pudimos encontrar el seguimiento de este pedido.'));
      })
      .finally(() => setLoading(false));
  }, [orderNumber]);

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center text-sm text-ink/60">
        Consultando estado de despacho en tiempo real...
      </div>
    );
  }

  if (error || !tracking) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="text-base font-bold text-red-600">{error ?? 'Pedido no encontrado.'}</p>
        <Link
          to={isCustomer ? '/account' : '/'}
          className="mt-4 inline-block text-sm font-bold text-sage-600 underline"
        >
          {isCustomer ? 'Volver a Mis Pedidos' : 'Volver a la tienda'}
        </Link>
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

        <div className="mt-6 flex justify-center">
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
