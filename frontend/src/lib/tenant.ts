const DEV_TENANT_STORAGE_KEY = 'fodtech_dev_tenant';
const SLUG_REGEX = /^[a-z0-9-]{2,60}$/;
const RESERVED_SUBDOMAINS = new Set(['tienda', 'api-tienda', 'www']);

function isValidSlug(value: string | null | undefined): value is string {
  return Boolean(value && SLUG_REGEX.test(value.trim().toLowerCase()));
}

/**
 * Resuelve el slug del tenant activo a partir del hostname actual.
 * - Subdominio dedicado: `cliente1.tienda.fodtech.cl` -> `"cliente1"`
 * - Host base o desarrollo (`tienda.fodtech.cl`, `localhost`, `127.0.0.1`):
 *   acepta `?tenant=<slug>` (persistido en sessionStorage durante la sesión) o usa `"patitas"`.
 */
export function resolveTenantSlug(): string {
  if (typeof window === 'undefined') {
    return 'patitas';
  }

  const hostname = window.location.hostname.toLowerCase();

  if (hostname.endsWith('.tienda.fodtech.cl')) {
    const sub = hostname.slice(0, -'.tienda.fodtech.cl'.length).split('.')[0];
    if (isValidSlug(sub) && !RESERVED_SUBDOMAINS.has(sub)) {
      return sub.toLowerCase();
    }
  }

  const isLocalOrRootPlatform =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === 'tienda.fodtech.cl';

  if (isLocalOrRootPlatform) {
    try {
      const queryTenant = new URLSearchParams(window.location.search).get('tenant');
      if (queryTenant) {
        const normalized = queryTenant.trim().toLowerCase();
        if (isValidSlug(normalized)) {
          window.sessionStorage.setItem(DEV_TENANT_STORAGE_KEY, normalized);
          return normalized;
        }
      }

      const stored = window.sessionStorage.getItem(DEV_TENANT_STORAGE_KEY);
      if (isValidSlug(stored)) {
        return stored.trim().toLowerCase();
      }
    } catch {
      // Ignore storage access restrictions
    }
    return 'patitas';
  }

  if (hostname.endsWith('.fodtech.cl')) {
    const sub = hostname.slice(0, -'.fodtech.cl'.length);
    if (!sub.includes('.') && isValidSlug(sub) && !RESERVED_SUBDOMAINS.has(sub)) {
      return sub.toLowerCase();
    }
  }

  return 'patitas';
}

export function getStoreInitials(storeName: string): string {
  const words = storeName
    .trim()
    .split(/\s+/)
    .filter((w) => /[a-zA-ZÀ-ÿ0-9]/.test(w));

  if (words.length === 0) return 'T';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function normalizeWhatsappDigits(
  phone: string | null | undefined,
  fallback: string
): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length >= 8) {
    return digits;
  }
  return fallback.replace(/\D/g, '');
}
