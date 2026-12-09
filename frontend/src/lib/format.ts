import type {
  DeliveryStatus,
  FoodType,
  LifeStage,
  OrderResponse,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PetType,
} from '../types/api';
import { STORE_WHATSAPP } from './api';
import { normalizeWhatsappDigits } from './tenant';
import { useTenantStore } from '../store/useTenantStore';

export const FREE_SHIPPING_THRESHOLD_CLP = 45000;
export const STANDARD_SHIPPING_CLP = 3990;

export const RM_COMMUNES = [
  'Providencia',
  'Las Condes',
  'Ñuñoa',
  'Vitacura',
  'La Reina',
  'Lo Barnechea',
  'Santiago Centro',
  'Macul',
  'Peñalolén',
  'La Florida',
  'San Miguel',
  'Independencia',
  'Recoleta',
  'Maipú',
  'Puente Alto',
];

export function formatClp(amount: number): string {
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatWeight(weightKg: number): string {
  return weightKg < 1
    ? `${Math.round(weightKg * 1000)} g`
    : `${Number.isInteger(weightKg) ? weightKg : weightKg.toFixed(1)} kg`;
}

export const PET_TYPE_LABEL: Record<PetType, string> = {
  DOG: 'Perro',
  CAT: 'Gato',
};

export const LIFE_STAGE_LABEL: Record<LifeStage, string> = {
  PUPPY: 'Cachorro / Kitten',
  ADULT: 'Adulto',
  SENIOR: 'Senior',
};

export const FOOD_TYPE_LABEL: Record<FoodType, string> = {
  DRY: 'Alimento Seco',
  WET: 'Húmedo',
  BARF: 'Dieta BARF',
  SNACKS: 'Snacks',
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  WEBPAY_PLUS: 'Webpay Plus (Débito / Crédito)',
  BANK_TRANSFER: 'Transferencia Bancaria',
  CASH_ON_DELIVERY: 'Efectivo contra entrega',
  POS_ON_DELIVERY: 'Redcompra / POS móvil en entrega',
  DIGITAL_WALLET: 'Billetera Digital (Mach / Tenpo / Apple / Google Pay)',
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  PENDING: 'Pendiente',
  APPROVED: 'Aprobado',
  REJECTED: 'Rechazado',
  AWAITING_VERIFICATION: 'Por verificar',
};

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  CREATED: 'Creado',
  CONFIRMED: 'Confirmado',
  PREPARING: 'En preparación',
  OUT_FOR_DELIVERY: 'En ruta',
  DELIVERED: 'Entregado',
  CANCELLED: 'Anulado',
  REFUNDED: 'Devuelto',
};

export const DELIVERY_STATUS_LABEL: Record<DeliveryStatus, string> = {
  PENDING: 'Pendiente',
  PREPARING: 'En preparación',
  OUT_FOR_DELIVERY: 'En reparto',
  DELIVERED: 'Entregado',
};

export const DELIVERY_STATUS_STEPS: Array<{ key: DeliveryStatus; label: string }> = [
  { key: 'PENDING', label: 'Pendiente' },
  { key: 'PREPARING', label: 'En preparación' },
  { key: 'OUT_FOR_DELIVERY', label: 'En reparto' },
  { key: 'DELIVERED', label: 'Entregado' },
];

export function formatVariantTierLabel(weightKg: number): string {
  return weightKg >= 10 ? 'Saco / Mayorista' : 'Por Kilo / Formato';
}

export function formatPricePerKg(priceClp: number, weightKg: number): string | null {
  if (!weightKg || weightKg <= 0) return null;
  const perKg = Math.round(priceClp / weightKg);
  return `${formatClp(perKg)}/kg`;
}

export function isFrozenColdChainProduct(
  name?: string | null,
  categoryName?: string | null
): boolean {
  return /barf|congelado/i.test(`${name ?? ''} ${categoryName ?? ''}`);
}

export function buildDriverRouteWhatsappUrl(order: OrderResponse): string {
  const { name } = useTenantStore.getState();
  const storeName = name || 'Tienda Online';

  const deliveryTarget =
    order.deliveryType === 'STORE_PICKUP'
      ? `Retiro en tienda (${order.shippingAddress ?? 'Local'})`
      : `${order.shippingAddress ?? ''}, ${order.commune ?? ''}`;

  const itemsText = order.items
    .map((i) => `- ${i.quantity}x ${i.productName} (${formatWeight(i.weightKg)})`)
    .join('\n');

  const paymentNote =
    order.payment &&
    (order.payment.paymentMethod === 'CASH_ON_DELIVERY' ||
      order.payment.paymentMethod === 'POS_ON_DELIVERY') &&
    order.payment.status !== 'APPROVED'
      ? `POR COBRAR EN ENTREGA: ${formatClp(order.totalClp)}`
      : `Pagado (${formatClp(order.totalClp)})`;

  const mapsParts = [order.shippingAddress?.trim(), order.commune?.trim(), 'Chile'].filter(Boolean);
  const mapsLine =
    order.deliveryType !== 'STORE_PICKUP' && mapsParts.length > 1
      ? `Ubicación Maps: https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          mapsParts.join(', ')
        )}`
      : null;

  const lines = [
    `*HOJA DE RUTA - ${storeName}*`,
    `*Pedido:* ${order.orderNumber}`,
    `*Cliente:* ${order.customerName} (${order.customerWhatsapp})`,
    `*Dirección:* ${deliveryTarget}`,
    ...(mapsLine ? [mapsLine] : []),
    `*Fecha:* ${order.scheduledDeliveryDate} (${order.deliveryTimeWindow})`,
    '',
    '*Detalle:*',
    itemsText,
    '',
    `*Total:* ${formatClp(order.totalClp)} · ${paymentNote}`,
  ];

  if (order.deliveryNotes?.trim()) {
    lines.push(`*Notas:* ${order.deliveryNotes.trim()}`);
  }

  if (order.deliveryToken) {
    const baseOrigin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://tienda.fodtech.cl';
    lines.push('');
    lines.push(`*Confirmar entrega y cobro aquí:* ${baseOrigin}/reparto/${order.deliveryToken}`);
  }

  let cleanDriverPhone = (order.driverPhone ?? '').replace(/\D/g, '');
  if (cleanDriverPhone.length === 9) {
    cleanDriverPhone = `56${cleanDriverPhone}`;
  }
  const prefix = cleanDriverPhone.length >= 8 ? `https://wa.me/${cleanDriverPhone}` : 'https://wa.me/';
  return `${prefix}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function formatPaymentTypeCode(code: string | null): string {
  switch (code) {
    case 'VD':
      return 'Tarjeta de Débito (Redcompra)';
    case 'VN':
      return 'Tarjeta de Crédito (Sin cuotas)';
    case 'VC':
      return 'Crédito en cuotas';
    case 'SI':
      return '3 cuotas sin interés';
    case 'S2':
      return '2 cuotas sin interés';
    case 'NC':
      return 'N cuotas sin interés';
    case 'VP':
      return 'Tarjeta Prepago';
    default:
      return code || 'Transbank';
  }
}

export function isValidChileanWhatsapp(phone: string): boolean {
  return /^\+569\d{8}$/.test(phone.trim());
}

export function buildOrderTrackingPath(
  orderNumber: string,
  trackingToken?: string | null
): string {
  const basePath = `/seguimiento/${encodeURIComponent(orderNumber)}`;
  const cleanToken = trackingToken?.trim();
  return cleanToken ? `${basePath}?token=${encodeURIComponent(cleanToken)}` : basePath;
}

export function buildOrderTrackingAbsoluteUrl(
  orderNumber: string,
  trackingToken?: string | null
): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://tienda.fodtech.cl';
  return `${origin}${buildOrderTrackingPath(orderNumber, trackingToken)}`;
}

export function buildWhatsappOrderUrl(order: OrderResponse): string {
  const deliveryLine =
    order.deliveryType === 'STORE_PICKUP'
      ? `Retiro en tienda (${order.shippingAddress ?? 'Av. Providencia 1840'})`
      : `Despacho a ${order.shippingAddress ?? ''}, ${order.commune ?? ''}`;

  const itemsText = order.items
    .map(
      (i) =>
        `• ${i.quantity}x ${i.productName} (${formatWeight(i.weightKg)})${
          i.isSubscription ? ' [Suscripción]' : ''
        } - ${formatClp(i.lineTotalClp)}`
    )
    .join('\n');

  const paymentLabel = order.payment
    ? `${PAYMENT_METHOD_LABEL[order.payment.paymentMethod]} (${PAYMENT_STATUS_LABEL[order.payment.status]})`
    : 'Por confirmar';

  const { name, whatsappNumber } = useTenantStore.getState();
  const storeName = name || 'Tienda Online';

  const message = [
    `*Resumen de Pedido ${order.orderNumber}*`,
    `Hola *${storeName}*, acabo de realizar este pedido:`,
    '',
    itemsText,
    '',
    `*Entrega:* ${deliveryLine}`,
    `*Fecha programada:* ${order.scheduledDeliveryDate} (${order.deliveryTimeWindow})`,
    `*Pago:* ${paymentLabel}`,
    `*Total:* ${formatClp(order.totalClp)}`,
    ...(order.trackingToken
      ? [`*Seguimiento:* ${buildOrderTrackingAbsoluteUrl(order.orderNumber, order.trackingToken)}`]
      : []),
    '',
    `Cliente: ${order.customerName} (${order.customerWhatsapp})`,
  ].join('\n');

  const cleanNumber = normalizeWhatsappDigits(whatsappNumber, STORE_WHATSAPP);
  return `https://wa.me/${cleanNumber}?text=${encodeURIComponent(message)}`;
}
