import axios from 'axios';
import { create } from 'zustand';
import { api, extractErrorMessage } from '../lib/api';
import { resolveTenantSlug } from '../lib/tenant';
import type { StorefrontConfig } from '../types/api';

const DEFAULT_PRIMARY_COLOR = '#4A6B5D';
const DEFAULT_EL_LEON_LOGO = '/isotipo-el-leon.png?v=5';

function resolveDefaultLogoUrl(slug: string, logoUrl?: string | null): string | null {
  const clean = logoUrl?.trim();
  if (
    slug === 'el-leon' &&
    (!clean || /(^|\/)(logo-el-leon|isotipo-el-leon)\.png(\?.*)?$/i.test(clean))
  ) {
    return DEFAULT_EL_LEON_LOGO;
  }
  return clean || null;
}

interface TenantState {
  slug: string;
  name: string;
  whatsappNumber: string | null;
  primaryColor: string;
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
  returnPolicy: string | null;
  loading: boolean;
  loaded: boolean;
  error: string | null;
  errorStatus: number | null;
  fetchStorefrontConfig: () => Promise<void>;
}

function applyThemePrimaryColor(color: string) {
  if (typeof document !== 'undefined') {
    document.documentElement.style.setProperty('--color-primary', color);
  }
}

function applyFavicon(logoUrl: string | null) {
  if (typeof document === 'undefined' || !logoUrl) return;
  const iconEl = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (iconEl) {
    iconEl.href = logoUrl;
  }
}

export const useTenantStore = create<TenantState>()((set) => {
  const initialSlug = resolveTenantSlug();
  return {
    slug: initialSlug,
    name: '',
    whatsappNumber: null,
    primaryColor: DEFAULT_PRIMARY_COLOR,
    logoUrl: resolveDefaultLogoUrl(initialSlug, null),
  tagline: null,
  announcementBar: null,
  heroTitle: null,
  heroSubtitle: null,
  heroImageUrl: null,
  allowClientAdmin: true,
  webpayEnabled: false,
  shippingCostClp: 3990,
  freeShippingThresholdClp: 45000,
  deliveryTimeWindow: '10:00 - 18:00',
  pickupAddress: 'Retiro en tienda',
  deliveryDaysLabel: 'Lun / Mié / Vie',
  deliveryDaysOfWeek: '1,3,5',
  bankTransferInfo: null,
  returnPolicy: null,
  loading: true,
  loaded: false,
  error: null,
  errorStatus: null,

  fetchStorefrontConfig: async () => {
    const activeSlug = resolveTenantSlug();
    set({ slug: activeSlug, loading: true, error: null, errorStatus: null });

    try {
      const { data } = await api.get<StorefrontConfig>('/storefront/config');
      const primaryColor = data.primaryColor || DEFAULT_PRIMARY_COLOR;

      if (typeof document !== 'undefined') {
        document.title = data.name;
      }
      applyThemePrimaryColor(primaryColor);

      const effectiveSlug = data.slug || activeSlug;
      const resolvedLogoUrl = resolveDefaultLogoUrl(effectiveSlug, data.logoUrl);
      applyFavicon(resolvedLogoUrl);
      set({
        slug: effectiveSlug,
        name: data.name,
        whatsappNumber: data.whatsappNumber,
        primaryColor,
        logoUrl: resolvedLogoUrl,
        tagline: data.tagline,
        announcementBar: data.announcementBar,
        heroTitle: data.heroTitle,
        heroSubtitle: data.heroSubtitle,
        heroImageUrl: data.heroImageUrl,
        allowClientAdmin: data.allowClientAdmin ?? true,
        webpayEnabled: data.webpayEnabled ?? false,
        shippingCostClp: data.shippingCostClp ?? 3990,
        freeShippingThresholdClp: data.freeShippingThresholdClp ?? 45000,
        deliveryTimeWindow: data.deliveryTimeWindow ?? '10:00 - 18:00',
        pickupAddress: data.pickupAddress ?? 'Retiro en tienda',
        deliveryDaysLabel: data.deliveryDaysLabel || 'Lun / Mié / Vie',
        deliveryDaysOfWeek: data.deliveryDaysOfWeek || '1,3,5',
        bankTransferInfo: data.bankTransferInfo ?? null,
        returnPolicy: data.returnPolicy ?? null,
        loading: false,
        loaded: true,
        error: null,
        errorStatus: null,
      });
    } catch (err) {
      const status = axios.isAxiosError(err) ? (err.response?.status ?? null) : null;
      let message = extractErrorMessage(err, 'No pudimos cargar la configuración de la tienda.');

      if (status === 404) {
        message = `La tienda "${activeSlug}" no existe o no está disponible.`;
        if (typeof document !== 'undefined') {
          document.title = 'Tienda no encontrada';
        }
      } else if (status === 403) {
        message = 'Esta tienda se encuentra temporalmente suspendida.';
        if (typeof document !== 'undefined') {
          document.title = 'Tienda suspendida';
        }
      }

      applyThemePrimaryColor(DEFAULT_PRIMARY_COLOR);
      set({
        slug: activeSlug,
        loading: false,
        loaded: true,
        error: message,
        errorStatus: status,
      });
    }
  },
};
});
