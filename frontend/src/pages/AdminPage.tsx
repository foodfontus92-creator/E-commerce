import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  CheckCircle,
  XCircle,
  Truck,
  Package,
  Printer,
  Plus,
  MessageCircle,
} from 'lucide-react';
import { api, extractErrorMessage } from '../lib/api';
import {
  ORDER_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
  formatClp,
  formatWeight,
} from '../lib/format';
import { useAuthStore } from '../store/useAuthStore';
import type {
  DispatchRouteResponse,
  FoodType,
  LifeStage,
  OrderResponse,
  OrderStatus,
  PetType,
  Product,
} from '../types/api';

type AdminTab = 'routes' | 'orders' | 'catalog';

export function AdminPage() {
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);

  const [tab, setTab] = useState<AdminTab>('routes');
  const [routes, setRoutes] = useState<DispatchRouteResponse | null>(null);
  const [orders, setOrders] = useState<OrderResponse[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Nuevo producto rápido
  const [newName, setNewName] = useState('');
  const [newBrand, setNewBrand] = useState('');
  const [newPetType, setNewPetType] = useState<PetType>('DOG');
  const [newLifeStage, setNewLifeStage] = useState<LifeStage>('ADULT');
  const [newFoodType, setNewFoodType] = useState<FoodType>('DRY');
  const [newPrice, setNewPrice] = useState('29990');
  const [newWeight, setNewWeight] = useState('3.0');
  const [newStock, setNewStock] = useState('15');

  const loadAll = async () => {
    try {
      const [routesRes, ordersRes, prodRes] = await Promise.all([
        api.get<DispatchRouteResponse>('/admin/dispatch-routes'),
        api.get<OrderResponse[]>('/admin/orders'),
        api.get<Product[]>('/admin/products'),
      ]);
      setRoutes(routesRes.data);
      setOrders(ordersRes.data);
      setProducts(prodRes.data);
      setError(null);
    } catch (err) {
      setError(extractErrorMessage(err, 'No se pudo cargar el panel de administración.'));
    }
  };

  useEffect(() => {
    if (initialized && user?.role === 'ROLE_ADMIN') {
      loadAll();
    }
  }, [initialized, user?.role]);

  if (!initialized) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-ink/60">
        Verificando permisos de administrador...
      </div>
    );
  }

  if (!user || user.role !== 'ROLE_ADMIN') {
    return <Navigate to="/login" replace />;
  }

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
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
    const slug =
      newName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') +
      '-' +
      Math.floor(Math.random() * 900 + 100);
    const sku = `PAT-${Math.floor(Math.random() * 90000 + 10000)}`;

    try {
      await api.post('/admin/products', {
        name: newName,
        slug,
        description: `Alimento ${newBrand} para ${newPetType === 'DOG' ? 'perro' : 'gato'}.`,
        petType: newPetType,
        lifeStage: newLifeStage,
        foodType: newFoodType,
        brand: newBrand,
        imageUrl:
          'https://images.unsplash.com/photo-1589924691995-400dc9ecc119?auto=format&fit=crop&w=800&q=80',
        active: true,
        variants: [
          {
            weightKg: Number(newWeight),
            sku,
            priceClp: Number(newPrice),
            subscriptionDiscountPercent: 10,
            stock: Number(newStock),
          },
        ],
      });
      setNewName('');
      setNewBrand('');
      notify('Producto creado en el catálogo.');
      await loadAll();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">
            Panel de Administración y Despacho
          </h1>
          <p className="text-xs text-ink/65">
            Gestión de catálogo, aprobación de transferencias y hoja de ruta Lun/Mié/Vie.
          </p>
        </div>

        <div className="flex gap-2 rounded-2xl border border-sage-200 bg-white p-1">
          {[
            { id: 'routes' as AdminTab, label: 'Hoja de Ruta (Lun/Mié/Vie)', icon: Truck },
            { id: 'orders' as AdminTab, label: 'Pedidos & Transferencias', icon: CheckCircle },
            { id: 'catalog' as AdminTab, label: 'Catálogo & Stock', icon: Package },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                tab === t.id ? 'bg-sage-500 text-white' : 'text-ink/75 hover:bg-oat'
              }`}
            >
              <t.icon className="h-4 w-4" />
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {toast && (
        <div className="mt-4 rounded-2xl border border-sage-200 bg-sage-50 p-3 text-xs font-bold text-sage-700">
          {toast}
        </div>
      )}
      {error && (
        <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs font-bold text-red-700">
          {error}
        </div>
      )}

      {/* TAB 1: HOJA DE RUTA */}
      {tab === 'routes' && routes && (
        <div className="mt-6 space-y-6">
          <div className="no-print flex items-center justify-between rounded-2xl border border-sage-200 bg-white p-4">
            <div className="text-xs text-ink/75">
              Mostrando despachos desde <strong>{routes.fromDate}</strong> hasta{' '}
              <strong>{routes.toDate}</strong> · Total programados:{' '}
              <strong>{routes.totalScheduledOrders}</strong>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sage-500 px-4 py-2 text-xs font-bold text-white hover:bg-sage-600"
            >
              <Printer className="h-4 w-4" />
              Imprimir hoja de ruta
            </button>
          </div>

          {routes.sheets.length === 0 ? (
            <div className="rounded-3xl border border-sage-200 bg-white p-8 text-center text-sm text-ink/60">
              No hay despachos programados para los próximos Lunes, Miércoles y Viernes.
            </div>
          ) : (
            routes.sheets.map((sheet) => (
              <div
                key={sheet.deliveryDate}
                className="overflow-hidden rounded-3xl border border-sage-200 bg-white shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-sage-200 bg-sage-50 px-6 py-4">
                  <div>
                    <h2 className="text-lg font-extrabold text-ink">
                      {sheet.dayLabelEs} ({sheet.deliveryDate})
                    </h2>
                    <p className="text-xs text-sage-700">
                      Ventana: {sheet.timeWindow} hrs · {sheet.totalOrders} paradas
                    </p>
                  </div>
                  <div className="flex gap-6 text-right text-xs">
                    <div>
                      <span className="block text-ink/60">Total despachado</span>
                      <span className="text-sm font-extrabold text-ink">
                        {formatClp(sheet.totalAmountClp)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-terracotta-600">Por cobrar en ruta</span>
                      <span className="text-sm font-extrabold text-terracotta-600">
                        {formatClp(sheet.totalToCollectOnRouteClp)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-sage-100">
                  {sheet.stops.map((stop, idx) => (
                    <div
                      key={stop.orderId}
                      className="flex flex-col justify-between gap-3 px-6 py-4 sm:flex-row sm:items-center"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-sage-500 text-xs font-extrabold text-white">
                            {idx + 1}
                          </span>
                          <span className="text-sm font-extrabold text-ink">
                            {stop.commune} — {stop.shippingAddress}
                          </span>
                          <span className="rounded-full bg-sand px-2 py-0.5 text-[11px] font-bold">
                            {stop.orderNumber}
                          </span>
                        </div>
                        <p className="text-xs text-ink/75">
                          <strong>{stop.customerName}</strong> · {stop.customerWhatsapp}
                        </p>
                        <p className="text-xs text-ink/65">
                          {stop.itemsSummary.join(' | ')}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right text-xs">
                          <span className="block font-bold text-ink">
                            {PAYMENT_METHOD_LABEL[stop.paymentMethod]}
                          </span>
                          {stop.amountToCollectClp > 0 ? (
                            <span className="font-extrabold text-terracotta-600">
                              Cobrar: {formatClp(stop.amountToCollectClp)}
                            </span>
                          ) : (
                            <span className="font-semibold text-sage-600">
                              {PAYMENT_STATUS_LABEL[stop.paymentStatus]}
                            </span>
                          )}
                        </div>
                        <a
                          href={`https://wa.me/${stop.customerWhatsapp.replace(/\D/g, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="no-print rounded-xl bg-sage-100 p-2 text-sage-700 hover:bg-sage-200"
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

      {/* TAB 2: PEDIDOS Y TRANSFERENCIAS */}
      {tab === 'orders' && (
        <div className="mt-6 space-y-3">
          {orders.map((order) => {
            const awaitingTransfer =
              order.payment?.paymentMethod === 'BANK_TRANSFER' &&
              order.payment?.status === 'AWAITING_VERIFICATION';

            return (
              <div
                key={order.id}
                className="flex flex-col justify-between gap-4 rounded-3xl border border-sage-200 bg-white p-5 shadow-xs lg:flex-row lg:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-ink">
                      {order.orderNumber}
                    </span>
                    <span className="rounded-full bg-sage-100 px-2.5 py-0.5 text-[11px] font-bold text-sage-700">
                      {ORDER_STATUS_LABEL[order.orderStatus]}
                    </span>
                    {order.payment && (
                      <span className="rounded-full bg-sand px-2.5 py-0.5 text-[11px] font-bold text-ink">
                        {PAYMENT_METHOD_LABEL[order.payment.paymentMethod]} ·{' '}
                        {PAYMENT_STATUS_LABEL[order.payment.status]}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-ink/75">
                    {order.customerName} ({order.customerEmail}) · Entrega:{' '}
                    <strong>{order.scheduledDeliveryDate}</strong> ·{' '}
                    {order.commune ?? 'Retiro tienda'}
                  </p>
                  {order.payment?.transferReceiptUrl && (
                    <p className="text-xs font-semibold text-terracotta-600">
                      Comprobante: {order.payment.transferReceiptUrl}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="mr-2 text-base font-extrabold text-ink">
                    {formatClp(order.totalClp)}
                  </span>

                  {awaitingTransfer && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleApproveTransfer(order.id)}
                        className="inline-flex items-center gap-1 rounded-xl bg-sage-500 px-3 py-2 text-xs font-bold text-white hover:bg-sage-600"
                      >
                        <CheckCircle className="h-3.5 w-3.5" />
                        Aprobar transferencia
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRejectTransfer(order.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Rechazar
                      </button>
                    </>
                  )}

                  <select
                    value={order.orderStatus}
                    onChange={(e) =>
                      handleStatusChange(order.id, e.target.value as OrderStatus)
                    }
                    className="rounded-xl border border-sage-200 bg-oat px-3 py-2 text-xs font-bold"
                  >
                    {Object.entries(ORDER_STATUS_LABEL).map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: CATÁLOGO */}
      {tab === 'catalog' && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateProduct}
            className="h-fit space-y-3 rounded-3xl border border-sage-200 bg-white p-5 lg:col-span-4"
          >
            <h2 className="flex items-center gap-2 text-base font-extrabold text-ink">
              <Plus className="h-4 w-4 text-sage-600" />
              Nuevo Producto
            </h2>
            <input
              required
              placeholder="Nombre del producto"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 text-xs"
            />
            <input
              required
              placeholder="Marca (ej. Orijen)"
              value={newBrand}
              onChange={(e) => setNewBrand(e.target.value)}
              className="w-full rounded-xl border border-sage-200 bg-oat px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-3 gap-2">
              <select
                value={newPetType}
                onChange={(e) => setNewPetType(e.target.value as PetType)}
                className="rounded-xl border border-sage-200 bg-oat px-2 py-2 text-xs"
              >
                <option value="DOG">Perro</option>
                <option value="CAT">Gato</option>
              </select>
              <select
                value={newLifeStage}
                onChange={(e) => setNewLifeStage(e.target.value as LifeStage)}
                className="rounded-xl border border-sage-200 bg-oat px-2 py-2 text-xs"
              >
                <option value="PUPPY">Cachorro</option>
                <option value="ADULT">Adulto</option>
                <option value="SENIOR">Senior</option>
              </select>
              <select
                value={newFoodType}
                onChange={(e) => setNewFoodType(e.target.value as FoodType)}
                className="rounded-xl border border-sage-200 bg-oat px-2 py-2 text-xs"
              >
                <option value="DRY">Seco</option>
                <option value="WET">Húmedo</option>
                <option value="BARF">BARF</option>
                <option value="SNACKS">Snacks</option>
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                required
                type="number"
                step="0.1"
                placeholder="Kg"
                value={newWeight}
                onChange={(e) => setNewWeight(e.target.value)}
                className="rounded-xl border border-sage-200 bg-oat px-3 py-2 text-xs"
              />
              <input
                required
                type="number"
                placeholder="Precio CLP"
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                className="rounded-xl border border-sage-200 bg-oat px-3 py-2 text-xs"
              />
              <input
                required
                type="number"
                placeholder="Stock"
                value={newStock}
                onChange={(e) => setNewStock(e.target.value)}
                className="rounded-xl border border-sage-200 bg-oat px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-sage-500 py-2.5 text-xs font-bold text-white hover:bg-sage-600"
            >
              Crear producto
            </button>
          </form>

          <div className="space-y-3 lg:col-span-8">
            {products.map((p) => (
              <div
                key={p.id}
                className="rounded-3xl border border-sage-200 bg-white p-4 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-extrabold text-ink">{p.name}</h3>
                    <p className="text-xs text-ink/60">
                      {p.brand} · {p.petType} · {p.lifeStage} · {p.foodType}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      p.active ? 'bg-sage-100 text-sage-700' : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {p.active ? 'Activo' : 'Inactivo'}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {p.variants.map((v) => (
                    <span
                      key={v.id}
                      className="rounded-xl border border-sage-200 bg-oat px-3 py-1.5 text-xs"
                    >
                      <strong>{formatWeight(v.weightKg)}</strong> · {formatClp(v.priceClp)} ·
                      Stock: <strong>{v.stock}</strong>
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
