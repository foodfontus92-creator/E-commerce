import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  SlidersHorizontal,
  ShieldCheck,
  Truck,
  MessageCircle,
  CreditCard,
} from 'lucide-react';
import { api, extractErrorMessage } from '../lib/api';
import type { Product } from '../types/api';
import { ProductCard } from '../components/ProductCard';
import { useTenantStore } from '../store/useTenantStore';
import { normalizeWhatsappDigits } from '../lib/tenant';
import { STORE_WHATSAPP } from '../lib/api';

export function HomePage() {
  const storeName = useTenantStore((s) => s.name) || 'Tienda Online';
  const tagline = useTenantStore((s) => s.tagline);
  const heroTitle = useTenantStore((s) => s.heroTitle);
  const heroSubtitle = useTenantStore((s) => s.heroSubtitle);
  const heroImageUrl = useTenantStore((s) => s.heroImageUrl);
  const primaryColor = useTenantStore((s) => s.primaryColor);
  const whatsappNumber = useTenantStore((s) => s.whatsappNumber);

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState<string>('');
  const [selectedBrand, setSelectedBrand] = useState<string>('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params: Record<string, string> = {};
    if (search.trim()) params.search = search.trim();

    api
      .get<Product[]>('/products', { params })
      .then((res) => {
        if (!active) return;
        setProducts(res.data);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err, 'Error al cargar el catálogo.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [search]);

  const brands = useMemo(
    () => Array.from(new Set(products.map((p) => p.brand))).sort(),
    [products]
  );

  const displayedProducts = useMemo(() => {
    if (!selectedBrand) return products;
    return products.filter((p) => p.brand === selectedBrand);
  }, [products, selectedBrand]);

  const clearFilters = () => {
    setSearch('');
    setSelectedBrand('');
  };

  const accentColor = primaryColor || 'var(--color-primary)';
  const cleanPhone = normalizeWhatsappDigits(whatsappNumber, STORE_WHATSAPP);
  const resolvedTitle = heroTitle?.trim() || `Bienvenido a ${storeName}`;
  const resolvedSubtitle =
    heroSubtitle?.trim() ||
    'Explora nuestro catálogo disponible y compra 100% online con confirmación inmediata y pago seguro.';

  return (
    <div>
      {/* Hero Dinámico White-Label */}
      <section
        className="relative overflow-hidden text-white"
        style={{
          background: `linear-gradient(135deg, ${accentColor}, #1F2925)`,
        }}
      >
        <div
          className={`mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 md:py-16 lg:px-8 ${
            heroImageUrl ? 'md:grid-cols-2' : 'max-w-4xl text-center'
          }`}
        >
          <div>
            {tagline && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1 text-xs font-bold tracking-wide text-white backdrop-blur-sm">
                {tagline}
              </span>
            )}
            <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              {resolvedTitle}
            </h1>
            <p
              className={`mt-4 text-sm leading-relaxed text-white/85 sm:text-base ${
                heroImageUrl ? 'max-w-xl' : 'mx-auto max-w-2xl'
              }`}
            >
              {resolvedSubtitle}
            </p>
            <div
              className={`mt-6 flex flex-wrap gap-3 ${
                heroImageUrl ? '' : 'justify-center'
              }`}
            >
              <a
                href="#catalogo"
                className="rounded-2xl bg-white px-6 py-3.5 text-sm font-bold text-ink shadow-md transition hover:bg-oat"
              >
                Ver catálogo completo
              </a>
              <a
                href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
                  `Hola ${storeName}, necesito asesoría sobre sus productos.`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-2xl bg-white/15 px-5 py-3.5 text-sm font-bold text-white backdrop-blur-sm transition hover:bg-white/25"
              >
                Consultar por WhatsApp
              </a>
            </div>
          </div>

          {heroImageUrl && (
            <div className="relative hidden md:block">
              <div className="overflow-hidden rounded-3xl border-4 border-white/20 shadow-2xl">
                <img
                  src={heroImageUrl}
                  alt={storeName}
                  className="h-[340px] w-full object-cover"
                />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Beneficios */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: CreditCard,
              title: 'Pago Online Seguro',
              desc: 'Webpay Plus (Transbank), transferencia bancaria y pago en entrega.',
            },
            {
              icon: ShieldCheck,
              title: 'Stock en Tiempo Real',
              desc: 'Inventario verificado al instante en cada producto y formato.',
            },
            {
              icon: Truck,
              title: 'Despacho y Retiro',
              desc: 'Coordina despacho a domicilio o retiro según disponibilidad.',
            },
            {
              icon: MessageCircle,
              title: 'Atención Directa',
              desc: `Soporte y consultas directas con ${storeName} vía WhatsApp.`,
            },
          ].map((item) => (
            <div
              key={item.title}
              className="flex items-start gap-3 rounded-2xl border border-sage-200/80 bg-white p-4 shadow-xs"
            >
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                style={{ backgroundColor: accentColor }}
              >
                <item.icon className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-ink">{item.title}</h3>
                <p className="mt-0.5 text-xs text-ink/65">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Catálogo y Filtros */}
      <section id="catalogo" className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 rounded-3xl border border-sage-200 bg-white p-5 shadow-xs lg:flex-row lg:items-center">
          <div className="flex items-center gap-2 text-sm font-extrabold text-ink">
            <SlidersHorizontal className="h-4 w-4 text-sage-600" />
            <span>Catálogo</span>
            {displayedProducts.length > 0 && (
              <span className="rounded-full bg-sand px-2.5 py-0.5 text-xs font-semibold text-ink/70">
                {displayedProducts.length} productos
              </span>
            )}
          </div>

          <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:max-w-xl">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar producto o marca..."
                className="w-full rounded-xl border border-sage-200 bg-oat py-2.5 pl-9 pr-3 text-xs font-medium text-ink focus:border-sage-500 focus:outline-none"
              />
            </div>

            <select
              value={selectedBrand}
              onChange={(e) => setSelectedBrand(e.target.value)}
              className="rounded-xl border border-sage-200 bg-oat px-3 py-2.5 text-xs font-semibold text-ink focus:border-sage-500 focus:outline-none"
            >
              <option value="">Todas las marcas</option>
              {brands.map((brand) => (
                <option key={brand} value={brand}>
                  {brand}
                </option>
              ))}
            </select>
          </div>

          {(search || selectedBrand) && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-bold text-terracotta-600 underline hover:text-terracotta-500"
            >
              Limpiar
            </button>
          )}
        </div>

        {loading ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-96 animate-pulse rounded-3xl border border-sage-200 bg-white/60"
              />
            ))}
          </div>
        ) : error ? (
          <div className="mt-8 rounded-3xl border border-red-200 bg-red-50 p-6 text-center text-sm font-semibold text-red-700">
            {error}
          </div>
        ) : displayedProducts.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-sage-200 bg-white p-10 text-center">
            <p className="text-base font-bold text-ink">
              No encontramos productos disponibles con esos filtros.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              style={{ backgroundColor: accentColor }}
              className="mt-3 rounded-xl px-4 py-2 text-xs font-bold text-white"
            >
              Mostrar todo el catálogo
            </button>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {displayedProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
