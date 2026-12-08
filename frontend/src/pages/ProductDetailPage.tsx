import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Minus,
  Package,
  Plus,
  RefreshCw,
  ShoppingCart,
  Snowflake,
} from 'lucide-react';
import { api, extractErrorMessage } from '../lib/api';
import {
  formatClp,
  formatPricePerKg,
  formatVariantTierLabel,
  formatWeight,
  isFrozenColdChainProduct,
} from '../lib/format';
import { useCartStore } from '../store/useCartStore';
import { useAuthStore } from '../store/useAuthStore';
import { useTenantStore } from '../store/useTenantStore';
import { canPurchaseWithRole } from '../lib/roles';
import type { Product } from '../types/api';

export function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const addItem = useCartStore((s) => s.addItem);
  const user = useAuthStore((s) => s.user);
  const primaryColor = useTenantStore((s) => s.primaryColor) || 'var(--color-primary)';
  const canPurchase = canPurchaseWithRole(user?.role);
  const isStaffView = !canPurchase;

  const [product, setProduct] = useState<Product | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(1);
  const [isSubscription, setIsSubscription] = useState<boolean>(false);
  const [justAdded, setJustAdded] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    api
      .get<Product>(`/products/${encodeURIComponent(slug)}`)
      .then((res) => {
        setProduct(res.data);
        setSelectedVariantId(res.data.variants[0]?.id ?? '');
        setQuantity(1);
        setError(null);
      })
      .catch((err) => {
        setError(extractErrorMessage(err, 'No encontramos este producto.'));
      })
      .finally(() => setLoading(false));
  }, [slug]);

  const selectedVariant = useMemo(
    () =>
      product?.variants.find((v) => v.id === selectedVariantId) ?? product?.variants[0] ?? null,
    [product, selectedVariantId]
  );

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16 text-center text-sm text-ink/60">
        Cargando detalle del producto...
      </div>
    );
  }

  if (error || !product || !selectedVariant) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-base font-bold text-red-600">{error ?? 'Producto no disponible.'}</p>
        <Link to="/" className="mt-4 inline-block text-sm font-bold text-sage-600 underline">
          Volver al catálogo
        </Link>
      </div>
    );
  }

  const outOfStock = selectedVariant.stock <= 0;
  const activeUnitPrice =
    canPurchase && isSubscription
      ? selectedVariant.subscriptionPriceClp
      : selectedVariant.priceClp;
  const totalClp = activeUnitPrice * quantity;
  const perKg = formatPricePerKg(activeUnitPrice, selectedVariant.weightKg);
  const isFrozen = isFrozenColdChainProduct(product.name, product.categoryName);

  const handleAdd = () => {
    if (outOfStock || isStaffView) return;
    addItem(product, selectedVariant, isSubscription, quantity);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1200);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs font-bold text-sage-700 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Volver al catálogo
      </Link>

      <div className="mt-6 grid gap-8 rounded-3xl border border-sage-200 bg-white p-6 shadow-sm lg:grid-cols-12 lg:p-8">
        <div className="overflow-hidden rounded-2xl bg-sand lg:col-span-5">
          <img
            src={product.imageUrl}
            alt={product.name}
            className="h-full max-h-[420px] w-full object-cover"
          />
        </div>

        <div className="flex flex-col lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-sage-100 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-sage-700">
                {product.brand}
              </span>
              {product.categoryName && (
                <span className="rounded-full bg-sand px-2.5 py-1 text-xs font-bold text-ink/75">
                  {product.categoryName}
                </span>
              )}
              {isFrozen && (
                <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-700">
                  <Snowflake className="h-3.5 w-3.5" />
                  Congelado · Cadena de frío
                </span>
              )}
            </div>
            <span
              className={`text-xs font-bold ${
                outOfStock ? 'text-red-600' : 'text-sage-700'
              }`}
            >
              {outOfStock
                ? 'Agotado'
                : `Stock disponible: ${selectedVariant.stock} unidades`}
            </span>
          </div>

          <h1 className="mt-3 text-2xl font-extrabold text-ink sm:text-3xl">{product.name}</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink/75">{product.description}</p>

          {/* Formatos Kilo vs. Saco/Mayorista */}
          <div className="mt-6">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-ink/60">
              Selecciona Formato (Kilo vs. Saco / Mayorista)
            </h2>
            <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
              {product.variants.map((variant) => {
                const active = variant.id === selectedVariant.id;
                const isBulk = variant.weightKg >= 10;
                const unitKgLabel = formatPricePerKg(variant.priceClp, variant.weightKg);

                return (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => {
                      setSelectedVariantId(variant.id);
                      setQuantity((q) => Math.max(1, Math.min(Math.max(1, variant.stock), q)));
                    }}
                    className={`rounded-2xl border p-4 text-left transition ${
                      active
                        ? 'border-sage-600 bg-sage-50 ring-2 ring-sage-500/20'
                        : 'border-sage-200 bg-oat/70 hover:border-sage-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-extrabold text-ink">
                        {formatWeight(variant.weightKg)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                          isBulk
                            ? 'bg-terracotta-500 text-white'
                            : 'bg-sage-200 text-sage-700'
                        }`}
                      >
                        <Package className="h-3 w-3" />
                        {formatVariantTierLabel(variant.weightKg)}
                      </span>
                    </div>
                    <div className="mt-2 flex items-baseline justify-between">
                      <span className="text-sm font-extrabold text-ink">
                        {formatClp(variant.priceClp)}
                      </span>
                      {unitKgLabel && (
                        <span className="text-xs font-bold text-sage-700">{unitKgLabel}</span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-ink/55">
                      SKU: {variant.sku} · Stock: {variant.stock}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Suscripción y Selector Rápido de Cantidad */}
          {canPurchase && (
            <div className="mt-5 space-y-4">
              <button
                type="button"
                onClick={() => setIsSubscription((prev) => !prev)}
                className={`flex w-full items-center justify-between rounded-2xl border p-3.5 text-left transition ${
                  isSubscription
                    ? 'border-terracotta-500 bg-terracotta-50'
                    : 'border-sage-200 bg-oat/80 hover:border-sage-400'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                      isSubscription
                        ? 'border-terracotta-500 bg-terracotta-500 text-white'
                        : 'border-sage-300 bg-white'
                    }`}
                  >
                    {isSubscription && <Check className="h-3.5 w-3.5" />}
                  </div>
                  <div>
                    <span className="flex items-center gap-1.5 text-xs font-extrabold text-ink">
                      <RefreshCw className="h-3.5 w-3.5 text-terracotta-500" />
                      Suscripción mensual automática
                    </span>
                    <span className="block text-[11px] text-ink/65">
                      Precio por unidad con descuento: {formatClp(selectedVariant.subscriptionPriceClp)}
                    </span>
                  </div>
                </div>
                <span className="rounded-full bg-terracotta-500 px-2.5 py-0.5 text-xs font-extrabold text-white">
                  -{selectedVariant.subscriptionDiscountPercent}%
                </span>
              </button>

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sage-200 bg-oat p-4">
                <div>
                  <span className="block text-xs font-bold text-ink/70">Cantidad rápida</span>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="inline-flex items-center rounded-xl border border-sage-200 bg-white">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        className="p-2 text-ink/70 hover:text-ink"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="min-w-[32px] text-center text-sm font-extrabold">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.min(selectedVariant.stock, q + 1))}
                        className="p-2 text-ink/70 hover:text-ink"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    {[1, 2, 5, 10]
                      .filter((preset) => preset <= selectedVariant.stock)
                      .map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setQuantity(preset)}
                          className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                            quantity === preset
                              ? 'border-sage-600 bg-sage-500 text-white'
                              : 'border-sage-200 bg-white text-ink hover:border-sage-400'
                          }`}
                        >
                          {preset}x
                        </button>
                      ))}
                  </div>
                </div>

                <div className="text-right">
                  <span className="block text-xs font-semibold text-ink/60">
                    Total ({quantity} × {formatWeight(selectedVariant.weightKg)})
                  </span>
                  <span className="text-3xl font-extrabold text-ink">{formatClp(totalClp)}</span>
                  {selectedVariant.weightKg > 0 && (
                    <span className="block text-xs font-medium text-ink/60">
                      ({formatClp(Math.round(activeUnitPrice / selectedVariant.weightKg))} / kg)
                    </span>
                  )}
                  {perKg && quantity > 1 && (
                    <span className="block text-[11px] font-bold text-sage-700">{perKg}</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {!canPurchase && (
            <div className="mt-5 rounded-2xl border border-sage-200 bg-oat p-4">
              <span className="block text-xs font-semibold text-ink/60">
                Precio referencia ({formatWeight(selectedVariant.weightKg)})
              </span>
              <span className="text-2xl font-extrabold text-ink">
                {formatClp(activeUnitPrice)}
              </span>
              {selectedVariant.weightKg > 0 && (
                <span className="block text-xs font-medium text-ink/60">
                  ({formatClp(Math.round(activeUnitPrice / selectedVariant.weightKg))} / kg)
                </span>
              )}
            </div>
          )}

          <div className="mt-6">
            {canPurchase ? (
              <button
                type="button"
                disabled={outOfStock}
                onClick={handleAdd}
                style={!outOfStock && !justAdded ? { backgroundColor: primaryColor } : undefined}
                className={`flex w-full items-center justify-center gap-2 rounded-2xl px-6 py-4 text-sm font-extrabold shadow-sm transition ${
                  outOfStock
                    ? 'cursor-not-allowed bg-gray-200 text-gray-500'
                    : justAdded
                    ? 'bg-emerald-600 text-white'
                    : 'text-white hover:opacity-90'
                }`}
              >
                {justAdded ? <Check className="h-5 w-5" /> : <ShoppingCart className="h-5 w-5" />}
                <span>
                  {outOfStock
                    ? 'Producto agotado'
                    : justAdded
                    ? '¡Agregado al carrito!'
                    : `Agregar ${quantity} al carrito · ${formatClp(totalClp)}`}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled
                className="w-full cursor-not-allowed rounded-2xl border border-amber-200 bg-amber-50 p-4 text-center text-xs font-bold text-amber-800"
              >
                Vista previa de administrador
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
