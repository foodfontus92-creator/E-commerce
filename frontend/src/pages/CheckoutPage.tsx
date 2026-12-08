import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  CreditCard,
  Landmark,
  Banknote,
  Smartphone,
  Wallet,
  Copy,
  Check,
  AlertCircle,
  Lock,
  Store,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import { api, extractErrorMessage } from '../lib/api';
import {
  formatClp,
  formatWeight,
  isValidChileanWhatsapp,
} from '../lib/format';
import {
  CHILE_REGIONS,
  findRegionByCommune,
  getCommunesForRegion,
} from '../data/chileLocations';
import { useCartStore, computeCartTotals } from '../store/useCartStore';
import { useAuthStore } from '../store/useAuthStore';
import { useTenantStore } from '../store/useTenantStore';
import { canPurchaseWithRole } from '../lib/roles';
import { DeliverySlotPicker } from '../components/DeliverySlotPicker';
import type {
  BankDetailsResponse,
  CartValidationResponse,
  DeliveryType,
  OrderResponse,
  PaymentMethod,
  ValidateCouponResponse,
  WebpayInitResponse,
} from '../types/api';

function todaySantiagoIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function CheckoutPage() {
  const navigate = useNavigate();
  const items = useCartStore((s) => s.items);
  const clearCart = useCartStore((s) => s.clearCart);
  const user = useAuthStore((s) => s.user);
  const authInitialized = useAuthStore((s) => s.initialized);
  const webpayEnabled = useTenantStore((s) => s.webpayEnabled);
  const storeShippingCostClp = useTenantStore((s) => s.shippingCostClp);
  const freeShippingThresholdClp = useTenantStore((s) => s.freeShippingThresholdClp);
  const deliveryTimeWindow = useTenantStore((s) => s.deliveryTimeWindow);
  const pickupAddress = useTenantStore((s) => s.pickupAddress);
  const deliveryDaysLabel = useTenantStore((s) => s.deliveryDaysLabel);
  const deliveryDaysOfWeek = useTenantStore((s) => s.deliveryDaysOfWeek);
  const bankTransferInfo = useTenantStore((s) => s.bankTransferInfo);

  const [customerName, setCustomerName] = useState(user?.fullName ?? '');
  const [customerEmail, setCustomerEmail] = useState(user?.email ?? '');
  const [customerWhatsapp, setCustomerWhatsapp] = useState(user?.phoneWhatsapp ?? '+569');
  const [deliveryType, setDeliveryType] = useState<DeliveryType>('DELIVERY');
  const [shippingAddress, setShippingAddress] = useState(user?.address ?? '');
  const [region, setRegion] = useState(() => findRegionByCommune(user?.commune));
  const [commune, setCommune] = useState(() => user?.commune ?? 'Providencia');
  const [scheduledDeliveryDate, setScheduledDeliveryDate] = useState('');
  const [pickupDate, setPickupDate] = useState(todaySantiagoIso());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(() =>
    webpayEnabled ? 'WEBPAY_PLUS' : 'BANK_TRANSFER'
  );
  const [walletProvider, setWalletProvider] = useState('MACH');
  const [transferReceiptUrl, setTransferReceiptUrl] = useState('');
  const [bankDetails, setBankDetails] = useState<BankDetailsResponse | null>(null);
  const [copiedBank, setCopiedBank] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Cupón promocional
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<ValidateCouponResponse | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);

  const [cartValidation, setCartValidation] = useState<CartValidationResponse | null>(null);
  const [validatingCart, setValidatingCart] = useState(false);

  useEffect(() => {
    if (!webpayEnabled && paymentMethod === 'WEBPAY_PLUS') {
      setPaymentMethod('BANK_TRANSFER');
    }
  }, [webpayEnabled, paymentMethod]);

  useEffect(() => {
    api
      .get<BankDetailsResponse>('/payments/bank-details')
      .then((res) => setBankDetails(res.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (items.length === 0) {
      setCartValidation(null);
      return;
    }
    let active = true;
    setValidatingCart(true);
    api
      .post<CartValidationResponse>('/orders/cart/validate', {
        deliveryType,
        couponCode: appliedCoupon?.code || undefined,
        items: items.map((i) => ({
          variantId: i.variantId,
          quantity: i.quantity,
          isSubscription: i.isSubscription,
        })),
      })
      .then((res) => {
        if (active) setCartValidation(res.data);
      })
      .catch(() => {
        if (active) setCartValidation(null);
      })
      .finally(() => {
        if (active) setValidatingCart(false);
      });

    return () => {
      active = false;
    };
  }, [items, deliveryType, appliedCoupon?.code]);

  const isStorePickup = deliveryType === 'STORE_PICKUP';
  const totals = computeCartTotals(items, isStorePickup);
  const displaySubtotalClp = cartValidation?.subtotalClp ?? totals.subtotalClp;
  const couponDiscountClp = cartValidation
    ? cartValidation.discountClp
    : (appliedCoupon?.discountClp ?? 0);
  const discountedSubtotalClp = Math.max(0, displaySubtotalClp - couponDiscountClp);
  const effectiveShippingClp = cartValidation
    ? cartValidation.shippingCostClp
    : isStorePickup || discountedSubtotalClp >= freeShippingThresholdClp
    ? 0
    : storeShippingCostClp;
  const finalTotalClp = cartValidation
    ? cartValidation.totalClp
    : discountedSubtotalClp + effectiveShippingClp;

  const isAdminRole = !canPurchaseWithRole(user?.role);

  if (!authInitialized) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center text-sm text-ink/60">
        Verificando sesión...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login?redirect=/checkout" replace />;
  }

  if (isAdminRole) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-amber-200 bg-white p-8 shadow-sm">
          <h1 className="text-xl font-extrabold text-ink">Vista previa de administrador</h1>
          <p className="mt-2 text-sm text-ink/70">
            Las cuentas administrativas ({user.role}) operan en modo vista previa y no pueden confirmar pedidos en la vitrina.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              disabled
              className="cursor-not-allowed rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3 text-sm font-bold text-amber-800"
            >
              Vista previa de administrador
            </button>
            <Link
              to={user.role === 'ROLE_SUPER_ADMIN' ? '/superadmin' : '/admin'}
              className="inline-block rounded-2xl bg-sage-500 px-6 py-3 text-sm font-bold text-white"
            >
              Ir al Panel de Control
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="text-2xl font-extrabold text-ink">Tu carrito está vacío</h1>
        <p className="mt-2 text-sm text-ink/70">
          Agrega productos del catálogo antes de pasar por caja.
        </p>
        <Link
          to="/"
          className="mt-6 inline-block rounded-2xl bg-sage-500 px-6 py-3 text-sm font-bold text-white"
        >
          Volver al catálogo
        </Link>
      </div>
    );
  }

  const handleCopyBankData = async () => {
    const customInfo = bankTransferInfo?.trim();
    if (!customInfo && !bankDetails) return;
    const text = customInfo
      ? `${customInfo}\nMonto: ${formatClp(finalTotalClp)}`
      : [
          `Banco: ${bankDetails!.bankName}`,
          `Tipo: ${bankDetails!.accountType}`,
          `N° Cuenta: ${bankDetails!.accountNumber}`,
          `Titular: ${bankDetails!.accountHolder}`,
          `RUT: ${bankDetails!.accountRut}`,
          `Correo: ${bankDetails!.accountEmail}`,
          `Monto: ${formatClp(finalTotalClp)}`,
        ].join('\n');
    await navigator.clipboard.writeText(text);
    setCopiedBank(true);
    setTimeout(() => setCopiedBank(false), 2000);
  };

  const submitHiddenWebpayForm = (url: string, tokenWs: string) => {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = url;
    form.style.display = 'none';

    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = 'token_ws';
    input.value = tokenWs;

    form.appendChild(input);
    document.body.appendChild(form);
    form.submit();
  };

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setValidatingCoupon(true);
    setCouponError(null);
    try {
      const { data } = await api.post<ValidateCouponResponse>('/coupons/validate', {
        code,
        subtotalClp: totals.subtotalClp,
      });
      setAppliedCoupon(data);
      setCouponInput(data.code);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(extractErrorMessage(err, 'Cupón inválido o no aplicable.'));
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isValidChileanWhatsapp(customerWhatsapp)) {
      setError('El WhatsApp debe tener formato chileno válido: +569XXXXXXXX (12 caracteres).');
      return;
    }

    const effectiveDate = isStorePickup ? pickupDate : scheduledDeliveryDate;
    if (!effectiveDate) {
      setError('Debes seleccionar una fecha de despacho o retiro.');
      return;
    }
    if (!isStorePickup && !shippingAddress.trim()) {
      setError('Debes ingresar la dirección de entrega.');
      return;
    }

    setSubmitting(true);
    try {
      const { data: order } = await api.post<OrderResponse>('/orders', {
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        customerWhatsapp: customerWhatsapp.trim(),
        deliveryType,
        shippingAddress: isStorePickup ? undefined : shippingAddress.trim(),
        commune: isStorePickup ? undefined : commune,
        scheduledDeliveryDate: effectiveDate,
        paymentMethod,
        walletProvider: paymentMethod === 'DIGITAL_WALLET' ? walletProvider : undefined,
        transferReceiptUrl:
          paymentMethod === 'BANK_TRANSFER' && transferReceiptUrl.trim()
            ? transferReceiptUrl.trim()
            : undefined,
        couponCode: appliedCoupon?.code || undefined,
        items: items.map((i) => ({
          variantId: i.variantId,
          quantity: i.quantity,
          isSubscription: i.isSubscription,
        })),
      });

      if (paymentMethod === 'WEBPAY_PLUS') {
        const { data: webpay } = await api.post<WebpayInitResponse>('/payments/webpay/init', {
          orderId: order.id,
        });
        submitHiddenWebpayForm(webpay.url, webpay.tokenWs);
        return;
      }

      clearCart();
      navigate(`/checkout/confirmation/${order.orderNumber}`);
    } catch (err) {
      setError(extractErrorMessage(err, 'No pudimos procesar tu pedido. Revisa los datos.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6">
        <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">Finalizar Compra</h1>
        <p className="mt-1 text-sm text-ink/65">
          Programa tu despacho Lunes, Miércoles o Viernes y elige tu medio de pago.
        </p>
      </div>

      {error && (
        <div className="mb-6 flex items-center gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {/* 1. Datos de contacto */}
          <section className="rounded-3xl border border-sage-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-extrabold text-ink">1. Datos de contacto</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-ink/75">Nombre completo</label>
                <input
                  required
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Ej. Valentina Muñoz"
                  className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3.5 py-2.5 text-sm focus:border-sage-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-ink/75">Correo electrónico</label>
                <input
                  required
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="nombre@correo.cl"
                  className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3.5 py-2.5 text-sm focus:border-sage-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-ink/75">
                  WhatsApp (+569XXXXXXXX)
                </label>
                <input
                  required
                  type="tel"
                  value={customerWhatsapp}
                  onChange={(e) => setCustomerWhatsapp(e.target.value)}
                  placeholder="+56912345678"
                  className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3.5 py-2.5 text-sm focus:border-sage-500 focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* 2. Entrega y corte horario */}
          <section className="rounded-3xl border border-sage-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-extrabold text-ink">
              2. Tipo de entrega y fecha programada
            </h2>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setDeliveryType('DELIVERY')}
                className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition ${
                  !isStorePickup
                    ? 'border-sage-600 bg-sage-50 text-ink'
                    : 'border-sage-200 bg-oat text-ink/75'
                }`}
              >
                <Truck className="h-5 w-5 text-sage-600" />
                <div>
                  <span className="block text-sm font-extrabold">Despacho a domicilio</span>
                  <span className="block text-xs text-ink/65">
                    {deliveryDaysLabel || 'Lun / Mié / Vie'} · {deliveryTimeWindow} hrs
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setDeliveryType('STORE_PICKUP')}
                className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition ${
                  isStorePickup
                    ? 'border-sage-600 bg-sage-50 text-ink'
                    : 'border-sage-200 bg-oat text-ink/75'
                }`}
              >
                <Store className="h-5 w-5 text-terracotta-500" />
                <div>
                  <span className="block text-sm font-extrabold">Retiro en tienda ($0)</span>
                  <span className="block text-xs text-ink/65">
                    {pickupAddress}
                  </span>
                </div>
              </button>
            </div>

            <p className="mt-3 rounded-xl bg-oat px-3.5 py-2 text-[11px] font-semibold text-ink/75">
              Tarifa despacho a domicilio: <strong>{formatClp(storeShippingCostClp)}</strong> · Envío
              gratis desde <strong>{formatClp(freeShippingThresholdClp)}</strong>.
            </p>

            {!isStorePickup ? (
              <div className="mt-5 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-ink/75">Región</label>
                    <select
                      value={region}
                      onChange={(e) => {
                        const nextRegion = e.target.value;
                        setRegion(nextRegion);
                        setCommune(getCommunesForRegion(nextRegion)[0] ?? '');
                      }}
                      className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3.5 py-2.5 text-sm font-semibold focus:border-sage-500 focus:outline-none"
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
                      className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3.5 py-2.5 text-sm font-semibold focus:border-sage-500 focus:outline-none"
                    >
                      {getCommunesForRegion(region).map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-ink/75">
                      Dirección (Calle, número, depto)
                    </label>
                    <input
                      required
                      type="text"
                      value={shippingAddress}
                      onChange={(e) => setShippingAddress(e.target.value)}
                      placeholder="Ej. Av. Pocuro 2145, Depto 302"
                      className="mt-1 w-full rounded-xl border border-sage-200 bg-oat px-3.5 py-2.5 text-sm focus:border-sage-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-bold text-ink/75">
                    Selecciona tu fecha de reparto disponible
                  </label>
                  <DeliverySlotPicker
                    selectedDate={scheduledDeliveryDate}
                    onSelectDate={setScheduledDeliveryDate}
                    deliveryDaysOfWeek={deliveryDaysOfWeek}
                  />
                </div>
              </div>
            ) : (
              <div className="mt-5 rounded-2xl border border-sage-200 bg-oat p-4">
                <label className="block text-xs font-bold text-ink/75">
                  Fecha estimada de retiro en {pickupAddress} (10:00 - 19:00 hrs)
                </label>
                <input
                  required
                  type="date"
                  min={todaySantiagoIso()}
                  value={pickupDate}
                  onChange={(e) => setPickupDate(e.target.value)}
                  className="mt-2 rounded-xl border border-sage-200 bg-white px-3.5 py-2 text-sm font-semibold focus:border-sage-500 focus:outline-none"
                />
              </div>
            )}
          </section>

          {/* 3. Medio de pago */}
          <section className="rounded-3xl border border-sage-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-extrabold text-ink">3. Medio de pago</h2>

            <div className="mt-4 space-y-2.5">
              {[
                ...(webpayEnabled
                  ? [
                      {
                        id: 'WEBPAY_PLUS' as PaymentMethod,
                        title: 'Webpay Plus (Transbank)',
                        desc: 'Tarjetas de Débito (Redcompra), Crédito y Prepago en cuotas.',
                        icon: CreditCard,
                      },
                    ]
                  : []),
                {
                  id: 'BANK_TRANSFER' as PaymentMethod,
                  title: 'Transferencia Bancaria Directa',
                  desc: 'Transfiere a nuestra cuenta y adjunta el comprobante para verificación.',
                  icon: Landmark,
                },
                {
                  id: 'CASH_ON_DELIVERY' as PaymentMethod,
                  title: 'Efectivo contra entrega',
                  desc: 'Paga directamente al repartidor al recibir tu pedido en ruta.',
                  icon: Banknote,
                },
                {
                  id: 'POS_ON_DELIVERY' as PaymentMethod,
                  title: 'POS móvil / Redcompra al recibir',
                  desc: 'Pagas con tarjeta en el POS inalámbrico de nuestro repartidor.',
                  icon: Smartphone,
                },
                {
                  id: 'DIGITAL_WALLET' as PaymentMethod,
                  title: 'Billetera Digital (Mach / Tenpo / Apple Pay / Google Pay)',
                  desc: 'Pago rápido desde tu billetera favorita.',
                  icon: Wallet,
                },
              ].map((method) => {
                const selected = paymentMethod === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => setPaymentMethod(method.id)}
                    className={`flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition ${
                      selected
                        ? 'border-sage-600 bg-sage-50'
                        : 'border-sage-200 bg-oat/50 hover:border-sage-400'
                    }`}
                  >
                    <method.icon
                      className={`mt-0.5 h-5 w-5 shrink-0 ${
                        selected ? 'text-sage-600' : 'text-ink/50'
                      }`}
                    />
                    <div className="flex-1">
                      <span className="block text-sm font-extrabold text-ink">
                        {method.title}
                      </span>
                      <span className="block text-xs text-ink/65">{method.desc}</span>
                    </div>
                    <div
                      className={`mt-1 h-4 w-4 rounded-full border-2 ${
                        selected ? 'border-sage-600 bg-sage-600' : 'border-sage-300'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            {paymentMethod === 'BANK_TRANSFER' && (Boolean(bankTransferInfo?.trim()) || bankDetails) && (
              <div className="mt-4 rounded-2xl border border-sage-200 bg-sage-50 p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-sage-700">
                    Datos para Transferencia Electrónica
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyBankData}
                    className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 font-bold text-sage-700 shadow-xs hover:bg-sage-100"
                  >
                    {copiedBank ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedBank ? 'Copiado' : 'Copiar datos'}</span>
                  </button>
                </div>
                {bankTransferInfo?.trim() ? (
                  <div className="mt-3 whitespace-pre-line rounded-xl bg-white/90 px-3.5 py-2.5 font-mono text-xs text-ink/85">
                    {bankTransferInfo}
                  </div>
                ) : (
                  bankDetails && (
                    <dl className="mt-3 grid grid-cols-2 gap-y-1.5 text-ink/80">
                      <dt className="font-semibold">Banco:</dt>
                      <dd>{bankDetails.bankName}</dd>
                      <dt className="font-semibold">Tipo:</dt>
                      <dd>{bankDetails.accountType}</dd>
                      <dt className="font-semibold">N° Cuenta:</dt>
                      <dd className="font-mono font-bold">{bankDetails.accountNumber}</dd>
                      <dt className="font-semibold">Titular / RUT:</dt>
                      <dd>
                        {bankDetails.accountHolder} ({bankDetails.accountRut})
                      </dd>
                      <dt className="font-semibold">Email aviso:</dt>
                      <dd>{bankDetails.accountEmail}</dd>
                    </dl>
                  )
                )}
                <p className="mt-3 rounded-xl bg-white/80 px-3 py-2 text-[11px] font-semibold text-ink/75">
                  El pedido quedará reservado sujeto a verificación de la transferencia por el
                  administrador de la tienda.
                </p>
                <div className="mt-3">
                  <label className="block font-bold text-ink/75">
                    Enlace o N° de comprobante (opcional, también puedes subirlo después)
                  </label>
                  <input
                    type="text"
                    value={transferReceiptUrl}
                    onChange={(e) => setTransferReceiptUrl(e.target.value)}
                    placeholder="Ej. Comprobante #884920 o URL de imagen"
                    className="mt-1 w-full rounded-xl border border-sage-200 bg-white px-3 py-2 text-xs focus:border-sage-500 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {paymentMethod === 'DIGITAL_WALLET' && (
              <div className="mt-4 rounded-2xl border border-sage-200 bg-oat p-4">
                <label className="block text-xs font-bold text-ink/75">
                  Selecciona tu billetera digital
                </label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {['MACH', 'TENPO', 'APPLE_PAY', 'GOOGLE_PAY'].map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setWalletProvider(w)}
                      className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                        walletProvider === w
                          ? 'border-sage-600 bg-sage-500 text-white'
                          : 'border-sage-200 bg-white text-ink'
                      }`}
                    >
                      {w.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Resumen lateral */}
        <aside className="lg:col-span-5">
          <div className="sticky top-28 rounded-3xl border border-sage-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-extrabold text-ink">Resumen del Pedido</h2>

            <div className="mt-4 divide-y divide-sage-100">
              {items.map((item) => {
                const unitPrice = item.isSubscription
                  ? item.subscriptionPriceClp
                  : item.priceClp;
                return (
                  <div
                    key={`${item.variantId}-${item.isSubscription}`}
                    className="flex items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-ink">
                        {item.quantity}x {item.productName}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-ink/60">
                        <span>{formatWeight(item.weightKg)}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                            item.isSubscription
                              ? 'bg-terracotta-50 text-terracotta-600'
                              : 'bg-sand text-ink/75'
                          }`}
                        >
                          {item.isSubscription
                            ? `Suscripción Mensual (-${item.subscriptionDiscountPercent}% dcto.)`
                            : 'Compra Única'}
                        </span>
                      </div>
                    </div>
                    <span className="shrink-0 font-bold text-ink">
                      {formatClp(unitPrice * item.quantity)}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Cupón de descuento */}
            <div className="mt-4 border-t border-sage-100 pt-4">
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-ink/75">
                <Tag className="h-3.5 w-3.5 text-sage-600" />
                ¿Tienes un código de descuento?
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="EJ: BIENVENIDA10"
                  disabled={Boolean(appliedCoupon)}
                  className="flex-1 rounded-xl border border-sage-200 bg-oat px-3 py-2 font-mono text-xs uppercase focus:border-sage-500 focus:outline-none disabled:opacity-60"
                />
                {appliedCoupon ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedCoupon(null);
                      setCouponInput('');
                      setCouponError(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700"
                  >
                    <X className="h-3.5 w-3.5" />
                    Quitar
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={validatingCoupon || !couponInput.trim()}
                    onClick={() => void handleApplyCoupon()}
                    className="rounded-xl bg-sage-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-sage-600 disabled:opacity-50"
                  >
                    {validatingCoupon ? '...' : 'Aplicar'}
                  </button>
                )}
              </div>
              {appliedCoupon && (
                <p className="mt-1.5 text-[11px] font-bold text-emerald-700">
                  Cupón {appliedCoupon.code} aplicado: -{formatClp(appliedCoupon.discountClp)}
                </p>
              )}
              {couponError && (
                <p className="mt-1.5 text-[11px] font-semibold text-red-600">{couponError}</p>
              )}
            </div>

            <div className="mt-4 space-y-2 border-t border-sage-200 pt-4 text-sm">
              {totals.subscriptionSavingsClp > 0 && (
                <div className="flex justify-between text-xs font-bold text-terracotta-600">
                  <span>Ahorro suscripción</span>
                  <span>-{formatClp(totals.subscriptionSavingsClp)}</span>
                </div>
              )}
              <div className="flex justify-between text-ink/75">
                <span>Subtotal</span>
                <span className="font-semibold">{formatClp(displaySubtotalClp)}</span>
              </div>
              {couponDiscountClp > 0 && (
                <div className="flex justify-between text-xs font-bold text-emerald-700">
                  <span>Cupón ({appliedCoupon?.code})</span>
                  <span>-{formatClp(couponDiscountClp)}</span>
                </div>
              )}
              <div className="flex justify-between text-ink/75">
                <span>Costo de envío</span>
                <span className="font-semibold">
                  {effectiveShippingClp === 0 ? 'Gratis' : formatClp(effectiveShippingClp)}
                </span>
              </div>
              <div className="flex justify-between border-t border-sage-100 pt-3 text-lg font-extrabold text-ink">
                <span>Total a pagar</span>
                <span>{formatClp(finalTotalClp)}</span>
              </div>
            </div>

            {cartValidation && !cartValidation.valid && (
              <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
                <p className="font-extrabold">Revisa el stock disponible antes de confirmar:</p>
                <ul className="mt-1 list-disc pl-4">
                  {cartValidation.items
                    .filter((l) => !l.available)
                    .map((l) => (
                      <li key={l.variantId}>
                        {l.productName || 'Producto'}: {l.message}
                      </li>
                    ))}
                </ul>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || validatingCart || (cartValidation !== null && !cartValidation.valid)}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-terracotta-500 px-6 py-4 text-sm font-extrabold text-white shadow-md transition hover:bg-terracotta-600 disabled:opacity-60"
            >
              <Lock className="h-4 w-4" />
              <span>
                {submitting
                  ? 'Procesando pedido...'
                  : paymentMethod === 'WEBPAY_PLUS'
                  ? `Pagar ${formatClp(finalTotalClp)} con Webpay Plus`
                  : `Confirmar pedido (${formatClp(finalTotalClp)})`}
              </span>
            </button>
            <p className="mt-3 text-center text-[11px] text-ink/55">
              Transacción validada en tiempo real con reglas de corte 14:00 hrs Santiago.
            </p>
            <p className="mt-1.5 text-center text-[11px] text-ink/65">
              Al confirmar aceptas nuestras{' '}
              <Link to="/politicas" className="font-bold text-sage-700 underline hover:text-sage-600">
                Políticas de Despacho y Devoluciones
              </Link>
              .
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
}
