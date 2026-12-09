import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Printer, ShieldCheck } from 'lucide-react';
import { api, extractErrorMessage } from '../lib/api';
import {
  DELIVERY_STATUS_LABEL,
  ORDER_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
  buildOrderTrackingPath,
  formatClp,
  formatWeight,
} from '../lib/format';
import { useTenantStore } from '../store/useTenantStore';
import { getStoreInitials } from '../lib/tenant';
import type { OrderResponse } from '../types/api';

export function OrderReceiptPage() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const navigate = useNavigate();
  const storeName = useTenantStore((s) => s.name) || 'Tienda Online';
  const whatsappNumber = useTenantStore((s) => s.whatsappNumber);
  const logoUrl = useTenantStore((s) => s.logoUrl);
  const primaryColor = useTenantStore((s) => s.primaryColor) || '#4A6B5D';

  const [order, setOrder] = useState<OrderResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orderNumber) return;
    setLoading(true);
    api
      .get<OrderResponse>(`/orders/${orderNumber}`)
      .then((res) => {
        setOrder(res.data);
        setError(null);
      })
      .catch((err) => {
        setError(
          extractErrorMessage(err, 'No pudimos cargar el comprobante de este pedido.')
        );
      })
      .finally(() => setLoading(false));
  }, [orderNumber]);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center text-sm text-ink/60">
        Cargando boleta...
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-red-200 bg-white p-8 shadow-sm">
          <h1 className="text-xl font-extrabold text-ink">Comprobante no disponible</h1>
          <p className="mt-2 text-sm text-red-600">{error || 'Orden no encontrada.'}</p>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="mt-6 rounded-2xl bg-sage-500 px-6 py-2.5 text-xs font-bold text-white"
          >
            Volver
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-sage-200 bg-white px-3.5 py-2 text-xs font-bold text-ink hover:bg-sand"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver
        </button>

        <div className="flex items-center gap-2">
          <Link
            to={buildOrderTrackingPath(order.orderNumber, order.trackingToken)}
            className="rounded-xl border border-sage-200 bg-white px-3.5 py-2 text-xs font-bold text-ink hover:bg-sand"
          >
            Seguimiento
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            style={{ backgroundColor: primaryColor }}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:opacity-90"
          >
            <Printer className="h-4 w-4" />
            Imprimir / Descargar PDF
          </button>
        </div>
      </div>

      <article className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        {/* Encabezado Boleta */}
        <header className="flex flex-wrap items-start justify-between gap-6 border-b border-slate-200 pb-6">
          <div className="flex items-center gap-3.5">
            {logoUrl ? (
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
                <img
                  src={logoUrl}
                  alt={storeName}
                  className="h-full w-full object-contain"
                />
              </div>
            ) : (
              <div
                className="flex h-12 w-12 items-center justify-center rounded-2xl text-sm font-extrabold text-white"
                style={{ backgroundColor: primaryColor }}
              >
                {getStoreInitials(storeName)}
              </div>
            )}
            <div>
              <h1 className="text-lg font-extrabold text-slate-900">{storeName}</h1>
              {whatsappNumber && (
                <p className="text-xs text-slate-500">WhatsApp: {whatsappNumber}</p>
              )}
            </div>
          </div>

          <div className="rounded-2xl border-2 border-slate-900 px-4 py-2.5 text-right">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
              Comprobante de Venta
            </p>
            <p className="font-mono text-sm font-extrabold text-slate-900">{order.orderNumber}</p>
            <p className="text-[11px] text-slate-500">
              Emitido: {new Date(order.createdAt).toLocaleString('es-CL')}
            </p>
          </div>
        </header>

        {/* Datos Cliente y Despacho */}
        <section className="mt-6 grid gap-6 border-b border-slate-200 pb-6 text-xs sm:grid-cols-2">
          <div className="space-y-1">
            <p className="font-extrabold uppercase tracking-wider text-slate-400">Cliente</p>
            <p className="font-bold text-slate-900">{order.customerName}</p>
            <p className="text-slate-600">{order.customerEmail}</p>
            <p className="text-slate-600">Tel: {order.customerWhatsapp}</p>
          </div>
          <div className="space-y-1">
            <p className="font-extrabold uppercase tracking-wider text-slate-400">Entrega</p>
            <p className="font-bold text-slate-900">
              {order.deliveryType === 'STORE_PICKUP'
                ? 'Retiro en tienda'
                : `${order.shippingAddress ?? ''}, ${order.commune ?? ''}`}
            </p>
            <p className="text-slate-600">
              Fecha: {order.scheduledDeliveryDate} ({order.deliveryTimeWindow})
            </p>
            <p className="text-slate-600">
              Estado: {ORDER_STATUS_LABEL[order.orderStatus]} · Despacho:{' '}
              {DELIVERY_STATUS_LABEL[order.deliveryStatus ?? 'PENDING']}
            </p>
          </div>
        </section>

        {/* Detalle Productos */}
        <section className="mt-6">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-2 font-bold">Descripción</th>
                <th className="py-2 text-center font-bold">Cant.</th>
                <th className="py-2 text-right font-bold">Precio Unit.</th>
                <th className="py-2 text-right font-bold">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {order.items.map((item) => (
                <tr key={item.id}>
                  <td className="py-3">
                    <p className="font-bold text-slate-900">{item.productName}</p>
                    <p className="text-[11px] text-slate-500">
                      {item.brand} · {formatWeight(item.weightKg)} · SKU {item.sku}
                      {item.isSubscription ? ' (Suscripción)' : ''}
                    </p>
                  </td>
                  <td className="py-3 text-center font-semibold">{item.quantity}</td>
                  <td className="py-3 text-right">{formatClp(item.unitPriceClp)}</td>
                  <td className="py-3 text-right font-bold text-slate-900">
                    {formatClp(item.lineTotalClp)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Totales y Pago */}
        <section className="mt-6 flex flex-col justify-between gap-6 border-t border-slate-200 pt-6 sm:flex-row">
          <div className="space-y-1 text-xs text-slate-600">
            <p className="flex items-center gap-1.5 font-extrabold text-slate-800">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Información de Pago
            </p>
            {order.payment && (
              <>
                <p>
                  Método: <strong>{PAYMENT_METHOD_LABEL[order.payment.paymentMethod]}</strong>
                </p>
                <p>
                  Estado: <strong>{PAYMENT_STATUS_LABEL[order.payment.status]}</strong>
                </p>
                {order.payment.authorizationCode && (
                  <p className="font-mono text-[11px]">
                    Cód. Autorización: {order.payment.authorizationCode}
                  </p>
                )}
                {order.payment.cardNumber && (
                  <p className="font-mono text-[11px]">Tarjeta: **** {order.payment.cardNumber}</p>
                )}
              </>
            )}
          </div>

          <div className="min-w-[230px] space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-semibold">{formatClp(order.subtotalClp)}</span>
            </div>
            {order.discountClp > 0 && (
              <div className="flex justify-between font-bold text-emerald-700">
                <span>Descuento {order.couponCode ? `(${order.couponCode})` : ''}</span>
                <span>-{formatClp(order.discountClp)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Despacho</span>
              <span className="font-semibold">
                {order.shippingCostClp === 0 ? 'Gratis' : formatClp(order.shippingCostClp)}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold text-slate-900">
              <span>Total</span>
              <span>{formatClp(order.totalClp)}</span>
            </div>
          </div>
        </section>
      </article>
    </div>
  );
}
