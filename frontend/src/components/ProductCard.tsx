import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Minus, Package, Plus, RefreshCw, ShoppingCart, Snowflake } from 'lucide-react';
import type { Product } from '../types/api';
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

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const addItem = useCartStore((s) => s.addItem);
  const user = useAuthStore((s) => s.user);
  const primaryColor = useTenantStore((s) => s.primaryColor) || 'var(--color-primary)';
  const canPurchase = canPurchaseWithRole(user?.role);
  const isStaffView = !canPurchase;

  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    product.variants[0]?.id ?? ''
  );
  const [quantity, setQuantity] = useState<number>(1);
  const [isSubscription, setIsSubscription] = useState<boolean>(false);
  const [justAdded, setJustAdded] = useState<boolean>(false);
  const [imgError, setImgError] = useState<boolean>(false);

  const selectedVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];

  if (!selectedVariant) {
    return null;
  }

  const activePrice = isSubscription
    ? selectedVariant.subscriptionPriceClp
    : selectedVariant.priceClp;

  const outOfStock = selectedVariant.stock <= 0;
  const perKgLabel = formatPricePerKg(
    isStaffView ? selectedVariant.priceClp : activePrice,
    selectedVariant.weightKg
  );
  const isBulkVariant = selectedVariant.weightKg >= 10;
  const isFrozen = isFrozenColdChainProduct(product.name, product.categoryName);
  const displayUnitPrice = isStaffView ? selectedVariant.priceClp : activePrice;

  const handleSelectVariant = (variantId: string, maxStock: number) => {
    setSelectedVariantId(variantId);
    setQuantity((prev) => Math.max(1, Math.min(Math.max(1, maxStock), prev)));
  };

  const handleAdd = () => {
    if (outOfStock || !canPurchase) return;
    addItem(product, selectedVariant, isSubscription, quantity);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1200);
  };

  return (
    <article className="group flex flex-col overflow-hidden rounded-3xl border border-sage-200/80 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <Link
        to={`/producto/${product.slug}`}
        className="relative block aspect-[4/3] overflow-hidden bg-sand"
      >
        {product.imageUrl && !imgError ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            loading="lazy"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-oat to-sand p-4 text-center">
            <Package className="h-10 w-10 text-sage-500/70" />
            <span className="mt-2 text-xs font-extrabold uppercase tracking-wider text-sage-700">
              {product.brand}
            </span>
            <span className="mt-0.5 line-clamp-1 text-[11px] font-medium text-ink/60">
              {product.name}
            </span>
          </div>
        )}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold shadow-sm ${
              isBulkVariant
                ? 'bg-terracotta-500 text-white'
                : 'bg-white/95 text-sage-700'
            }`}
          >
            <Package className="h-3 w-3" />
            {formatVariantTierLabel(selectedVariant.weightKg)}
          </span>
          {perKgLabel && (
            <span className="rounded-full bg-ink/80 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-xs">
              {perKgLabel}
            </span>
          )}
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-sage-600">
              {product.brand}
            </span>
            {product.categoryName && (
              <span className="rounded-full bg-sand px-2 py-0.5 text-[10px] font-bold text-ink/75">
                {product.categoryName}
              </span>
            )}
            {isFrozen && (
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                <Snowflake className="h-3 w-3" />
                Congelado · Cadena de frío
              </span>
            )}
          </div>
          <span
            className={`text-xs font-semibold ${
              outOfStock
                ? 'text-red-600'
                : selectedVariant.stock <= 5
                ? 'text-terracotta-600'
                : 'text-sage-600'
            }`}
          >
            {outOfStock ? 'Agotado' : `Stock: ${selectedVariant.stock} un.`}
          </span>
        </div>

        <Link to={`/producto/${product.slug}`} className="mt-1.5 block">
          <h3 className="text-lg font-extrabold leading-snug text-ink transition hover:text-sage-600">
            {product.name}
          </h3>
        </Link>
        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink/70">
          {product.description}
        </p>

        {/* Selector de formato / volumen (Kilo vs. Saco/Mayorista) */}
        <div className="mt-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide text-ink/60">
              Formato / Volumen
            </span>
            <Link
              to={`/producto/${product.slug}`}
              className="text-[11px] font-bold text-sage-600 hover:underline"
            >
              Ver detalle →
            </Link>
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            {product.variants.map((variant) => {
              const active = variant.id === selectedVariant.id;
              const bulk = variant.weightKg >= 10;
              const unitKg = formatPricePerKg(variant.priceClp, variant.weightKg);
              return (
                <button
                  key={variant.id}
                  type="button"
                  onClick={() => handleSelectVariant(variant.id, variant.stock)}
                  style={active ? { backgroundColor: primaryColor, borderColor: primaryColor } : undefined}
                  className={`rounded-xl border px-2.5 py-2 text-left transition ${
                    active
                      ? 'text-white shadow-sm'
                      : 'border-sage-200 bg-oat text-ink hover:border-sage-500'
                  } ${variant.stock <= 0 ? 'opacity-50' : ''}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-extrabold">
                      {formatWeight(variant.weightKg)}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                        active
                          ? 'bg-white/20 text-white'
                          : bulk
                          ? 'bg-terracotta-100 text-terracotta-600'
                          : 'bg-sand text-ink/70'
                      }`}
                    >
                      {bulk ? 'Saco' : 'Kilo'}
                    </span>
                  </div>
                  {unitKg && (
                    <span
                      className={`mt-0.5 block text-[10px] font-medium ${
                        active ? 'text-white/85' : 'text-ink/55'
                      }`}
                    >
                      {unitKg}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Toggle de suscripción mensual */}
        {canPurchase && (
          <button
            type="button"
            onClick={() => setIsSubscription((prev) => !prev)}
            className={`mt-3.5 flex items-center justify-between rounded-2xl border p-3 text-left transition ${
              isSubscription
                ? 'border-terracotta-500 bg-terracotta-50'
                : 'border-sage-200 bg-oat/80 hover:border-sage-400'
            }`}
          >
            <div className="flex items-center gap-2.5">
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
                <span className="flex items-center gap-1 text-xs font-bold text-ink">
                  <RefreshCw className="h-3.5 w-3.5 text-terracotta-500" />
                  Suscripción mensual
                </span>
                <span className="block text-[11px] text-ink/65">
                  Recibe automáticamente cada 30 días
                </span>
              </div>
            </div>
            <span className="rounded-full bg-terracotta-500 px-2 py-0.5 text-[11px] font-extrabold text-white">
              -{selectedVariant.subscriptionDiscountPercent}%
            </span>
          </button>
        )}

        {/* Precio, Cantidad Rápida y CTA */}
        <div className="mt-auto space-y-3 pt-4">
          <div className="flex items-end justify-between gap-2">
            <div>
              {isSubscription && canPurchase && (
                <span className="block text-xs font-semibold text-ink/45 line-through">
                  {formatClp(selectedVariant.priceClp)}
                </span>
              )}
              <span className="text-2xl font-extrabold tracking-tight text-ink">
                {formatClp(displayUnitPrice * quantity)}
              </span>
              {selectedVariant.weightKg > 0 && (
                <span className="block text-[11px] font-medium text-ink/55">
                  ({formatClp(Math.round(displayUnitPrice / selectedVariant.weightKg))} / kg)
                </span>
              )}
              {quantity > 1 && (
                <span className="block text-[11px] font-semibold text-ink/60">
                  {quantity} × {formatClp(displayUnitPrice)}
                </span>
              )}
            </div>

            {canPurchase && !outOfStock && (
              <div className="inline-flex items-center rounded-xl border border-sage-200 bg-oat">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-2 text-ink/70 hover:text-ink"
                  aria-label="Disminuir cantidad"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[26px] text-center text-xs font-extrabold text-ink">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(selectedVariant.stock, q + 1))}
                  className="p-2 text-ink/70 hover:text-ink"
                  aria-label="Aumentar cantidad"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {canPurchase ? (
            <button
              type="button"
              disabled={outOfStock}
              onClick={handleAdd}
              style={!outOfStock && !justAdded ? { backgroundColor: primaryColor } : undefined}
              className={`flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold shadow-sm transition ${
                outOfStock
                  ? 'cursor-not-allowed bg-gray-200 text-gray-500'
                  : justAdded
                  ? 'bg-emerald-600 text-white'
                  : 'text-white hover:opacity-90'
              }`}
            >
              {justAdded ? <Check className="h-4 w-4" /> : <ShoppingCart className="h-4 w-4" />}
              <span>
                {outOfStock
                  ? 'Sin stock'
                  : justAdded
                  ? 'Agregado al carrito'
                  : `Agregar (${quantity})`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled
              className="w-full cursor-not-allowed rounded-xl border border-sage-200 bg-oat px-3 py-2.5 text-center text-[11px] font-bold text-ink/60"
            >
              Vista previa de administrador
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
