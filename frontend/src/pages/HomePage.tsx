import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowDownRight,
  Award,
  CheckCircle2,
  CreditCard,
  Flame,
  Heart,
  MessageCircle,
  Package,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Truck,
} from 'lucide-react';
import { STORE_WHATSAPP, api, extractErrorMessage } from '../lib/api';
import { normalizeWhatsappDigits } from '../lib/tenant';
import type { CatalogTagItem, CategoryItem, Product } from '../types/api';
import { ProductCard } from '../components/ProductCard';
import { useTenantStore } from '../store/useTenantStore';

interface HomePageProps {
  mode?: 'home' | 'catalog' | 'offers';
}

const DEFAULT_HERO_PET_IMAGE =
  'https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?auto=format&fit=crop&w=1200&q=80';

const FALLBACK_PET_IMAGE =
  'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?auto=format&fit=crop&w=1200&q=80';

const LIFESTYLE_BANNER_IMAGE =
  'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&w=1100&q=80';

interface QuickCategoryShowcase {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  imageUrl: string;
  keywords: string[];
  offersOnly?: boolean;
}

const SHOWCASE_CARDS: QuickCategoryShowcase[] = [
  {
    id: 'perros',
    title: 'Perros',
    subtitle: 'Alimento completo, razas pequeñas y grandes',
    badge: 'Nutrición Diaria',
    imageUrl:
      'https://images.unsplash.com/photo-1587300003388-59208cc962cb?auto=format&fit=crop&w=800&q=80',
    keywords: ['perro', 'canino', 'cachorro', 'dog'],
  },
  {
    id: 'gatos',
    title: 'Gatos',
    subtitle: 'Fórmulas ricas en proteína y cuidado urinario',
    badge: 'Felinos',
    imageUrl:
      'https://images.unsplash.com/photo-1573865526739-10659fec78a5?auto=format&fit=crop&w=800&q=80',
    keywords: ['gato', 'felino', 'gatito', 'cat'],
  },
  {
    id: 'snacks',
    title: 'Snacks & Naturales',
    subtitle: 'Premios saludables, húmedos y suplementos',
    badge: '100% Natural',
    imageUrl:
      'https://images.unsplash.com/photo-1535930891776-0c2dfb7fda1a?auto=format&fit=crop&w=800&q=80',
    keywords: ['snack', 'premio', 'barf', 'húmedo', 'humedo', 'natural', 'suplemento'],
  },
  {
    id: 'ofertas',
    title: 'Packs & Suscripción',
    subtitle: 'Sacos ahorro y descuentos recurrentes',
    badge: 'Ahorro Real',
    imageUrl:
      'https://images.unsplash.com/photo-1601758228041-f3b2795255f1?auto=format&fit=crop&w=800&q=80',
    keywords: [],
    offersOnly: true,
  },
];

function RevealOnScroll({
  children,
  delayMs = 0,
  className = '',
}: {
  children: ReactNode;
  delayMs?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -30px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={`transition-all duration-700 ease-out ${
        visible ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'
      } ${className}`}
    >
      {children}
    </div>
  );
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
  const [catalogTags, setCatalogTags] = useState<CatalogTagItem[]>([]);
const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [onlyOffersLocal, setOnlyOffersLocal] = useState<boolean>(mode === 'offers');
  const [onlyFeaturedLocal, setOnlyFeaturedLocal] = useState<boolean>(false);
  const [activeHeroSrc, setActiveHeroSrc] = useState<string>(
    heroImageUrl?.trim() || DEFAULT_HERO_PET_IMAGE
  );

  useEffect(() => {
    setActiveHeroSrc(heroImageUrl?.trim() || DEFAULT_HERO_PET_IMAGE);
  }, [heroImageUrl]);

  const search = searchParams.get('q') ?? '';
  const showOffersOnly = mode === 'offers' || onlyOffersLocal;

  const categoryParam = searchParams.get('category') ?? '';
  const tagParam = searchParams.get('tag') ?? '';

  useEffect(() => {
    setSelectedCategoryId(categoryParam);
  }, [categoryParam]);

  useEffect(() => {
    setSelectedTagIds(tagParam ? [tagParam] : []);
  }, [tagParam]);

  useEffect(() => {
    setOnlyOffersLocal(mode === 'offers');
  }, [mode]);

  const loadProducts = useCallback((currentQuery: string) => {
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
  }, []);

  useEffect(() => {
    void loadProducts(search);
  }, [search, loadProducts]);

 useEffect(() => {
  api
    .get<CategoryItem[]>('/categories')
    .then((res) => setCategories(res.data))
    .catch(() => setCategories([]));

  api
    .get<CatalogTagItem[]>('/categories/tags')
    .then((res) => setCatalogTags(res.data))
    .catch(() => setCatalogTags([]));
}, []);



  const brands = useMemo(
    () => Array.from(new Set(products.map((p) => p.brand))).sort(),
    [products]
  );


  const visibleGroupedTags = useMemo(() => {
    const sourceProducts = selectedCategoryId
      ? products.filter((p) => p.categoryId === selectedCategoryId)
      : products;

    const usedIds = new Set<string>();
    for (const p of sourceProducts) {
      for (const t of p.tags ?? []) {
        usedIds.add(t.id);
      }
    }
    const map = new Map<string, CatalogTagItem[]>();
    for (const tag of catalogTags) {
      if (!usedIds.has(tag.id)) continue;
      const list = map.get(tag.groupName) ?? [];
      list.push(tag);
      map.set(tag.groupName, list);
    }
    return Array.from(map.entries());
  }, [products, catalogTags, selectedCategoryId]);

  const featuredProducts = useMemo(
    () => products.filter((p) => p.featured),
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
    if (onlyFeaturedLocal) {
      list = list.filter((p) => p.featured);
    }
    if (selectedTagIds.length > 0) {
      list = list.filter((p) => {
        const prodTagIds = new Set((p.tags ?? []).map((t) => t.id));
        return selectedTagIds.every((id) => prodTagIds.has(id));
      });
    }
    if (showOffersOnly) {
      list = [...list]
        .filter(isOfferOrBulkPack)
        .sort((a, b) => getOfferScore(b) - getOfferScore(a));
    } else {
      list = [...list].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
    }
    return list;
  }, [products, selectedCategoryId, selectedBrand, onlyFeaturedLocal, selectedTagIds, showOffersOnly]);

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
    nextParams.delete('category');
    nextParams.delete('tag');
    setSearchParams(nextParams, { replace: true });
    setSelectedBrand('');
    setSelectedCategoryId('');
    setSelectedTagIds([]);
    setOnlyFeaturedLocal(false);
    if (mode !== 'offers') {
      setOnlyOffersLocal(false);
    }
  };

  const scrollToCatalog = () => {
    const el = document.getElementById('catalogo');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleShowcaseClick = (card: QuickCategoryShowcase) => {
    setSelectedBrand('');
    if (card.offersOnly) {
      setSelectedCategoryId('');
      updateSearchQuery('');
      setOnlyOffersLocal(true);
      scrollToCatalog();
      return;
    }

    setOnlyOffersLocal(false);
    const matchedCategory = categories.find((cat) =>
      card.keywords.some((kw) => cat.name.toLowerCase().includes(kw))
    );

    if (matchedCategory) {
      updateSearchQuery('');
      setSelectedCategoryId(matchedCategory.id);
    } else {
      setSelectedCategoryId('');
      updateSearchQuery(card.keywords[0] || '');
    }
    scrollToCatalog();
  };

  const accentColor = primaryColor || 'var(--color-primary)';
  const cleanPhone = normalizeWhatsappDigits(whatsappNumber, STORE_WHATSAPP);
  const resolvedTitle = heroTitle?.trim() || `Nutrición natural y real en ${storeName}`;
  const resolvedSubtitle =
    heroSubtitle?.trim() ||
    'Alimentos seleccionados, snacks saludables y suscripciones con despacho programado directo a tu puerta.';

  return (
    <div className="overflow-x-clip">
      {mode === 'home' ? (
        <>
          {/* Hero Banner Visual Interactivo */}
          <section
            className="relative overflow-hidden text-white"
            style={{
              background: `linear-gradient(135deg, ${accentColor} 0%, #1F2925 100%)`,
            }}
          >
            {/* Destellos decorativos suaves */}
            <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-28 left-10 h-72 w-72 rounded-full bg-terracotta-500/20 blur-3xl" />

            <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-10 sm:px-6 md:grid-cols-12 md:py-16 lg:px-8">
              <div className="md:col-span-7">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/15 px-3.5 py-1 text-xs font-bold tracking-wide text-white backdrop-blur-sm">
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  {tagline || 'Nutrición Real · Bienestar para tu Mascota'}
                </span>

                <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
                  {resolvedTitle}
                </h1>

                <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/85 sm:text-base">
                  {resolvedSubtitle}
                </p>

                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={scrollToCatalog}
                    className="inline-flex items-center gap-2 rounded-2xl bg-white px-6 py-3.5 text-sm font-extrabold text-ink shadow-lg transition duration-300 hover:-translate-y-0.5 hover:bg-oat"
                  >
                    Explorar catálogo
                    <ArrowDownRight className="h-4 w-4 text-sage-700" />
                  </button>

                  <Link
                    to="/ofertas"
                    className="inline-flex items-center gap-1.5 rounded-2xl bg-terracotta-500 px-5 py-3.5 text-sm font-bold text-white shadow-lg transition duration-300 hover:-translate-y-0.5 hover:bg-terracotta-600"
                  >
                    <Flame className="h-4 w-4" />
                    Ver Ofertas / Packs
                  </Link>

                  <a
                    href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(
                      `Hola ${storeName}, necesito asesoría sobre alimentos para mi mascota.`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-2xl border border-white/20 bg-white/10 px-5 py-3.5 text-sm font-bold text-white backdrop-blur-sm transition hover:bg-white/20"
                  >
                    <MessageCircle className="h-4 w-4" />
                    WhatsApp
                  </a>
                </div>

                <div className="mt-7 grid grid-cols-3 gap-3 border-t border-white/15 pt-5 text-xs text-white/85 sm:max-w-lg">
                  <div>
                    <strong className="block text-lg font-extrabold text-white sm:text-xl">
                      {products.length > 0 ? `+${products.length}` : '100%'}
                    </strong>
                    <span>Productos activos</span>
                  </div>
                <div>
                    <strong className="block text-lg font-extrabold text-white sm:text-xl">
                      {(() => {
                        const maxDiscount = Math.max(
                          0,
                          ...products.flatMap((p) =>
                            p.variants.map((v) => v.subscriptionDiscountPercent || 0)
                          )
                        );
                        return maxDiscount > 0 ? `Hasta ${maxDiscount}%` : 'Activa';
                      })()}
                    </strong>
                    <span>Ahorro suscripción</span>
                  </div>
                  <div>
                    <strong className="block text-sm font-extrabold text-white sm:text-base">
                      {deliveryDaysLabel || 'Lun / Mié / Vie'}
                    </strong>
                    <span>Despacho programado</span>
                  </div>
                </div>
              </div>

              {/* Composición fotográfica interactiva con tarjetas flotantes */}
              <div className="relative md:col-span-5">
                <div className="group relative mx-auto max-w-md overflow-hidden rounded-3xl border-4 border-white/25 bg-white/10 shadow-2xl">
                  <img
                    src={activeHeroSrc}
                    alt={`Mascotas felices - ${storeName}`}
                    onError={() => {
                      if (activeHeroSrc !== FALLBACK_PET_IMAGE) {
                        setActiveHeroSrc(FALLBACK_PET_IMAGE);
                      }
                    }}
                    className="h-64 w-full object-cover transition duration-700 ease-out group-hover:scale-105 sm:h-80 md:h-[370px]"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
                  <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between rounded-2xl bg-white/95 px-3.5 py-2.5 text-ink shadow-md backdrop-blur-md">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="flex h-8 w-8 items-center justify-center rounded-xl text-white"
                        style={{ backgroundColor: accentColor }}
                      >
                        <Heart className="h-4 w-4 fill-current" />
                      </span>
                      <div>
                        <p className="text-xs font-extrabold leading-tight">
                          Alimentación Consciente
                        </p>
                        <p className="text-[11px] text-ink/65">
                          Stock verificado y despacho seguro
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-sage-100 px-2.5 py-1 text-[11px] font-extrabold text-sage-800">
                      Envío Chile
                    </span>
                  </div>
                </div>

                {/* Insignia flotante superior */}
                <div className="mt-3 flex items-center justify-center gap-2 sm:absolute sm:-left-4 sm:top-5 sm:mt-0 sm:justify-start">
                  <div className="flex items-center gap-2 rounded-2xl border border-sage-200 bg-white px-3.5 py-2 text-ink shadow-xl transition duration-300 hover:-translate-y-0.5">
                    <ShieldCheck className="h-4 w-4 text-sage-600" />
                    <span className="text-xs font-extrabold">
                      Calidad certificada para perros y gatos
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Vitrina de Productos Destacados */}
          {featuredProducts.length > 0 && (
            <section className="mx-auto max-w-7xl px-4 pt-10 pb-2 sm:px-6 lg:px-8">
              <RevealOnScroll>
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-0.5 text-xs font-extrabold uppercase tracking-wider text-amber-800">
                      <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                      Selección Recomendada
                    </span>
                    <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                      Productos Destacados
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOnlyFeaturedLocal(true);
                      scrollToCatalog();
                    }}
                    className="text-xs font-extrabold text-sage-700 underline hover:text-sage-900 sm:text-sm"
                  >
                    Ver todos los destacados ({featuredProducts.length})
                  </button>
                </div>
              </RevealOnScroll>

              <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {featuredProducts.slice(0, 8).map((product, idx) => (
                  <RevealOnScroll key={product.id} delayMs={Math.min(idx * 60, 240)}>
                    <ProductCard product={product} />
                  </RevealOnScroll>
                ))}
              </div>
            </section>
          )}

          {/* Vitrina Fotográfica Interactiva por Mascota / Necesidad */}
          <section className="mx-auto max-w-7xl px-4 pt-10 pb-4 sm:px-6 lg:px-8">
            <RevealOnScroll>
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-sage-700">
                    Explora por categoría
                  </span>
                  <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                    ¿Para quién buscas hoy?
                  </h2>
                </div>
                <p className="text-xs text-ink/65 sm:text-sm">
                  Toca una tarjeta para filtrar el catálogo al instante
                </p>
              </div>
            </RevealOnScroll>

            <div className="mt-6 grid grid-cols-2 gap-3.5 sm:gap-5 lg:grid-cols-4">
              {SHOWCASE_CARDS.map((card, index) => (
                <RevealOnScroll key={card.id} delayMs={index * 90}>
                  <button
                    type="button"
                    onClick={() => handleShowcaseClick(card)}
                    className="group relative flex h-48 w-full flex-col justify-end overflow-hidden rounded-3xl border border-sage-200/80 bg-ink text-left shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl sm:h-64"
                  >
                    <img
                      src={card.imageUrl}
                      alt={card.title}
                      loading="lazy"
                      className="absolute inset-0 h-full w-full object-cover transition duration-700 ease-out group-hover:scale-110"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent transition duration-300 group-hover:from-black/90" />

                    <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-extrabold text-ink backdrop-blur-sm sm:text-xs">
                      {card.badge}
                    </span>

                    <div className="relative z-10 p-3.5 text-white sm:p-5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-extrabold tracking-tight sm:text-xl">
                          {card.title}
                        </h3>
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm transition duration-300 group-hover:bg-white group-hover:text-ink">
                          <ArrowDownRight className="h-4 w-4" />
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-white/80 sm:text-xs">
                        {card.subtitle}
                      </p>
                    </div>
                  </button>
                </RevealOnScroll>
              ))}
            </div>
          </section>

          {/* Beneficios */}
          <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
            <RevealOnScroll>
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  {
                    icon: CreditCard,
                    title: 'Pago Online Seguro',
                    desc: 'Webpay Plus, transferencia bancaria y pago contra entrega.',
                  },
                  {
                    icon: ShieldCheck,
                    title: 'Stock en Tiempo Real',
                    desc: 'Inventario verificado al instante en cada formato.',
                  },
                  {
                    icon: Truck,
                    title: 'Despacho Programado',
                    desc: 'Entrega directa a domicilio o retiro coordinado.',
                  },
                  {
                    icon: MessageCircle,
                    title: 'Asesoría Directa',
                    desc: `Atención personalizada de ${storeName} por WhatsApp.`,
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="flex items-start gap-3 rounded-2xl border border-sage-200/80 bg-white p-4 shadow-xs transition duration-300 hover:-translate-y-0.5 hover:border-sage-300 hover:shadow-md"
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
            </RevealOnScroll>
          </section>

          {/* Franja Visual Editorial de Confianza y Suscripción */}
          <section className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
            <RevealOnScroll>
              <div className="overflow-hidden rounded-3xl border border-sage-200/90 bg-white shadow-sm">
                <div className="grid items-center md:grid-cols-12">
                  <div className="relative h-56 overflow-hidden sm:h-72 md:col-span-5 md:h-full">
                    <img
                      src={LIFESTYLE_BANNER_IMAGE}
                      alt="Mascota saludable disfrutando nutrición natural"
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-700 hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-tr from-black/45 via-transparent to-transparent" />
                    <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-xs font-extrabold text-ink shadow-sm">
                      <Award className="h-3.5 w-3.5 text-terracotta-500" />
                      Suscripción Flexible
                    </span>
                  </div>

                  <div className="p-6 sm:p-8 md:col-span-7">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-100 px-3 py-1 text-xs font-extrabold text-sage-800">
                      Bienestar que se nota
                    </span>
                    <h2 className="mt-3 text-xl font-extrabold tracking-tight text-ink sm:text-3xl">
                      Programa su alimento y ahorra todos los meses
                    </h2>
                    <p className="mt-2.5 text-xs leading-relaxed text-ink/70 sm:text-sm">
                      Olvídate de quedarte sin alimento. Activa despacho recurrente en tus formatos favoritos o aprovecha nuestros sacos ahorro con stock garantizado.
                    </p>

                    <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                      {[
                        'Proteínas seleccionadas y digestión saludable',
                        'Descuentos exclusivos en packs y suscripciones',
                        'Seguimiento en línea con código único de pedido',
                        'Pausa o modifica tu frecuencia cuando quieras',
                      ].map((point) => (
                        <div key={point} className="flex items-start gap-2 text-xs font-semibold text-ink/80">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sage-600" />
                          <span>{point}</span>
                        </div>
                      ))}
                    </div>

                    <div className="mt-6 flex flex-wrap gap-3">
                      <Link
                        to="/ofertas"
                        style={{ backgroundColor: accentColor }}
                        className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:opacity-95 sm:text-sm"
                      >
                        <Flame className="h-4 w-4" />
                        Ver productos con ahorro
                      </Link>
                      <button
                        type="button"
                        onClick={scrollToCatalog}
                        className="rounded-xl border border-sage-200 bg-oat px-4 py-2.5 text-xs font-bold text-ink transition hover:border-sage-400 sm:text-sm"
                      >
                        Ir directo al catálogo
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </RevealOnScroll>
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
        <RevealOnScroll>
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
        </RevealOnScroll>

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

        {visibleGroupedTags.length > 0 && (
          <div className="mt-3 space-y-2 rounded-2xl border border-sage-200/80 bg-white/80 p-3.5">
            {visibleGroupedTags.map(([groupName, groupTags]) => (
              <div key={groupName} className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-extrabold uppercase tracking-wider text-ink/60">
                  {groupName}:
                </span>
                {groupTags.map((tag) => {
                  const active = selectedTagIds.includes(tag.id);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() =>
                        setSelectedTagIds((prev) =>
                          prev.includes(tag.id)
                            ? prev.filter((id) => id !== tag.id)
                            : [...prev, tag.id]
                        )
                      }
                      style={
                        active
                          ? { backgroundColor: accentColor, borderColor: accentColor }
                          : undefined
                      }
                      className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                        active
                          ? 'text-white shadow-2xs'
                          : 'border-sage-200 bg-oat text-ink/75 hover:border-sage-400'
                      }`}
                    >
                      {tag.name}
                    </button>
                  );
                })}
              </div>
            ))}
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
              {showOffersOnly && !search && !selectedBrand && selectedTagIds.length === 0
                ? 'Por el momento no hay ofertas o packs mayoristas publicados.'
                : search || selectedBrand || selectedTagIds.length > 0
                ? 'No encontramos productos disponibles con los filtros seleccionados.'
                : 'Esta tienda aún no tiene productos publicados en su catálogo.'}
            </p>
            <p className="mt-1 text-xs text-ink/65">
              {search || selectedBrand || showOffersOnly || selectedTagIds.length > 0
                ? 'Prueba limpiar los filtros o explorar todo el catálogo disponible.'
                : `Si necesitas ayuda directa, contáctanos por WhatsApp con ${storeName}.`}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              {(search ||
              selectedBrand ||
              selectedCategoryId ||
              selectedTagIds.length > 0 ||
              (mode !== 'offers' && onlyOffersLocal)) && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-bold text-terracotta-600 underline hover:text-terracotta-500"
              >
                Limpiar filtros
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
            {displayedProducts.map((product, idx) => (
              <RevealOnScroll key={product.id} delayMs={Math.min(idx * 50, 250)}>
                <ProductCard product={product} />
              </RevealOnScroll>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}