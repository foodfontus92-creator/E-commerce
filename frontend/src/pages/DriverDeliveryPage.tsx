import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Package,
  Truck,
  Wallet,
} from 'lucide-react';
import { api, extractErrorMessage } from '../lib/api';
import {
  DELIVERY_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
  formatClp,
  formatWeight,
} from '../lib/format';
import { normalizeWhatsappDigits } from '../lib/tenant';
import type { DriverDeliveryInfo } from '../types/api';

export function DriverDeliveryPage() {
  const { token } = useParams<{ token: string }>();
  const [info, setInfo] = useState<DriverDeliveryInfo | null>(null);
  const [confirmedBy, setConfirmedBy] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    api
      .get<DriverDeliveryInfo>(`/delivery/${encodeURIComponent(token)}`)
      .then((res) => {
        setInfo(res.data);
        setConfirmedBy(res.data.driverName || '');
        setError(null);
      })
      .catch((err) => {
        setError(extractErrorMessage(err, 'Enlace de entrega inválido o expirado.'));
      })
      .finally(() => setLoading(false));
  }, [token]);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !info) return;
    setConfirming(true);
    setError(null);
    try {
      const { data } = await api.post<DriverDeliveryInfo>(
        `/delivery/${encodeURIComponent(token)}/confirm`,
        {
          confirmedBy: confirmedBy.trim() || undefined,
          notes: notes.trim() || undefined,
        }
      );
      setInfo(data);
      setSuccessMsg(
        info.amountToCollectClp > 0
          ? `¡Entrega al cliente confirmada! Recuerda rendir ${formatClp(info.amountToCollectClp)} en caja.`
          : '¡Entrega al cliente confirmada correctamente!'
      );
    } catch (err) {
      setError(extractErrorMessage(err, 'No fue posible registrar la confirmación de entrega.'));
    } finally {
      setConfirming(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-sm font-semibold text-slate-300">
        Cargando ficha de despacho...
      </div>
    );
  }

  if (error && !info) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
        <div className="w-full max-w-md rounded-3xl border border-red-500/30 bg-slate-900 p-8 text-center text-slate-100">
          <AlertCircle className="mx-auto h-10 w-10 text-red-400" />
          <h1 className="mt-4 text-lg font-extrabold">Enlace no disponible</h1>
          <p className="mt-2 text-xs text-slate-400">{error}</p>
        </div>
      </div>
    );
  }

  if (!info) return null;

  const isDelivered = info.deliveryStatus === 'DELIVERED' || info.orderStatus === 'DELIVERED';
  const isCancelled = info.orderStatus === 'CANCELLED';
  const mustCollect = info.amountToCollectClp > 0;
  const cleanCustomerWa = normalizeWhatsappDigits(info.customerWhatsapp, '');

  return (
    <div className="min-h-screen bg-slate-950 px-4 py-6 text-slate-100">
      <div className="mx-auto max-w-lg space-y-4">
        {/* Cabecera */}
        <header className="rounded-3xl border border-slate-800 bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
              <Truck className="h-3.5 w-3.5" />
              Ruta Repartidor · {info.storeName}
            </span>
            <span className="font-mono text-xs font-bold text-slate-400">{info.orderNumber}</span>
          </div>
          <h1 className="mt-3 text-xl font-extrabold text-white">{info.customerName}</h1>
          <p className="mt-1 flex items-start gap-2 text-sm text-slate-300">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>
              {info.deliveryType === 'STORE_PICKUP'
                ? 'Retiro en tienda'
                : `${info.shippingAddress ?? ''}, ${info.commune ?? ''}`}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Ventana: {info.scheduledDeliveryDate} · {info.deliveryTimeWindow}
          </p>

          {cleanCustomerWa && (
            <a
              href={`https://wa.me/${cleanCustomerWa}`}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500"
            >
              <MessageCircle className="h-4 w-4" />
              Contactar cliente ({info.customerWhatsapp})
            </a>
          )}
        </header>

        {/* Estado de Cobro */}
        <section
          className={`rounded-3xl border p-5 ${
            isDelivered
              ? 'border-emerald-500/40 bg-emerald-500/10'
              : mustCollect
              ? 'border-amber-400/50 bg-amber-500/15'
              : 'border-slate-800 bg-slate-900'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wallet className={`h-5 w-5 ${mustCollect ? 'text-amber-300' : 'text-emerald-400'}`} />
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
                {PAYMENT_METHOD_LABEL[info.paymentMethod]}
              </span>
            </div>
            <span className="rounded-full bg-slate-950/60 px-2.5 py-0.5 text-[11px] font-bold text-slate-200">
              {PAYMENT_STATUS_LABEL[info.paymentStatus]}
            </span>
          </div>

          {mustCollect ? (
            <div className="mt-3">
              <p className="text-xs font-bold uppercase tracking-wide text-amber-300">
                Cobrar en entrega al cliente:
              </p>
              <p className="mt-1 text-3xl font-extrabold text-amber-200">
                {formatClp(info.amountToCollectClp)}
              </p>
              <p className="mt-1 text-[11px] font-semibold text-amber-200/80">
                Este monto contra entrega se rinde luego en caja.
              </p>
            </div>
          ) : (
            <div className="mt-3">
              <p className="text-xs font-bold text-emerald-300">
                Pedido ya pagado ({formatClp(info.totalClp)}) · No cobrar en destino.
              </p>
            </div>
          )}
        </section>

        {/* Productos */}
        <section className="rounded-3xl border border-slate-800 bg-slate-900 p-5">
          <h2 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-400">
            <Package className="h-4 w-4 text-slate-400" />
            Productos a entregar ({info.items.length})
          </h2>
          <ul className="mt-3 space-y-2">
            {info.items.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-bold text-white">
                    {item.quantity}x {item.productName}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {item.brand} · {formatWeight(item.weightKg)} · SKU {item.sku}
                  </p>
                </div>
                <span className="font-bold text-slate-200">{formatClp(item.lineTotalClp)}</span>
              </li>
            ))}
          </ul>
          {info.deliveryNotes && (
            <p className="mt-3 rounded-xl bg-slate-950/70 p-3 text-xs text-slate-300">
              <strong>Indicaciones:</strong> {info.deliveryNotes}
            </p>
          )}
        </section>

        {successMsg && (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 p-4 text-xs font-bold text-emerald-200">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
            <span>{successMsg}</span>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-red-500/40 bg-red-500/15 p-4 text-xs font-bold text-red-200">
            {error}
          </div>
        )}

        {/* Estado Final o Formulario Confirmación */}
        {isDelivered ? (
          <div className="rounded-3xl border border-emerald-500/40 bg-emerald-500/10 p-6 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
            <h2 className="mt-2 text-lg font-extrabold text-white">
              Entrega Confirmada ({DELIVERY_STATUS_LABEL[info.deliveryStatus]})
            </h2>
            {info.deliveredAt && (
              <p className="mt-1 text-xs text-emerald-200">
                Registrada: {new Date(info.deliveredAt).toLocaleString('es-CL')}
                {info.deliveryConfirmedBy ? ` · Por: ${info.deliveryConfirmedBy}` : ''}
              </p>
            )}
            <p className="mt-2 text-xs text-slate-300">
              Estado de pago: <strong>{PAYMENT_STATUS_LABEL[info.paymentStatus]}</strong>
            </p>
            {mustCollect && (
              <p className="mt-3 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-200">
                Dinero contra entrega pendiente de rendición en caja: {formatClp(info.amountToCollectClp)}
              </p>
            )}
          </div>
        ) : isCancelled ? (
          <div className="rounded-3xl border border-red-500/40 bg-red-500/10 p-6 text-center text-sm font-bold text-red-200">
            Esta orden fue anulada. No realizar entrega.
          </div>
        ) : (
          <form
            onSubmit={handleConfirm}
            className="space-y-3 rounded-3xl border border-slate-800 bg-slate-900 p-5"
          >
            <div>
              <label className="block text-xs font-bold text-slate-300">
                Nombre del repartidor que entrega
              </label>
              <input
                type="text"
                maxLength={120}
                value={confirmedBy}
                onChange={(e) => setConfirmedBy(e.target.value)}
                placeholder="Tu nombre"
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300">
                Observación de entrega (opcional)
              </label>
              <input
                type="text"
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ej: Recibido por conserje / transferencia vista"
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {mustCollect && (
              <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2.5 text-xs font-bold text-amber-200">
                Monto contra entrega a cobrar y rendir luego en caja:{' '}
                <span className="font-extrabold text-amber-100">
                  {formatClp(info.amountToCollectClp)}
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={confirming}
              className="w-full rounded-2xl bg-emerald-500 px-5 py-4 text-sm font-extrabold text-slate-950 shadow-lg transition hover:bg-emerald-400 disabled:opacity-60"
            >
              {confirming ? 'Confirmando en servidor...' : 'Confirmar Entrega al Cliente'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
