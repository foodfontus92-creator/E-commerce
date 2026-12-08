const DEV_TENANT_STORAGE_KEY = 'fodtech_dev_tenant';
const SLUG_REGEX = /^[a-z0-9-]{2,60}$/;
const RESERVED_SUBDOMAINS = new Set(['tienda', 'api-tienda', 'www']);

function isValidSlug(value: string | null | undefined): value is string {
  return Boolean(value && SLUG_REGEX.test(value.trim().toLowerCase()));
}

export function clearSelectedDevTenant(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(DEV_TENANT_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

/**
 * Indica si el usuario está en el Portal Corporativo SaaS (`tienda.fodtech.cl` sin `?tenant=`,
 * o `localhost/?portal=1`), separado de las vitrinas clientes (`*.fodtech.cl`).
 */
export function isPlatformPortalMode(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  const hostname = window.location.hostname.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const queryTenant = params.get('tenant');

  if (hostname === 'tienda.fodtech.cl') {
    return !isValidSlug(queryTenant);
  }

  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return params.get('portal') === '1';
  }

  return false;
}

/**
 * Resuelve el slug del tenant activo a partir del hostname actual.
 * - Subdominio dedicado: `el-leon.fodtech.cl` o `cliente1.tienda.fodtech.cl` -> slug correspondiente.
 * - `tienda.fodtech.cl`: únicamente si viene `?tenant=<slug>`; sin `?tenant=` devuelve `''` (modo Portal FodTech).
 * - Desarrollo (`localhost`, `127.0.0.1`): usa `?tenant=<slug>` (persistido en sessionStorage) o `'el-leon'`.
 */
export function resolveTenantSlug(): string {
  if (typeof window === 'undefined') {
    return 'el-leon';
  }

  const hostname = window.location.hostname.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const queryTenant = params.get('tenant');

  if (hostname.endsWith('.tienda.fodtech.cl')) {
    const sub = hostname.slice(0, -'.tienda.fodtech.cl'.length).split('.')[0];
    if (isValidSlug(sub) && !RESERVED_SUBDOMAINS.has(sub)) {
      return sub.toLowerCase();
    }
  }

  if (hostname.endsWith('.fodtech.cl') && hostname !== 'tienda.fodtech.cl') {
    const sub = hostname.slice(0, -'.fodtech.cl'.length);
    if (!sub.includes('.') && isValidSlug(sub) && !RESERVED_SUBDOMAINS.has(sub)) {
      return sub.toLowerCase();
    }
  }

  if (hostname === 'tienda.fodtech.cl') {
    if (isValidSlug(queryTenant)) {
      return queryTenant.trim().toLowerCase();
    }
    return '';
  }

  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    if (params.get('portal') === '1') {
      clearSelectedDevTenant();
      return '';
    }
    try {
      if (isValidSlug(queryTenant)) {
        const normalized = queryTenant.trim().toLowerCase();
        window.sessionStorage.setItem(DEV_TENANT_STORAGE_KEY, normalized);
        return normalized;
      }

      const stored = window.sessionStorage.getItem(DEV_TENANT_STORAGE_KEY);
      if (isValidSlug(stored)) {
        return stored.trim().toLowerCase();
      }
    } catch {
      // Ignore storage access restrictions
    }
    return 'el-leon';
  }

  return 'el-leon';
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
