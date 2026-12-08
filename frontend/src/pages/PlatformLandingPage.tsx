import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import {
  ArrowUpRight,
  CheckCircle2,
  CreditCard,
  Layers,
  LogIn,
  ShieldCheck,
  Store,
  Terminal,
} from 'lucide-react';
import { api, extractErrorMessage } from '../lib/api';
import { getStoreInitials } from '../lib/tenant';
import { useAuthStore } from '../store/useAuthStore';
import type { PlatformDemoTenant } from '../types/api';

export function PlatformLandingPage() {
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);
  const [demos, setDemos] = useState<PlatformDemoTenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'FodTech Web SaaS — Plataforma Multi-Tenant E-Commerce Chile';
    api
      .get<PlatformDemoTenant[]>('/platform/demos')
      .then((res) => {
        setDemos(res.data);
        setError(null);
      })
      .catch((err) => {
        setError(extractErrorMessage(err, 'No se pudieron cargar las vitrinas en vivo.'));
      })
      .finally(() => setLoading(false));
  }, []);

  const isLocalHost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  if (initialized && user?.role === 'ROLE_SUPER_ADMIN') {
    return <Navigate to="/superadmin" replace />;
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header Portal Corporativo */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <Terminal className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-base font-extrabold tracking-tight text-white">
                FodTech Web SaaS
              </span>
              <span className="block text-[11px] font-medium text-slate-400">
                E-Commerce White-Label · Infraestructura Chile
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="#demos"
              className="hidden text-xs font-semibold text-slate-300 transition hover:text-white sm:inline-block"
            >
              Demos en Vivo
            </a>
            <Link
              to="/login"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400"
            >
              <LogIn className="h-4 w-4" />
              Ingresar al Panel SaaS
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Corporativo */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-400">
            <Layers className="h-3.5 w-3.5" />
            Plataforma SaaS Multi-Tenant en Producción
          </span>
          <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-6xl">
            Tu tienda online propia con Webpay Plus y despacho inteligente
          </h1>
          <p className="mt-5 text-base leading-relaxed text-slate-400 sm:text-lg">
            FodTech Web SaaS despliega comercios electrónicos white-label aislados por subdominio,
            con catálogo por volumen (kilo / saco), pasarela Transbank dedicada y seguimiento de
            repartidores en tiempo real.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 rounded-2xl bg-emerald-500 px-6 py-3.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
            >
              <LogIn className="h-4 w-4" />
              Ingresar al Panel SaaS
            </Link>
            <a
              href="#demos"
              className="inline-flex items-center gap-2 rounded-2xl border border-slate-800 bg-slate-900 px-6 py-3.5 text-sm font-bold text-slate-200 transition hover:border-slate-700 hover:bg-slate-800"
            >
              <Store className="h-4 w-4 text-emerald-400" />
              Ver Tiendas en Vivo
            </a>
          </div>
        </div>

        {/* Pilares Técnicos */}
        <div className="mt-14 grid gap-4 sm:grid-cols-3">
          {[
            {
              icon: ShieldCheck,
              title: 'Aislamiento Multi-Tenant Real',
              desc: 'Cada comercio opera en su propio subdominio (*.fodtech.cl) o dominio personalizado con identidad visual única.',
            },
            {
              icon: CreditCard,
              title: 'Webpay Plus & Multi-Pago',
              desc: 'Soporte de credenciales Transbank por cliente, transferencias con comprobante y pago contra entrega.',
            },
            {
              icon: CheckCircle2,
              title: 'Autogestión o Web Administrada',
              desc: 'Control granular de acceso /admin, facturación recurrente y seguimiento público de despachos.',
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                <item.icon className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-base font-extrabold text-white">{item.title}</h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Demos en Vivo */}
      <section
        id="demos"
        className="mx-auto max-w-7xl border-t border-slate-800/80 px-4 py-14 sm:px-6 lg:px-8"
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-400">
              Comercios Activos en FodTech
            </p>
            <h2 className="mt-1 text-2xl font-extrabold text-white sm:text-3xl">
              Demos en Vivo
            </h2>
          </div>
          <Link
            to="/login"
            className="text-xs font-bold text-emerald-400 hover:underline"
          >
            ¿Eres administrador? Ingresa aquí →
          </Link>
        </div>

        {loading ? (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-44 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60"
              />
            ))}
          </div>
        ) : error ? (
          <div className="mt-8 rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-xs font-semibold text-red-300">
            {error}
          </div>
        ) : demos.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-slate-800 bg-slate-900/60 p-10 text-center text-sm text-slate-400">
            Aún no hay comercios activos publicados en la plataforma.
          </div>
        ) : (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {demos.map((demo) => {
              const accent = demo.primaryColor || '#10b981';
              const liveHref = isLocalHost
                ? `/?tenant=${encodeURIComponent(demo.slug)}`
                : `https://${demo.slug}.fodtech.cl`;

              return (
                <div
                  key={demo.slug}
                  className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/90 p-5 transition hover:border-slate-700"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {demo.logoUrl ? (
                          <img
                            src={demo.logoUrl}
                            alt={demo.name}
                            className="h-11 w-11 rounded-xl border border-slate-700 bg-white object-cover"
                          />
                        ) : (
                          <div
                            className="flex h-11 w-11 items-center justify-center rounded-xl text-sm font-extrabold text-white"
                            style={{ backgroundColor: accent }}
                          >
                            {getStoreInitials(demo.name)}
                          </div>
                        )}
                        <div>
                          <h3 className="text-base font-extrabold text-white">{demo.name}</h3>
                          <code className="text-[11px] text-slate-400">
                            {demo.slug}.fodtech.cl
                          </code>
                        </div>
                      </div>
                      <span className="rounded-full border border-slate-700 bg-slate-800 px-2.5 py-0.5 text-[10px] font-bold text-slate-300">
                        {demo.plan}
                      </span>
                    </div>

                    <p className="mt-4 text-xs leading-relaxed text-slate-400">
                      {demo.tagline || 'Vitrina e-commerce white-label en operación.'}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-800 pt-4">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400">
                      <span className="h-2 w-2 rounded-full bg-emerald-400" />
                      En línea
                    </span>

                    <a
                      href={liveHref}
                      target={isLocalHost ? undefined : '_blank'}
                      rel={isLocalHost ? undefined : 'noopener noreferrer'}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs font-bold text-white transition hover:border-emerald-500/50 hover:text-emerald-300"
                    >
                      <span>Abrir Tienda</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <footer className="border-t border-slate-800/80 py-6 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} FodTech Web SaaS · Santiago, Chile.
      </footer>
    </div>
  );
}
