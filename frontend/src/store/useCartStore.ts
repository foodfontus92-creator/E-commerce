import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Product, ProductVariant } from '../types/api';
import { FREE_SHIPPING_THRESHOLD_CLP, STANDARD_SHIPPING_CLP } from '../lib/format';
import { resolveTenantSlug } from '../lib/tenant';

export interface CartItem {
  variantId: string;
  productId: string;
  productName: string;
  brand: string;
  categoryName?: string | null;
  imageUrl: string;
  weightKg: number;
  sku: string;
  priceClp: number;
  subscriptionDiscountPercent: number;
  subscriptionPriceClp: number;
  stock: number;
  quantity: number;
  isSubscription: boolean;
}

interface CartState {
  items: CartItem[];
  drawerOpen: boolean;
  lastAddedMessage: string | null;
  setDrawerOpen: (open: boolean) => void;
  clearLastAddedMessage: () => void;
  addItem: (product: Product, variant: ProductVariant, isSubscription: boolean, qty?: number) => void;
  updateQuantity: (variantId: string, isSubscription: boolean, quantity: number) => void;
  toggleItemSubscription: (variantId: string, currentSub: boolean) => void;
  removeItem: (variantId: string, isSubscription: boolean) => void;
  clearCart: () => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      drawerOpen: false,
      lastAddedMessage: null,

      setDrawerOpen: (open) => set({ drawerOpen: open }),
      clearLastAddedMessage: () => set({ lastAddedMessage: null }),

      addItem: (product, variant, isSubscription, qty = 1) =>
        set((state) => {
          if (variant.stock <= 0) return state;

          const existingIdx = state.items.findIndex(
            (i) => i.variantId === variant.id && i.isSubscription === isSubscription
          );

          if (existingIdx >= 0) {
            const updated = [...state.items];
            const existing = updated[existingIdx];
            updated[existingIdx] = {
              ...existing,
              categoryName: product.categoryName ?? existing.categoryName ?? null,
              quantity: Math.min(variant.stock, existing.quantity + qty),
              stock: variant.stock,
            };
            return {
              items: updated,
              drawerOpen: true,
              lastAddedMessage: `Agregado: ${product.name}`,
            };
          }

          const newItem: CartItem = {
            variantId: variant.id,
            productId: product.id,
            productName: product.name,
            brand: product.brand,
            categoryName: product.categoryName ?? null,
            imageUrl: product.imageUrl,
            weightKg: variant.weightKg,
            sku: variant.sku,
            priceClp: variant.priceClp,
            subscriptionDiscountPercent: variant.subscriptionDiscountPercent,
            subscriptionPriceClp: variant.subscriptionPriceClp,
            stock: variant.stock,
            quantity: Math.min(variant.stock, Math.max(1, qty)),
            isSubscription,
          };

          return {
            items: [...state.items, newItem],
            drawerOpen: true,
              lastAddedMessage: `Agregado: ${product.name}`,
          };
        }),

      updateQuantity: (variantId, isSubscription, quantity) =>
        set((state) => {
          if (quantity <= 0) {
            return {
              items: state.items.filter(
                (i) => !(i.variantId === variantId && i.isSubscription === isSubscription)
              ),
            };
          }
          return {
            items: state.items.map((i) =>
              i.variantId === variantId && i.isSubscription === isSubscription
                ? { ...i, quantity: Math.min(i.stock, quantity) }
                : i
            ),
          };
        }),

      toggleItemSubscription: (variantId, currentSub) =>
        set((state) => ({
          items: state.items.map((i) =>
            i.variantId === variantId && i.isSubscription === currentSub
              ? { ...i, isSubscription: !currentSub }
              : i
          ),
        })),

      removeItem: (variantId, isSubscription) =>
        set((state) => ({
          items: state.items.filter(
            (i) => !(i.variantId === variantId && i.isSubscription === isSubscription)
          ),
        })),

      clearCart: () => set({ items: [], drawerOpen: false, lastAddedMessage: null }),
    }),
    {
      name: `storefront-cart-${resolveTenantSlug()}`,
      partialize: (state) => ({ items: state.items }),
    }
  )
);

export function computeCartTotals(items: CartItem[], isStorePickup = false) {
  const subtotalClp = items.reduce((sum, item) => {
    const unit = item.isSubscription ? item.subscriptionPriceClp : item.priceClp;
    return sum + unit * item.quantity;
  }, 0);

  const regularSubtotalClp = items.reduce(
    (sum, item) => sum + item.priceClp * item.quantity,
    0
  );

  const subscriptionSavingsClp = Math.max(0, regularSubtotalClp - subtotalClp);
  const shippingCostClp =
    items.length === 0 || isStorePickup || subtotalClp >= FREE_SHIPPING_THRESHOLD_CLP
      ? 0
      : STANDARD_SHIPPING_CLP;

  return {
    itemCount: items.reduce((sum, i) => sum + i.quantity, 0),
    subtotalClp,
    subscriptionSavingsClp,
    shippingCostClp,
    totalClp: subtotalClp + shippingCostClp,
    missingForFreeShippingClp: Math.max(0, FREE_SHIPPING_THRESHOLD_CLP - subtotalClp),
  };
}
