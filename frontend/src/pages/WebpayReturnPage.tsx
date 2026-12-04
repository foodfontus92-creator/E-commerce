import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle, Loader2, MessageCircle, ArrowLeft } from 'lucide-react';
import { api, extractErrorMessage } from '../lib/api';
import {
  buildWhatsappOrderUrl,
  formatClp,
  formatPaymentTypeCode,
} from '../lib/format';
import { useCartStore } from '../store/useCartStore';
import type { OrderResponse, WebpayCommitResponse } from '../types/api';

export function WebpayReturnPage() {
  const [searchParams] = useSearchParams();
  const clearCart = useCartStore((s) => s.clearCart);
  const committedRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<WebpayCommitResponse | null>(null);
  const [order, setOrder] = useState<OrderResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (committedRef.current) return;
    committedRef.current = true;

    const tokenWs = searchParams.get('token_ws');
    const tbkToken = searchParams.get('TBK_TOKEN');
    const tbkOrdenCompra = searchParams.get('TBK_ORDEN_COMPRA');
    const tbkIdSesion = searchParams.get('TBK_ID_SESION');

    if (!tokenWs && !tbkToken && !tbkOrdenCompra) {
      setError('No se recibió token de Transbank en la URL de retorno.');
      setLoading(false);
      return;
    }

    api
      .post<WebpayCommitResponse>('/payments/webpay/commit', {
        tokenWs,
        tbkToken,
        tbkOrdenCompra,
        tbkIdSesion,
      })
      .then(async (res) => {
        setResult(res.data);
        if (res.data.approved) {
          clearCart();
        }
        try {
          const orderRes = await api.get<OrderResponse>(`/orders/${res.data.orderNumber}`);
          setOrder(orderRes.data);
        } catch {
          // Order summary fallback handled by result card
        }
      })
      .catch((err) => {
        setError(extractErrorMessage(err, 'No se pudo confirmar el pago en Transbank.'));
      })
      .finally(() => setLoading(false));
  }, [searchParams, clearCart]);

  if (loading) {
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-20 text-center">
        <Loader2 className="h-12 w-12 animate-spin text-sage-600" />
        <h1 className="mt-4 text-xl font-extrabold text-ink">
          Confirmando tu pago con Transbank...
        </h1>
        <p className="mt-1 text-sm text-ink/65">
          Por favor no cierres esta ventana mientras validamos la transacción.
        </p>
      </div>
    );
  }

  if (error || !result) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <div className="rounded-3xl border border-red-200 bg-white p-8 text-center shadow-sm">
          <XCircle className="mx-auto h-12 w-12 text-red-500" />
          <h1 className="mt-4 text-2xl font-extrabold text-ink">
            Error al validar Webpay Plus
          </h1>
          <p className="mt-2 text-sm text-ink/70">{error}</p>
          <Link
            to="/checkout"
            className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-sage-500 px-6 py-3 text-sm font-bold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver al Checkout
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <div className="rounded-3xl border border-sage-200 bg-white p-8 shadow-sm">
        <div className="text-center">
          {result.approved ? (
            <CheckCircle2 className="mx-auto h-14 w-14 text-sage-500" />
          ) : (
            <XCircle className="mx-auto h-14 w-14 text-red-500" />
          )}
          <span
            className={`mt-3 inline-block rounded-full px-3 py-1 text-xs font-extrabold ${
              result.approved
                ? 'bg-sage-100 text-sage-700'
                : 'bg-red-100 text-red-700'
            }`}
          >
            {result.approved ? 'PAGO APROBADO WEBPAY PLUS' : 'TRANSACCIÓN RECHAZADA / ANULADA'}
          </span>
          <h1 className="mt-3 text-2xl font-extrabold text-ink">
            Orden {result.orderNumber}
          </h1>
          <p className="mt-1.5 text-sm text-ink/70">{result.message}</p>
        </div>

        <dl className="mt-8 grid grid-cols-2 gap-4 rounded-2xl border border-sage-100 bg-oat p-5 text-sm">
          <div>
            <dt className="text-xs font-semibold text-ink/60">Monto</dt>
            <dd className="font-extrabold text-ink">{formatClp(result.amountClp)}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-ink/60">Estado de la Orden</dt>
            <dd className="font-bold text-ink">{result.orderStatus}</dd>
          </div>
          {result.authorizationCode && (
            <div>
              <dt className="text-xs font-semibold text-ink/60">Código Autorización</dt>
              <dd className="font-mono font-bold text-ink">{result.authorizationCode}</dd>
            </div>
          )}
          {result.cardNumber && (
            <div>
              <dt className="text-xs font-semibold text-ink/60">Tarjeta</dt>
              <dd className="font-mono font-bold text-ink">•••• {result.cardNumber}</dd>
            </div>
          )}
          {result.paymentTypeCode && (
            <div>
              <dt className="text-xs font-semibold text-ink/60">Tipo de Pago</dt>
              <dd className="font-semibold text-ink">
                {formatPaymentTypeCode(result.paymentTypeCode)}
              </dd>
            </div>
          )}
          {result.installmentsNumber !== null && (
            <div>
              <dt className="text-xs font-semibold text-ink/60">Cuotas</dt>
              <dd className="font-semibold text-ink">
                {result.installmentsNumber === 0 ? 'Sin cuotas' : `${result.installmentsNumber} cuotas`}
              </dd>
            </div>
          )}
        </dl>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          {result.approved && order && (
            <a
              href={buildWhatsappOrderUrl(order)}
              target="_blank"
              rel="noreferrer"
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-sage-500 px-5 py-3.5 text-sm font-bold text-white transition hover:bg-sage-600"
            >
              <MessageCircle className="h-4 w-4" />
              Enviar resumen por WhatsApp
            </a>
          )}
          {!result.approved && (
            <Link
              to="/checkout"
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-terracotta-500 px-5 py-3.5 text-sm font-bold text-white transition hover:bg-terracotta-600"
            >
              Reintentar pago
            </Link>
          )}
          <Link
            to="/"
            className="flex flex-1 items-center justify-center rounded-2xl border border-sage-200 bg-white px-5 py-3.5 text-sm font-bold text-ink transition hover:bg-oat"
          >
            Seguir comprando
          </Link>
        </div>
      </div>
    </div>
  );
}
