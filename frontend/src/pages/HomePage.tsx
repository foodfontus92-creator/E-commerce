import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CreditCard,
  Flame,
  MessageCircle,
  Package,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
} from 'lucide-react';
import { STORE_WHATSAPP, api, extractErrorMessage } from '../lib/api';
import { normalizeWhatsappDigits } from '../lib/tenant';
import type { CategoryItem, Product } from '../types/api';
import { ProductCard } from '../components/ProductCard';
import { useTenantStore } from '../store/useTenantStore';

interface HomePageProps {
  mode?: 'home' | 'catalog' | 'offers';
}

function isOfferOrBulkPack(product: Product): boolean {
  return product.variants.some(
    (v) => v.weightKg >= 10 || v.subscriptionDiscountPercent > 0
  );
}

function getOfferScore(product: Product): number {
  const maxDiscount = Math.max(
    0,
    ...product.variants.map((v) => v.subscriptionDiscountPercent)
  );
  const hasBulk = product.variants.some((v) => v.weightKg >= 10) ? 100 : 0;
  return hasBulk + maxDiscount;
}

export function HomePage({ mode = 'home' }: HomePageProps) {
  const [searchParams, setSearchParams] = useSearchParams();

  const storeName = useTenantStore((s) => s.name) || 'Tienda Online';
  const tagline = useTenantStore((s) => s.tagline);
  const heroTitle = useTenantStore((s) => s.heroTitle);
  const heroSubtitle = useTenantStore((s) => s.heroSubtitle);
  const heroImageUrl = useTenantStore((s) => s.heroImageUrl);
  const primaryColor = useTenantStore((s) => s.primaryColor);
  const whatsappNumber = useTenantStore((s) => s.whatsappNumber);
  const deliveryDaysLabel = useTenantStore((s) => s.deliveryDaysLabel);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedBrand, setSelectedBrand] = useState<string>('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [onlyOffersLocal, setOnlyOffersLocal] = useState<boolean>(mode === 'offers');

  const search = searchParams.get('q') ?? '';
  const showOffersOnly = mode === 'offers' || onlyOffersLocal;

  useEffect(() => {
    setOnlyOffersLocal(mode === 'offers');
  }, [mode]);

  const loadProducts = useCallback(
    (currentQuery: string) => {
      setLoading(true);
      const params: Record<string, string> = {};
      if (currentQuery.trim()) params.search = currentQuery.trim();

      return api
        .get<Product[]>('/products', { params })
        .then((res) => {
          setProducts(res.data);
          setError(null);
        })
        .catch((err) => {
          setError(
            extractErrorMessage(
              err,
              'No pudimos cargar el catálogo en este momento. Intenta nuevamente en unos segundos.'
            )
          );
        })
        .finally(() => {
          setLoading(false);
        });
    },
    []
  );

  useEffect(() => {
    void loadProducts(search);
  }, [search, loadProducts]);

  useEffect(() => {
    api
      .get<CategoryItem[]>('/categories')
      .then((res) => setCategories(res.data))
      .catch(() => setCategories([]));
  }, []);

  const brands = useMemo(
    () => Array.from(new Set(products.map((p) => p.brand))).sort(),
    [products]
  );

  const displayedProducts = useMemo(() => {
    let list = products;
    if (selectedCategoryId) {
      list = list.filter((p) => p.categoryId === selectedCategoryId);
    }
    if (selectedBrand) {
      list = list.filter((p) => p.brand === selectedBrand);
    }
    if (showOffersOnly) {
      list = [...list]
        .filter(isOfferOrBulkPack)
        .sort((a, b) => getOfferScore(b) - getOfferScore(a));
    }
    return list;
  }, [products, selectedCategoryId, selectedBrand, showOffersOnly]);

  const updateSearchQuery = (value: string) => {
    const nextParams = new URLSearchParams(searchParams);
    if (value.trim()) {
      nextParams.set('q', value);
    } else {
      nextParams.delete('q');
    }
    setSearchParams(nextParams, { replace: true });
  };

  const clearFilters = () => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('q');
    setSearchParams(nextParams, { replace: true });
    setSelectedBrand('');
    setSelectedCategoryId('');
    if (mode !== 'offers') {
      setOnlyOffersLocal(false);
    }
  };

  const accentColor = primaryColor || 'var(--color-primary)';
  const cleanPhone = normalizeWhatsappDigits(whatsappNumber, STORE_WHATSAPP);
  const resolvedTitle = heroTitle?.trim() || `Bienvenido a ${storeName}`;
  const resolvedSubtitle =
    heroSubtitle?.trim() ||
    'Explora nuestro catálogo disponible y compra 100% online con confirmación inmediata y pago seguro.';

  return (
    <div>
      {mode === 'home' ? (
        <>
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
                  <Link
                    to="/catalogo"
                    className="rounded-2xl bg-white px-6 py-3.5 text-sm font-bold text-ink shadow-md transition hover:bg-oat"
                  >
                    Ver catálogo completo
                  </Link>
                  <Link
                    to="/ofertas"
                    className="inline-flex items-center gap-1.5 rounded-2xl bg-terracotta-500 px-5 py-3.5 text-sm font-bold text-white shadow-md transition hover:bg-terracotta-600"
                  >
                    <Flame className="h-4 w-4" />
                    Ofertas / Packs
                  </Link>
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
                <div
                  className={`mt-6 flex flex-wrap gap-6 text-xs text-white/85 ${
                    heroImageUrl ? '' : 'justify-center'
                  }`}
                >
                  <div>
                    <strong className="block text-lg font-extrabold text-white">
                      {products.length}
                    </strong>
                    <span>Productos activos</span>
                  </div>
                  {categories.length > 0 && (
                    <div>
                      <strong className="block text-lg font-extrabold text-white">
                        {categories.length}
                      </strong>
                      <span>Categorías</span>
                    </div>
                  )}
                  <div>
                    <strong className="block text-lg font-extrabold text-white">
                      {deliveryDaysLabel || 'Lun / Mié / Vie'}
                    </strong>
                    <span>Despacho programado</span>
                  </div>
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
        </>
      ) : mode === 'offers' ? (
        <section
          className="text-white"
          style={{
            background: `linear-gradient(135deg, ${accentColor}, #1F2925)`,
          }}
        >
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-terracotta-500 px-3 py-1 text-xs font-extrabold text-white shadow-sm">
              <Flame className="h-3.5 w-3.5" />
              Ofertas y Packs Ahorro
            </span>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-4xl">
              Formatos Mayoristas, Sacos y Descuentos Activos
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-white/85">
              Ahorra comprando por volumen o activando suscripción mensual en productos seleccionados de{' '}
              <strong>{storeName}</strong>.
            </p>
          </div>
        </section>
      ) : (
        <section className="border-b border-sage-200/70 bg-white/70">
          <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
            <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
              Catálogo Completo · {storeName}
            </h1>
            <p className="mt-1 text-sm text-ink/65">
              Filtra por nombre, marca o formatos ahorro disponibles en tiempo real.
            </p>
          </div>
        </section>
      )}

      {/* Catálogo y Filtros */}
      <section id="catalogo" className="mx-auto max-w-7xl px-4 pt-6 pb-24 sm:px-6 sm:pb-12 lg:px-8">
        <div className="flex flex-col justify-between gap-4 rounded-3xl border border-sage-200 bg-white p-5 shadow-xs lg:flex-row lg:items-center">
          <div className="flex flex-wrap items-center gap-2 text-sm font-extrabold text-ink">
            <SlidersHorizontal className="h-4 w-4 text-sage-600" />
            <span>{showOffersOnly ? 'Ofertas / Packs' : 'Productos'}</span>
            {displayedProducts.length > 0 && (
              <span className="rounded-full bg-sand px-2.5 py-0.5 text-xs font-semibold text-ink/70">
                {displayedProducts.length} disponibles
              </span>
            )}
          </div>

          <div className="grid flex-1 gap-3 sm:grid-cols-3 lg:max-w-2xl">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40" />
              <input
                type="text"
                value={search}
                onChange={(e) => updateSearchQuery(e.target.value)}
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

            {mode !== 'offers' && (
              <button
                type="button"
                onClick={() => setOnlyOffersLocal((prev) => !prev)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                  onlyOffersLocal
                    ? 'border-terracotta-500 bg-terracotta-500 text-white'
                    : 'border-sage-200 bg-oat text-ink hover:border-terracotta-400'
                }`}
              >
                <Package className="h-3.5 w-3.5" />
                Solo Ofertas / Sacos
              </button>
            )}
          </div>

          {(search || selectedBrand || selectedCategoryId || (mode !== 'offers' && onlyOffersLocal)) && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-bold text-terracotta-600 underline hover:text-terracotta-500"
            >
              Limpiar filtros
            </button>
          )}
        </div>

        {categories.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('')}
              style={!selectedCategoryId ? { backgroundColor: accentColor, borderColor: accentColor } : undefined}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                !selectedCategoryId
                  ? 'text-white shadow-xs'
                  : 'border-sage-200 bg-white text-ink/75 hover:border-sage-400'
              }`}
            >
              Todas las categorías
            </button>
            {categories.map((cat) => {
              const active = selectedCategoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  style={active ? { backgroundColor: accentColor, borderColor: accentColor } : undefined}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'text-white shadow-xs'
                      : 'border-sage-200 bg-white text-ink/75 hover:border-sage-400'
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
        )}

        {loading ? (
          <div className="mt-8 space-y-4">
            <p className="text-xs font-semibold text-ink/60">
              Cargando catálogo actualizado de {storeName}...
            </p>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-96 animate-pulse rounded-3xl border border-sage-200 bg-white/60"
                />
              ))}
            </div>
          </div>
        ) : error ? (
          <div className="mt-8 rounded-3xl border border-red-200 bg-red-50 p-8 text-center">
            <p className="text-sm font-bold text-red-700">{error}</p>
            <button
              type="button"
              onClick={() => void loadProducts(search)}
              style={{ backgroundColor: accentColor }}
              className="mt-4 inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reintentar carga
            </button>
          </div>
        ) : displayedProducts.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-sage-200 bg-white p-10 text-center">
            <p className="text-base font-extrabold text-ink">
              {showOffersOnly && !search && !selectedBrand
                ? 'Por el momento no hay ofertas o packs mayoristas publicados.'
                : search || selectedBrand
                ? 'No encontramos productos disponibles con los filtros seleccionados.'
                : 'Esta tienda aún no tiene productos publicados en su catálogo.'}
            </p>
            <p className="mt-1 text-xs text-ink/65">
              {search || selectedBrand || showOffersOnly
                ? 'Prueba limpiar los filtros o explorar todo el catálogo disponible.'
                : `Si necesitas ayuda directa, contáctanos por WhatsApp con ${storeName}.`}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              {(search || selectedBrand || onlyOffersLocal) && (
                <button
                  type="button"
                  onClick={clearFilters}
                  style={{ backgroundColor: accentColor }}
                  className="rounded-xl px-4 py-2 text-xs font-bold text-white"
                >
                  Ver todo el catálogo
                </button>
              )}
              {mode === 'offers' && (
                <Link
                  to="/catalogo"
                  style={{ backgroundColor: accentColor }}
                  className="rounded-xl px-4 py-2 text-xs font-bold text-white"
                >
                  Ir al catálogo completo
                </Link>
              )}
            </div>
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
