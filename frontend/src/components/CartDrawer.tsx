import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  X,
  Trash2,
  Plus,
  Minus,
  RefreshCw,
  Truck,
  ArrowRight,
  ShoppingBag,
  Lock,
  CheckCircle2,
  ShoppingCart,
  Snowflake,
} from 'lucide-react';
import { useCartStore, computeCartTotals } from '../store/useCartStore';
import { useAuthStore } from '../store/useAuthStore';
import { useTenantStore } from '../store/useTenantStore';
import { canPurchaseWithRole } from '../lib/roles';
import {
  FREE_SHIPPING_THRESHOLD_CLP,
  formatClp,
  formatWeight,
  isFrozenColdChainProduct,
} from '../lib/format';

export function CartDrawer() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const primaryColor = useTenantStore((s) => s.primaryColor) || 'var(--color-primary)';
  const {
    items,
    drawerOpen,
    lastAddedMessage,
    setDrawerOpen,
    clearLastAddedMessage,
    updateQuantity,
    toggleItemSubscription,
    removeItem,
    clearCart,
  } = useCartStore();

  useEffect(() => {
    if (!lastAddedMessage) return;
    const timer = window.setTimeout(() => {
      clearLastAddedMessage();
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [lastAddedMessage, clearLastAddedMessage]);

  const canShop = canPurchaseWithRole(user?.role);
  const isAdminPreview =
    user?.role === 'ROLE_ADMIN' ||
    user?.role === 'ROLE_SUPER_ADMIN' ||
    !canShop;

  const totals = computeCartTotals(items);
  const isCheckoutRoute = location.pathname.startsWith('/checkout');

  if (!drawerOpen) {
    if (!canShop || isCheckoutRoute) return null;
    if (!lastAddedMessage && totals.itemCount === 0) return null;

    return (
      <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2.5">
        {lastAddedMessage && (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-slate-950/95 px-4 py-2.5 text-xs font-bold text-white shadow-xl backdrop-blur-xs">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{lastAddedMessage}</span>
          </div>
        )}

        {totals.itemCount > 0 && (
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            style={{ backgroundColor: primaryColor }}
            className="inline-flex items-center gap-3 rounded-full px-5 py-3 text-xs font-extrabold text-white shadow-xl transition hover:scale-[1.02] hover:opacity-95"
          >
            <ShoppingCart className="h-4 w-4" />
            <span>
              Carrito ({totals.itemCount} {totals.itemCount === 1 ? 'producto' : 'productos'})
            </span>
            <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-extrabold">
              {formatClp(totals.totalClp)}
            </span>
          </button>
        )}
      </div>
    );
  }

  const progressPct = Math.min(
    100,
    Math.round((totals.subtotalClp / FREE_SHIPPING_THRESHOLD_CLP) * 100)
  );

  const handleCheckout = () => {
    if (isAdminPreview) return;
    setDrawerOpen(false);
    if (!user) {
      navigate('/login?redirect=/checkout');
      return;
    }
    navigate('/checkout');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-ink/40 backdrop-blur-xs transition-opacity"
        onClick={() => setDrawerOpen(false)}
      />

      <aside className="relative z-10 flex h-full w-full max-w-full flex-col overflow-x-hidden bg-oat shadow-2xl sm:max-w-md">
        <div className="flex w-full max-w-full items-center justify-between gap-2 border-b border-sage-200 bg-white px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-extrabold text-ink">Tu Carrito ({totals.itemCount})</h2>
            <p className="truncate text-xs text-ink/60">Revisa tu pedido antes de pagar</p>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="shrink-0 rounded-full p-2 text-ink/60 transition hover:bg-sand hover:text-ink"
            aria-label="Cerrar carrito"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Barra de envío gratis */}
        <div className="w-full max-w-full overflow-x-hidden border-b border-sage-200/80 bg-sage-50 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-sage-700">
            <Truck className="h-4 w-4 shrink-0" />
            {totals.missingForFreeShippingClp > 0 ? (
              <span>
                Te faltan{' '}
                <strong>{formatClp(totals.missingForFreeShippingClp)}</strong> para envío gratis
              </span>
            ) : (
              <span>¡Tienes envío gratis a domicilio!</span>
            )}
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-sage-200">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%`, backgroundColor: primaryColor }}
            />
          </div>
        </div>

        {/* Items */}
        <div className="flex-1 space-y-3 overflow-x-hidden overflow-y-auto p-4 sm:p-5">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-sand text-sage-600">
                <ShoppingBag className="h-7 w-7" />
              </div>
              <p className="mt-4 text-base font-bold text-ink">Tu carrito está vacío</p>
              <p className="mt-1 text-xs text-ink/65">
                Explora el catálogo y agrega productos para continuar.
              </p>
            </div>
          ) : (
            items.map((item) => {
              const unitPrice = item.isSubscription
                ? item.subscriptionPriceClp
                : item.priceClp;

              return (
                <div
                  key={`${item.variantId}-${item.isSubscription}`}
                  className="w-full max-w-full overflow-x-hidden rounded-2xl border border-sage-200 bg-white p-3.5 shadow-sm"
                >
                  <div className="flex min-w-0 gap-3">
                    <img
                      src={item.imageUrl}
                      alt={item.productName}
                      onError={(e) => { e.currentTarget.style.display = "none"; }} className="h-16 w-16 shrink-0 rounded-xl bg-sand object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-start justify-between gap-2">
                        <h3 className="min-w-0 flex-1 truncate text-sm font-bold text-ink">
                          {item.productName}
                        </h3>
                        <button
                          type="button"
                          onClick={() => removeItem(item.variantId, item.isSubscription)}
                          className="shrink-0 text-ink/40 transition hover:text-red-600"
                          title="Eliminar"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="truncate text-xs text-ink/65">
                        {item.brand} · {formatWeight(item.weightKg)}
                      </p>
                      {isFrozenColdChainProduct(item.productName, item.categoryName) && (
                        <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                          <Snowflake className="h-3 w-3 shrink-0" />
                          Congelado · Cadena de frío
                        </span>
                      )}

                      <div className="mt-2 flex min-w-0 items-center justify-between gap-2">
                        <div className="inline-flex shrink-0 items-center rounded-xl border border-sage-200 bg-oat">
                          <button
                            type="button"
                            onClick={() =>
                              updateQuantity(
                                item.variantId,
                                item.isSubscription,
                                item.quantity - 1
                              )
                            }
                            className="p-1.5 text-ink/70 hover:text-ink"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="px-2.5 text-xs font-bold">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateQuantity(
                                item.variantId,
                                item.isSubscription,
                                item.quantity + 1
                              )
                            }
                            className="p-1.5 text-ink/70 hover:text-ink"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <span className="shrink-0 text-sm font-extrabold tabular-nums text-ink">
                          {formatClp(unitPrice * item.quantity)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                        item.isSubscription
                          ? 'bg-terracotta-50 text-terracotta-600'
                          : 'bg-sand text-ink/75'
                      }`}
                    >
                      {item.isSubscription
                        ? `Suscripción Mensual (-${item.subscriptionDiscountPercent}% dcto.)`
                        : 'Compra Única'}
                    </span>

                    <button
                      type="button"
                      onClick={() =>
                        toggleItemSubscription(item.variantId, item.isSubscription)
                      }
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-sage-200 bg-oat px-2.5 py-1 text-[11px] font-bold text-ink/80 transition hover:border-sage-400"
                    >
                      <RefreshCw className="h-3 w-3 shrink-0 text-terracotta-500" />
                      {item.isSubscription
                        ? 'Cambiar a Compra Única'
                        : `Suscribirme (-${item.subscriptionDiscountPercent}% dcto.)`}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Resumen */}
        {items.length > 0 && (
          <div className="w-full max-w-full overflow-x-hidden border-t border-sage-200 bg-white p-4 sm:p-5">
            <div className="space-y-1.5 text-sm">
              {totals.subscriptionSavingsClp > 0 && (
                <div className="flex min-w-0 items-center justify-between gap-2 text-xs font-semibold text-terracotta-600">
                  <span className="min-w-0 truncate">Ahorro por suscripción</span>
                  <span className="shrink-0 tabular-nums">
                    -{formatClp(totals.subscriptionSavingsClp)}
                  </span>
                </div>
              )}
              <div className="flex min-w-0 items-center justify-between gap-2 text-ink/75">
                <span className="min-w-0 truncate">Subtotal</span>
                <span className="shrink-0 font-semibold tabular-nums">
                  {formatClp(totals.subtotalClp)}
                </span>
              </div>
              <div className="flex min-w-0 items-center justify-between gap-2 text-ink/75">
                <span className="min-w-0 truncate">Despacho estimado</span>
                <span className="shrink-0 font-semibold tabular-nums">
                  {totals.shippingCostClp === 0 ? 'Gratis' : formatClp(totals.shippingCostClp)}
                </span>
              </div>
              <div className="flex min-w-0 items-center justify-between gap-2 border-t border-sage-100 pt-2 text-base font-extrabold text-ink">
                <span className="min-w-0">Total</span>
                <span className="shrink-0 tabular-nums">{formatClp(totals.totalClp)}</span>
              </div>
            </div>

            {!user && (
              <p className="mt-3 flex items-center justify-center gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
                <Lock className="h-3.5 w-3.5 shrink-0" />
                Inicia sesión o crea tu cuenta para completar tu compra.
              </p>
            )}

            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={clearCart}
                className="rounded-2xl border border-sage-200 bg-white px-4 py-3.5 text-xs font-bold text-ink/75 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
              >
                Vaciar
              </button>
              <button
                type="button"
                disabled={isAdminPreview}
                onClick={handleCheckout}
                style={!isAdminPreview ? { backgroundColor: primaryColor } : undefined}
                className={`flex flex-1 items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-bold shadow-sm transition ${
                  isAdminPreview
                    ? 'cursor-not-allowed border border-amber-200 bg-amber-50 text-amber-800'
                    : 'text-white hover:opacity-90'
                }`}
              >
                <span>
                  {isAdminPreview
                    ? 'Vista previa de administrador'
                    : user
                    ? 'Finalizar compra / Pagar'
                    : 'Iniciar sesión para pagar'}
                </span>
                {!isAdminPreview && <ArrowRight className="h-4 w-4" />}
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
