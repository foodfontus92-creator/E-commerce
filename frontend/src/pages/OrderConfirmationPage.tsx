import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Copy,
  Check,
  MessageCircle,
  Truck,
  Upload,
  Wallet,
} from 'lucide-react';
import { api, extractErrorMessage } from '../lib/api';
import {
  DELIVERY_STATUS_LABEL,
  DELIVERY_STATUS_STEPS,
  ORDER_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
  buildOrderTrackingPath,
  buildWhatsappOrderUrl,
  formatClp,
  formatWeight,
} from '../lib/format';
import type { BankDetailsResponse, OrderResponse } from '../types/api';

export function OrderConfirmationPage() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const [order, setOrder] = useState<OrderResponse | null>(null);
  const [bankDetails, setBankDetails] = useState<BankDetailsResponse | null>(null);
  const [receiptUrl, setReceiptUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadOrder = () => {
    if (!orderNumber) return;
    api
      .get<OrderResponse>(`/orders/${orderNumber}`)
      .then((res) => setOrder(res.data))
      .catch((err) => setError(extractErrorMessage(err, 'Pedido no encontrado.')));
  };

  useEffect(() => {
    loadOrder();
    api
      .get<BankDetailsResponse>('/payments/bank-details')
      .then((res) => setBankDetails(res.data))
      .catch(() => {});
  }, [orderNumber]);

  const handleCopyBank = async () => {
    if (!bankDetails || !order) return;
    const text = `Banco: ${bankDetails.bankName}\n${bankDetails.accountType}: ${bankDetails.accountNumber}\nTitular: ${bankDetails.accountHolder}\nRUT: ${bankDetails.accountRut}\nEmail: ${bankDetails.accountEmail}\nMonto: ${formatClp(order.totalClp)}\nAsunto: ${order.orderNumber}`;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleReceiptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || !receiptUrl.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const { data } = await api.post<OrderResponse>(
        `/payments/transfer/${order.id}/receipt`,
        { transferReceiptUrl: receiptUrl.trim() }
      );
      setOrder(data);
      setReceiptUrl('');
      setMessage('Comprobante registrado. Un administrador verificará la transferencia a la brevedad.');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReceiptFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!order || !file) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'application/pdf'];
    if (!allowedTypes.includes(file.type)) {
      setError('Solo se permiten comprobantes JPEG, PNG o PDF.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('El archivo supera el máximo permitido de 5 MB.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await api.post<OrderResponse>(
        `/payments/transfer/${order.id}/receipt-file`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      setOrder(data);
      setMessage('Archivo de comprobante validado y cargado correctamente.');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleWalletConfirm = async (approved: boolean) => {
    if (!order) return;
    setBusy(true);
    setError(null);
    try {
      await api.post('/payments/wallet/init', {
        orderId: order.id,
        walletProvider: order.payment?.walletProvider ?? 'MACH',
      });
      const { data } = await api.post<OrderResponse>('/payments/wallet/confirm', {
        orderId: order.id,
        checkoutReference: `WALLET-${order.orderNumber}`,
        approved,
      });
      setOrder(data);
      setMessage(
        approved
          ? 'Pago con billetera digital aprobado y pedido confirmado.'
          : 'Pago con billetera digital cancelado.'
      );
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (!order && error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="text-base font-bold text-red-600">{error}</p>
        <Link to="/" className="mt-4 inline-block text-sm font-bold text-sage-600 underline">
          Volver al inicio
        </Link>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center text-sm text-ink/60">
        Cargando resumen del pedido...
      </div>
    );
  }

  const isBankPending =
    order.payment?.paymentMethod === 'BANK_TRANSFER' &&
    order.payment?.status === 'AWAITING_VERIFICATION';
  const isWalletPending =
    order.payment?.paymentMethod === 'DIGITAL_WALLET' &&
    order.payment?.status === 'PENDING';

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="rounded-3xl border border-sage-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col items-center text-center">
          {isBankPending || isWalletPending ? (
            <Clock className="h-12 w-12 text-terracotta-500" />
          ) : (
            <CheckCircle2 className="h-12 w-12 text-sage-500" />
          )}
          <span className="mt-3 rounded-full bg-sage-100 px-3 py-1 text-xs font-extrabold text-sage-700">
            {ORDER_STATUS_LABEL[order.orderStatus]}
          </span>
          <h1 className="mt-2 text-2xl font-extrabold text-ink">
            Pedido {order.orderNumber}
          </h1>
          <p className="mt-1 text-sm text-ink/70">
            Programado para el <strong>{order.scheduledDeliveryDate}</strong> ({order.deliveryTimeWindow} hrs)
          </p>
        </div>

        {message && (
          <div className="mt-5 rounded-2xl border border-sage-200 bg-sage-50 p-3.5 text-xs font-bold text-sage-700">
            {message}
          </div>
        )}
        {error && (
          <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs font-bold text-red-700">
            {error}
          </div>
        )}

        {/* Panel Transferencia Bancaria */}
        {isBankPending && bankDetails && (
          <div className="mt-6 rounded-2xl border border-terracotta-200 bg-terracotta-50/60 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-ink">
                Transferencia pendiente de verificación
              </h2>
              <button
                type="button"
                onClick={handleCopyBank}
                className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-sage-700 shadow-xs"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copiado' : 'Copiar datos'}</span>
              </button>
            </div>
            <p className="mt-1 text-xs text-ink/70">
              Transfiere <strong>{formatClp(order.totalClp)}</strong> indicando{' '}
              <strong>{order.orderNumber}</strong> en el asunto.
            </p>
            <div className="mt-3 grid gap-1 text-xs text-ink/85 sm:grid-cols-2">
              <p><strong>Banco:</strong> {bankDetails.bankName}</p>
              <p><strong>Cuenta:</strong> {bankDetails.accountType} {bankDetails.accountNumber}</p>
              <p><strong>Titular:</strong> {bankDetails.accountHolder}</p>
              <p><strong>RUT:</strong> {bankDetails.accountRut}</p>
            </div>

            {order.payment?.transferReceiptUrl ? (
              <p className="mt-3 text-xs font-bold text-sage-700">
                Comprobante recibido: {order.payment.transferReceiptUrl}
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                <form onSubmit={handleReceiptSubmit} className="flex flex-col gap-2 sm:flex-row">
                  <input
                    required
                    type="text"
                    value={receiptUrl}
                    onChange={(e) => setReceiptUrl(e.target.value)}
                    placeholder="Ingresa N° de comprobante o enlace"
                    className="flex-1 rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs focus:border-sage-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sage-500 px-4 py-2 text-xs font-bold text-white hover:bg-sage-600"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Enviar referencia
                  </button>
                </form>

                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-sage-300 bg-white px-4 py-2.5 text-xs font-bold text-sage-700 hover:border-sage-500">
                  <Upload className="h-4 w-4" />
                  <span>Adjuntar archivo de comprobante (JPG, PNG o PDF · máx. 5 MB)</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,application/pdf"
                    disabled={busy}
                    onChange={handleReceiptFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            )}
          </div>
        )}

        {/* Panel Billetera Digital */}
        {isWalletPending && (
          <div className="mt-6 rounded-2xl border border-sage-200 bg-sage-50 p-5">
            <div className="flex items-center gap-2 text-sm font-extrabold text-ink">
              <Wallet className="h-5 w-5 text-sage-600" />
              <span>Autorizar pago con {order.payment?.walletProvider ?? 'Billetera Digital'}</span>
            </div>
            <p className="mt-1 text-xs text-ink/70">
              Confirma el pago en tu app para reservar el stock y programar el despacho.
            </p>
            <div className="mt-4 flex gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleWalletConfirm(true)}
                className="rounded-xl bg-sage-500 px-4 py-2.5 text-xs font-bold text-white hover:bg-sage-600"
              >
                Autorizar pago ({formatClp(order.totalClp)})
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleWalletConfirm(false)}
                className="rounded-xl border border-red-200 bg-white px-4 py-2.5 text-xs font-bold text-red-600"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* Detalle del pedido */}
        <div className="mt-6 space-y-4 border-t border-sage-100 pt-6">
          <div className="grid gap-3 rounded-2xl bg-oat p-4 text-xs sm:grid-cols-2">
            <div>
              <span className="font-bold text-ink/60">Entrega:</span>
              <p className="font-semibold text-ink">
                {order.deliveryType === 'STORE_PICKUP'
                  ? 'Retiro en tienda (Av. Providencia 1840)'
                  : `${order.shippingAddress}, ${order.commune}`}
              </p>
            </div>
            <div>
              <span className="font-bold text-ink/60">Pago:</span>
              <p className="font-semibold text-ink">
                {order.payment
                  ? `${PAYMENT_METHOD_LABEL[order.payment.paymentMethod]} · ${
                      PAYMENT_STATUS_LABEL[order.payment.status]
                    }`
                  : 'Pendiente'}
              </p>
            </div>
          </div>

          <div className="divide-y divide-sage-100">
            {order.items.map((item) => (
              <div key={item.id} className="flex justify-between py-2.5 text-sm">
                <div>
                  <span className="font-bold text-ink">
                    {item.quantity}x {item.productName}
                  </span>
                  <span className="ml-2 text-xs text-ink/60">
                    ({formatWeight(item.weightKg)})
                    {item.isSubscription ? ' · Suscripción' : ''}
                  </span>
                </div>
                <span className="font-bold text-ink">{formatClp(item.lineTotalClp)}</span>
              </div>
            ))}
          </div>

          <div className="flex justify-between border-t border-sage-200 pt-3 text-base font-extrabold text-ink">
            <span>Total</span>
            <span>{formatClp(order.totalClp)}</span>
          </div>
        </div>

        {/* Estado de Despacho y Repartidor */}
        <div className="mt-6 rounded-2xl border border-sage-200 bg-oat p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-sage-700">
              <Truck className="h-4 w-4" />
              Seguimiento de Despacho · {DELIVERY_STATUS_LABEL[order.deliveryStatus ?? 'PENDING']}
            </span>
            <Link
              to={buildOrderTrackingPath(order.orderNumber, order.trackingToken)}
              className="text-xs font-bold text-sage-700 underline"
            >
              Ver seguimiento de mi pedido →
            </Link>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {DELIVERY_STATUS_STEPS.map((step, idx) => {
              const currentIdx = DELIVERY_STATUS_STEPS.findIndex(
                (s) => s.key === (order.deliveryStatus ?? 'PENDING')
              );
              const active = currentIdx >= idx;
              return (
                <div
                  key={step.key}
                  className={`rounded-xl border px-3 py-2 text-center text-[11px] font-bold ${
                    active
                      ? 'border-sage-500 bg-sage-500 text-white'
                      : 'border-sage-200 bg-white text-ink/50'
                  }`}
                >
                  {step.label}
                </div>
              );
            })}
          </div>
          {(order.driverName || order.driverPhone || order.deliveryNotes) && (
            <div className="mt-3 text-xs text-ink/80">
              {order.driverName && (
                <span>
                  <strong>Repartidor:</strong> {order.driverName}{' '}
                </span>
              )}
              {order.driverPhone && (
                <span>({order.driverPhone})</span>
              )}
              {order.deliveryNotes && (
                <p className="mt-1 text-ink/65">Notas: {order.deliveryNotes}</p>
              )}
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <a
            href={buildWhatsappOrderUrl(order)}
            target="_blank"
            rel="noreferrer"
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-sage-500 px-5 py-3.5 text-sm font-bold text-white transition hover:bg-sage-600"
          >
            <MessageCircle className="h-4 w-4" />
            Enviar resumen por WhatsApp
          </a>
          <Link
            to="/"
            className="flex flex-1 items-center justify-center rounded-2xl border border-sage-200 px-5 py-3.5 text-sm font-bold text-ink transition hover:bg-oat"
          >
            Volver a la tienda
          </Link>
        </div>
      </div>
    </div>
  );
}
