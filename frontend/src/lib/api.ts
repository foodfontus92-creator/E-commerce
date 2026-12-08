import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import type { ApiErrorBody } from '../types/api';
import { resolveTenantSlug } from './tenant';

export const API_BASE_URL =
  import.meta.env.VITE_API_URL?.trim() || 'http://localhost:8080/api/v1';

export const STORE_WHATSAPP =
  import.meta.env.VITE_STORE_WHATSAPP?.trim() || '56987654321';

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

let sessionExpiredHandler: (() => void) | null = null;
let refreshPromise: Promise<void> | null = null;

export function registerSessionExpiredHandler(handler: () => void) {
  sessionExpiredHandler = handler;
}

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

const AUTH_SKIP_REFRESH_PATHS = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];

api.interceptors.request.use((config) => {
  const slug = resolveTenantSlug();
  if (slug) {
    config.headers['X-Tenant-Slug'] = slug;
  } else {
    delete config.headers['X-Tenant-Slug'];
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorBody>) => {
    const originalConfig = error.config as RetryableRequestConfig | undefined;
    const url = originalConfig?.url ?? '';
    const isAuthSkip = AUTH_SKIP_REFRESH_PATHS.some((path) => url.includes(path));

    if (error.response?.status === 401 && originalConfig && !originalConfig._retry && !isAuthSkip) {
      originalConfig._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = api
            .post('/auth/refresh')
            .then(() => undefined)
            .finally(() => {
              refreshPromise = null;
            });
        }
        await refreshPromise;
        return api(originalConfig);
      } catch {
        sessionExpiredHandler?.();
      }
    }

    return Promise.reject(error);
  }
);

const TECHNICAL_ERROR_PATTERN =
  /network error|timeout|econnrefused|status code|localhost|127\.0\.0\.1|:\d{2,5}/i;

export function extractErrorMessage(err: unknown, fallback = 'Ocurrió un error inesperado.'): string {
  if (axios.isAxiosError<ApiErrorBody>(err)) {
    const data = err.response?.data;
    if (data?.fieldErrors) {
      const firstFieldMsg = Object.values(data.fieldErrors)[0];
      if (firstFieldMsg) return firstFieldMsg;
    }
    if (data?.message && !TECHNICAL_ERROR_PATTERN.test(data.message)) {
      return data.message;
    }
    return fallback;
  }
  if (err instanceof Error && err.message && !TECHNICAL_ERROR_PATTERN.test(err.message)) {
    return err.message;
  }
  return fallback;
}
