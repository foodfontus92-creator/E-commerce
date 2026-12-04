import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { LogOut, Package, RefreshCw } from 'lucide-react';
import { api, extractErrorMessage } from '../lib/api';
import {
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  formatClp,
  formatWeight,
} from '../lib/format';
import { useAuthStore } from '../store/useAuthStore';
import type { DeliveryDay, OrderResponse, SubscriptionResponse } from '../types/api';

export function AccountPage() {
  const navigate = useNavigate();
  const { user, initialized, logout } = useAuthStore();
  const [orders, setOrders] = useState<OrderResponse[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionResponse[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialized || !user) return;
    Promise.all([
      api.get<OrderResponse[]>('/orders/my-orders'),
      api.get<SubscriptionResponse[]>('/subscriptions'),
    ])
      .then(([ordersRes, subsRes]) => {
        setOrders(ordersRes.data);
        setSubscriptions(subsRes.data);
      })
      .catch((err) => setError(extractErrorMessage(err)));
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

  const updateSubscription = async (
    id: string,
    payload: { preferredDeliveryDay?: DeliveryDay; active?: boolean }
  ) => {
    try {
      const { data } = await api.patch<SubscriptionResponse>(`/subscriptions/${id}`, payload);
      setSubscriptions((prev) => prev.map((s) => (s.id === id ? data : s)));
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-sage-200 bg-white p-6 shadow-xs">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">Hola, {user.fullName}</h1>
          <p className="text-xs text-ink/65">
            {user.email} · {user.phoneWhatsapp}
          </p>
        </div>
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

      {error && (
        <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Suscripciones */}
        <section className="space-y-4 lg:col-span-5">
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

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <select
                    value={sub.preferredDeliveryDay}
                    onChange={(e) =>
                      updateSubscription(sub.id, {
                        preferredDeliveryDay: e.target.value as DeliveryDay,
                      })
                    }
                    className="rounded-xl border border-sage-200 bg-oat px-3 py-1.5 text-xs font-semibold"
                  >
                    <option value="MONDAY">Día preferido: Lunes</option>
                    <option value="WEDNESDAY">Día preferido: Miércoles</option>
                    <option value="FRIDAY">Día preferido: Viernes</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => updateSubscription(sub.id, { active: !sub.active })}
                    className="rounded-xl border border-sage-200 px-3 py-1.5 text-xs font-bold text-ink hover:bg-oat"
                  >
                    {sub.active ? 'Pausar' : 'Reactivar'}
                  </button>
                </div>
              </div>
            ))
          )}
        </section>

        {/* Historial de órdenes */}
        <section className="space-y-4 lg:col-span-7">
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink">
            <Package className="h-5 w-5 text-sage-600" />
            Historial de Pedidos
          </h2>
          {orders.length === 0 ? (
            <div className="rounded-3xl border border-sage-200 bg-white p-6 text-xs text-ink/65">
              Todavía no registras pedidos con esta cuenta.
            </div>
          ) : (
            orders.map((order) => (
              <div
                key={order.id}
                className="rounded-3xl border border-sage-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <Link
                      to={`/checkout/confirmation/${order.orderNumber}`}
                      className="text-sm font-extrabold text-sage-600 hover:underline"
                    >
                      {order.orderNumber}
                    </Link>
                    <p className="text-xs text-ink/60">
                      Entrega programada: {order.scheduledDeliveryDate} ({order.deliveryTimeWindow})
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="block text-sm font-extrabold text-ink">
                      {formatClp(order.totalClp)}
                    </span>
                    <span className="inline-block rounded-full bg-sand px-2.5 py-0.5 text-[11px] font-bold text-ink">
                      {ORDER_STATUS_LABEL[order.orderStatus]}
                      {order.payment ? ` · ${PAYMENT_STATUS_LABEL[order.payment.status]}` : ''}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
}
