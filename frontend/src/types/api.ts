export type Role = 'ROLE_CUSTOMER' | 'ROLE_OPERATOR' | 'ROLE_ADMIN' | 'ROLE_SUPER_ADMIN';
export type PetType = 'DOG' | 'CAT';
export type LifeStage = 'PUPPY' | 'ADULT' | 'SENIOR';
export type FoodType = 'DRY' | 'WET' | 'BARF' | 'SNACKS';
export type DeliveryType = 'DELIVERY' | 'STORE_PICKUP';
export type DeliveryDay = 'MONDAY' | 'WEDNESDAY' | 'FRIDAY';

export type OrderStatus =
  | 'CREATED'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REFUNDED';

export type DeliveryStatus =
  | 'PENDING'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED';

export type PaymentMethod =
  | 'WEBPAY_PLUS'
  | 'BANK_TRANSFER'
  | 'CASH_ON_DELIVERY'
  | 'POS_ON_DELIVERY'
  | 'DIGITAL_WALLET';

export type PaymentStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'AWAITING_VERIFICATION';

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  phoneWhatsapp: string;
  role: Role;
  address: string | null;
  commune: string | null;
}

export interface AuthSessionResponse {
  user: UserProfile;
  accessExpiresInMs: number;
}

export interface ProductVariant {
  id: string;
  weightKg: number;
  sku: string;
  priceClp: number;
  subscriptionDiscountPercent: number;
  subscriptionPriceClp: number;
  stock: number;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  petType: PetType;
  lifeStage: LifeStage;
  foodType: FoodType;
  brand: string;
  imageUrl: string;
  active: boolean;
  featured: boolean;
  categoryId: string | null;
  categoryName: string | null;
  variants: ProductVariant[];
  tags?: CatalogTagItem[];
}

export interface DeliverySlot {
  date: string;
  dayNameEs: string;
  labelEs: string;
  timeWindow: string;
  remainingSlots: number;
  maxSlots: number;
  sameDay: boolean;
}

export interface DeliverySlotsResponse {
  currentSantiagoTime: string;
  cutoffTime: string;
  sameDayCutoffPassed: boolean;
  ruleSummary: string;
  slots: DeliverySlot[];
}

export interface OrderItemResponse {
  id: string;
  variantId: string;
  productName: string;
  brand: string;
  weightKg: number;
  sku: string;
  quantity: number;
  unitPriceClp: number;
  lineTotalClp: number;
  isSubscription: boolean;
}

export interface PaymentSummaryResponse {
  id: string;
  paymentMethod: PaymentMethod;
  status: PaymentStatus;
  amountClp: number;
  webpayToken: string | null;
  authorizationCode: string | null;
  paymentTypeCode: string | null;
  installmentsNumber: number | null;
  cardNumber: string | null;
  transferReceiptUrl: string | null;
  walletProvider: string | null;
  transactionDate: string | null;
}

export interface OrderResponse {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerWhatsapp: string;
  shippingAddress: string | null;
  commune: string | null;
  deliveryType: DeliveryType;
  scheduledDeliveryDate: string;
  deliveryTimeWindow: string;
  subtotalClp: number;
  shippingCostClp: number;
  couponCode: string | null;
  discountClp: number;
  totalClp: number;
  orderStatus: OrderStatus;
  deliveryStatus: DeliveryStatus;
  driverName: string | null;
  driverPhone: string | null;
  deliveryNotes: string | null;
  deliveryToken: string | null;
  trackingToken?: string | null;
  deliveredAt: string | null;
  deliveryConfirmedBy: string | null;
  returnReason?: string | null;
  returnedAt?: string | null;
  restockedOnReturn?: boolean;
  createdAt: string;
  items: OrderItemResponse[];
  payment: PaymentSummaryResponse | null;
}

export interface PublicOrderTrackingResponse {
  orderNumber: string;
  orderStatus: OrderStatus;
  deliveryStatus: DeliveryStatus;
  deliveryType: DeliveryType;
  scheduledDeliveryDate: string;
  deliveryTimeWindow: string;
  commune: string | null;
  driverName: string | null;
  driverPhone: string | null;
  deliveryNotes: string | null;
  totalClp: number;
  createdAt: string;
  items: OrderItemResponse[];
}

export interface UpdateOrderDeliveryPayload {
  deliveryStatus: DeliveryStatus;
  driverName?: string;
  driverPhone?: string;
  deliveryNotes?: string;
}

export interface CreateOrderPayload {
  customerName: string;
  customerEmail: string;
  customerWhatsapp: string;
  deliveryType: DeliveryType;
  shippingAddress?: string;
  commune?: string;
  scheduledDeliveryDate: string;
  paymentMethod: PaymentMethod;
  walletProvider?: string;
  transferReceiptUrl?: string;
  couponCode?: string;
  items: Array<{
    variantId: string;
    quantity: number;
    isSubscription: boolean;
  }>;
}

export interface WebpayInitResponse {
  orderId: string;
  orderNumber: string;
  url: string;
  tokenWs: string;
}

export interface WebpayCommitResponse {
  orderId: string;
  orderNumber: string;
  approved: boolean;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  amountClp: number;
  authorizationCode: string | null;
  paymentTypeCode: string | null;
  installmentsNumber: number | null;
  cardNumber: string | null;
  transactionDate: string | null;
  message: string;
}

export interface BankDetailsResponse {
  bankName: string;
  accountType: string;
  accountNumber: string;
  accountHolder: string;
  accountRut: string;
  accountEmail: string;
}

export interface WalletInitResponse {
  orderId: string;
  orderNumber: string;
  walletProvider: string;
  amountClp: number;
  paymentMethod: PaymentMethod;
  checkoutReference: string;
}

export interface SubscriptionResponse {
  id: string;
  variantId: string;
  productName: string;
  brand: string;
  imageUrl: string;
  weightKg: number;
  regularPriceClp: number;
  subscriptionPriceClp: number;
  discountPercent: number;
  frequencyDays: number;
  preferredDeliveryDay: DeliveryDay;
  nextBillingDate: string;
  active: boolean;
}

export interface DispatchStop {
  orderId: string;
  orderNumber: string;
  customerName: string;
  customerWhatsapp: string;
  shippingAddress: string;
  commune: string;
  orderStatus: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  totalClp: number;
  amountToCollectClp: number;
  itemsSummary: string[];
}

export interface DispatchDaySheet {
  deliveryDate: string;
  dayLabelEs: string;
  timeWindow: string;
  totalOrders: number;
  totalAmountClp: number;
  totalToCollectOnRouteClp: number;
  stops: DispatchStop[];
}

export interface DispatchRouteResponse {
  fromDate: string;
  toDate: string;
  totalScheduledOrders: number;
  sheets: DispatchDaySheet[];
}

export interface ApiErrorBody {
  timestamp: string;
  status: number;
  error: string;
  message: string;
  path: string;
  fieldErrors?: Record<string, string>;
}

export type TenantPlan = 'BASIC' | 'PRO' | 'ENTERPRISE';
export type WebpayEnv = 'TEST' | 'LIVE';

export interface StorefrontConfig {
  slug: string;
  name: string;
  whatsappNumber: string | null;
  primaryColor: string | null;
  logoUrl: string | null;
  tagline: string | null;
  announcementBar: string | null;
  heroTitle: string | null;
  heroSubtitle: string | null;
  heroImageUrl: string | null;
  allowClientAdmin: boolean;
  webpayEnabled: boolean;
  shippingCostClp: number;
  freeShippingThresholdClp: number;
  deliveryTimeWindow: string;
  pickupAddress: string;
  deliveryDaysLabel: string;
  deliveryDaysOfWeek: string;
  bankTransferInfo: string | null;
  returnPolicy?: string | null;
}

export interface PlatformDemoTenant {
  slug: string;
  name: string;
  tagline: string | null;
  primaryColor: string | null;
  logoUrl: string | null;
  plan: string;
}

export interface TenantSummary {
  id: number;
  slug: string;
  name: string;
  customDomain: string | null;
  whatsappNumber: string | null;
  primaryColor: string | null;
  logoUrl: string | null;
  tagline: string | null;
  announcementBar: string | null;
  heroTitle: string | null;
  heroSubtitle: string | null;
  heroImageUrl: string | null;
  active: boolean;
  allowClientAdmin: boolean;
  plan: string;
  webpayEnv: string | null;
  hasCustomWebpayCredentials: boolean;
  monthlyFeeClp: number;
  billingStatus: string;
  nextBillingDate: string;
  graceDays: number;
  productCount: number;
  orderCount: number;
  deliveryDaysLabel?: string | null;
  deliveryDaysOfWeek?: string | null;
  bankTransferInfo?: string | null;
  returnPolicy?: string | null;
  createdAt: string;
}

export interface PlatformMetrics {
  totalTenants: number;
  activeTenants: number;
  suspendedTenants: number;
  totalGlobalOrders: number;
  totalGrossRevenue: number;
  monthlyRecurringRevenueClp: number;
  overdueTenantsCount: number;
  upcomingRenewalsCount: number;
  tenantsByPlan: Record<string, number>;
}

export interface CreateTenantPayload {
  slug: string;
  name: string;
  customDomain?: string;
  whatsappNumber?: string;
  primaryColor?: string;
  logoUrl?: string;
  tagline?: string;
  announcementBar?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  heroImageUrl?: string;
  plan?: TenantPlan;
  monthlyFeeClp?: number;
  graceDays?: number;
  allowClientAdmin?: boolean;
  webpayCommerceCode?: string;
  webpayApiKey?: string;
  webpayEnv?: WebpayEnv;
  adminFullName: string;
  adminEmail: string;
  adminPassword: string;
  adminPhoneWhatsapp: string;
}

export interface UpdateTenantPayload {
  name?: string;
  customDomain?: string;
  whatsappNumber?: string;
  primaryColor?: string;
  logoUrl?: string;
  tagline?: string;
  announcementBar?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  heroImageUrl?: string;
  plan?: TenantPlan;
  monthlyFeeClp?: number;
  billingStatus?: 'PAID' | 'PENDING' | 'OVERDUE';
  nextBillingDate?: string;
  graceDays?: number;
  allowClientAdmin?: boolean;
  active?: boolean;
  webpayCommerceCode?: string;
  webpayApiKey?: string;
  webpayEnv?: WebpayEnv;
  deliveryDaysLabel?: string;
  deliveryDaysOfWeek?: string;
  bankTransferInfo?: string;
  returnPolicy?: string;
}

export interface UpdateTenantStatusPayload {
  active: boolean;
}

export interface ResetAdminPasswordPayload {
  newPassword: string;
}

export interface AdminPasswordResetResponse {
  tenantId: number;
  adminEmail: string;
  message: string;
}

export interface RecordTenantPaymentPayload {
  amountClp: number;
  paymentMethod: string;
  referenceCode?: string;
  monthsPaid: number;
  notes?: string;
}

export interface TenantPayment {
  id: number;
  tenantId: number;
  amountClp: number;
  paymentMethod: string;
  referenceCode: string | null;
  periodStart: string;
  periodEnd: string;
  notes: string | null;
  recordedAt: string;
}

export interface UpdateProfilePayload {
  fullName: string;
  phoneWhatsapp: string;
  address?: string;
  commune?: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export interface StoreSettings {
  slug: string;
  name: string;
  whatsappNumber: string | null;
  primaryColor: string | null;
  logoUrl: string | null;
  tagline: string | null;
  announcementBar: string | null;
  heroTitle: string | null;
  heroSubtitle: string | null;
  heroImageUrl: string | null;
  deliveryDaysLabel: string | null;
  deliveryDaysOfWeek: string | null;
  bankTransferInfo: string | null;
  returnPolicy?: string | null;
}

export interface UpdateStoreSettingsPayload {
  name?: string;
  whatsappNumber?: string;
  primaryColor?: string;
  logoUrl?: string;
  tagline?: string;
  announcementBar?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  heroImageUrl?: string;
  deliveryDaysLabel?: string;
  deliveryDaysOfWeek?: string;
  bankTransferInfo?: string;
  returnPolicy?: string;
}

export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl?: string | null;
  active: boolean;
}

export interface CategoryUpsertPayload {
  name: string;
  slug?: string;
  description?: string;
  imageUrl?: string;
  active: boolean;
}

export type CouponDiscountType = 'PERCENTAGE' | 'FIXED_CLP';

export interface CouponItem {
  id: string;
  code: string;
  description: string | null;
  discountType: CouponDiscountType;
  discountValue: number;
  minOrderClp: number;
  maxUses: number | null;
  currentUses: number;
  validFrom: string | null;
  validUntil: string | null;
  active: boolean;
}

export interface CouponUpsertPayload {
  code: string;
  description?: string;
  discountType: CouponDiscountType;
  discountValue: number;
  minOrderClp: number;
  maxUses?: number | null;
  validUntil?: string | null;
  active: boolean;
}

export interface ValidateCouponResponse {
  valid: boolean;
  code: string;
  discountType: CouponDiscountType;
  discountValue: number;
  discountClp: number;
  minOrderClp: number;
  message: string;
}

export interface StoreUserSummary {
  id: string;
  fullName: string;
  email: string;
  phoneWhatsapp: string;
  role: Role;
  enabled: boolean;
  createdAt: string;
}

export interface CreateStoreUserPayload {
  fullName: string;
  email: string;
  password: string;
  phoneWhatsapp: string;
  role: 'ROLE_OPERATOR' | 'ROLE_ADMIN';
}

export interface AuditLogItem {
  id: number;
  tenantId: number | null;
  actorEmail: string | null;
  action: string;
  targetEntity: string | null;
  targetId: string | null;
  details: string | null;
  ipAddress: string | null;
  timestamp: string;
}

export interface ValidatedCartLine {
  variantId: string;
  productName: string | null;
  brand: string | null;
  weightKg: number | null;
  requestedQuantity: number;
  availableStock: number;
  unitPriceClp: number;
  lineSubtotalClp: number;
  available: boolean;
  message: string;
}

export interface CartValidationResponse {
  valid: boolean;
  subtotalClp: number;
  discountClp: number;
  shippingCostClp: number;
  totalClp: number;
  couponValid: boolean | null;
  couponMessage: string | null;
  items: ValidatedCartLine[];
}

export type DashboardPeriod = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY' | 'ALL';

export interface PaymentMethodMetric {
  paymentMethod: string;
  ordersCount: number;
  totalClp: number;
}

export interface TimeSeriesPoint {
  key: string;
  label: string;
  revenueClp: number;
  ordersCount: number;
  returnsClp: number;
}

export interface OrderSummaryResponse {
  totalOrders: number;
  countByStatus: Record<string, number>;
  paidRevenueClp: number;
  pendingPaymentCount: number;
  inDeliveryCount: number;
  deliveredCount: number;
  period: DashboardPeriod;
  referenceDate: string;
  periodStart: string | null;
  periodEnd: string | null;
  totalRevenue: number;
  ordersCount: number;
  averageTicket: number;
  shippingRevenue: number;
  discountsTotal: number;
  returnsTotal: number;
  returnsCount: number;
  paymentMethodBreakdown: PaymentMethodMetric[];
  breakdown: TimeSeriesPoint[];
}

export interface CashClosureItem {
  id: string;
  closureDate: string;
  periodStart: string;
  periodEnd: string;
  totalSales: number;
  totalReturns: number;
  netTotal: number;
  ordersCount: number;
  breakdownJson: string;
  notes: string | null;
  closedByUserId: string | null;
  closedByEmail: string | null;
  closedAt: string;
}

export interface CreateCashClosurePayload {
  closureDate: string;
  notes?: string;
}

export interface DriverDeliveryInfo {
  orderNumber: string;
  storeName: string;
  customerName: string;
  customerWhatsapp: string;
  shippingAddress: string | null;
  commune: string | null;
  deliveryType: DeliveryType;
  scheduledDeliveryDate: string;
  deliveryTimeWindow: string;
  orderStatus: OrderStatus;
  deliveryStatus: DeliveryStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  totalClp: number;
  amountToCollectClp: number;
  driverName: string | null;
  deliveryNotes: string | null;
  deliveredAt: string | null;
  deliveryConfirmedBy: string | null;
  items: OrderItemResponse[];
}

export interface ProductDeleteResponse {
  deleted: boolean;
  archived: boolean;
  message: string;
}

export interface StoreDriver {
  id: string;
  name: string;
  phone: string;
  vehicleInfo: string | null;
  active: boolean;
  createdAt: string;
}




export interface CatalogTagItem {
  id: string;
  groupName: string;
  name: string;
  slug: string;
  active: boolean;
}

export interface CatalogTagUpsertPayload {
  groupName: string;
  name: string;
  active: boolean;
}
