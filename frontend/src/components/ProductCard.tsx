import { useState } from 'react';
import { Check, RefreshCw, ShoppingCart } from 'lucide-react';
import type { Product } from '../types/api';
import {
  FOOD_TYPE_LABEL,
  LIFE_STAGE_LABEL,
  PET_TYPE_LABEL,
  formatClp,
  formatWeight,
} from '../lib/format';
import { useCartStore } from '../store/useCartStore';
import { useAuthStore } from '../store/useAuthStore';

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const addItem = useCartStore((s) => s.addItem);
  const user = useAuthStore((s) => s.user);
  const isAdminRole = user?.role === 'ROLE_ADMIN' || user?.role === 'ROLE_SUPER_ADMIN';
  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    product.variants[0]?.id ?? ''
  );
  const [isSubscription, setIsSubscription] = useState<boolean>(false);
  const [justAdded, setJustAdded] = useState<boolean>(false);

  const selectedVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];

  if (!selectedVariant) {
    return null;
  }

  const activePrice = isSubscription
    ? selectedVariant.subscriptionPriceClp
    : selectedVariant.priceClp;

  const outOfStock = selectedVariant.stock <= 0;

  const handleAdd = () => {
    if (outOfStock) return;
    addItem(product, selectedVariant, isSubscription, 1);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1200);
  };

  return (
    <article className="group flex flex-col overflow-hidden rounded-3xl border border-sage-200/80 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-[4/3] overflow-hidden bg-sand">
        <img
          src={product.imageUrl}
          alt={product.name}
          loading="lazy"
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-sage-700 shadow-sm">
            {PET_TYPE_LABEL[product.petType]}
          </span>
          <span className="rounded-full bg-sage-500/95 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm">
            {LIFE_STAGE_LABEL[product.lifeStage]}
          </span>
          <span className="rounded-full bg-terracotta-500/95 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm">
            {FOOD_TYPE_LABEL[product.foodType]}
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-sage-600">
            {product.brand}
          </span>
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

        <h3 className="mt-1.5 text-lg font-extrabold leading-snug text-ink">
          {product.name}
        </h3>
        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink/70">
          {product.description}
        </p>

        {/* Selector de formato / peso */}
        <div className="mt-4">
          <span className="block text-[11px] font-bold uppercase tracking-wide text-ink/60">
            Formato / Peso
          </span>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {product.variants.map((variant) => {
              const active = variant.id === selectedVariant.id;
              return (
                <button
                  key={variant.id}
                  type="button"
                  onClick={() => setSelectedVariantId(variant.id)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'border-sage-600 bg-sage-500 text-white shadow-sm'
                      : 'border-sage-200 bg-oat text-ink hover:border-sage-500'
                  } ${variant.stock <= 0 ? 'opacity-50' : ''}`}
                >
                  {formatWeight(variant.weightKg)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Toggle de suscripción mensual */}
        {!isAdminRole && (
          <button
            type="button"
            onClick={() => setIsSubscription((prev) => !prev)}
            className={`mt-4 flex items-center justify-between rounded-2xl border p-3 text-left transition ${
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

        {/* Precio y CTA */}
        <div className="mt-auto flex items-end justify-between gap-3 pt-5">
          <div>
            {isSubscription && !isAdminRole && (
              <span className="block text-xs font-semibold text-ink/45 line-through">
                {formatClp(selectedVariant.priceClp)}
              </span>
            )}
            <span className="text-2xl font-extrabold tracking-tight text-ink">
              {formatClp(isAdminRole ? selectedVariant.priceClp : activePrice)}
            </span>
          </div>

          {!isAdminRole ? (
            <button
              type="button"
              disabled={outOfStock}
              onClick={handleAdd}
              className={`inline-flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold shadow-sm transition ${
                outOfStock
                  ? 'cursor-not-allowed bg-gray-200 text-gray-500'
                  : justAdded
                  ? 'bg-sage-700 text-white'
                  : 'bg-sage-500 text-white hover:bg-sage-600'
              }`}
            >
              {justAdded ? <Check className="h-4 w-4" /> : <ShoppingCart className="h-4 w-4" />}
              <span>{outOfStock ? 'Sin stock' : justAdded ? 'Agregado' : 'Agregar'}</span>
            </button>
          ) : (
            <span className="rounded-xl border border-sage-200 bg-oat px-3 py-2 text-[11px] font-bold text-ink/60">
              Vista administración
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
