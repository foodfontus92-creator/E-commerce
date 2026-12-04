import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  SlidersHorizontal,
  ShieldCheck,
  Truck,
  RefreshCw,
  CreditCard,
} from 'lucide-react';
import { api, extractErrorMessage } from '../lib/api';
import type { FoodType, LifeStage, PetType, Product } from '../types/api';
import { ProductCard } from '../components/ProductCard';
import { useTenantStore } from '../store/useTenantStore';

export function HomePage() {
  const storeName = useTenantStore((s) => s.name);
  const primaryColor = useTenantStore((s) => s.primaryColor);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [petType, setPetType] = useState<PetType | ''>('');
  const [lifeStage, setLifeStage] = useState<LifeStage | ''>('');
  const [foodType, setFoodType] = useState<FoodType | ''>('');
  const [search, setSearch] = useState<string>('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params: Record<string, string> = {};
    if (petType) params.petType = petType;
    if (lifeStage) params.lifeStage = lifeStage;
    if (foodType) params.foodType = foodType;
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
  }, [petType, lifeStage, foodType, search]);

  const brands = useMemo(
    () => Array.from(new Set(products.map((p) => p.brand))),
    [products]
  );

  const clearFilters = () => {
    setPetType('');
    setLifeStage('');
    setFoodType('');
    setSearch('');
  };

  return (
    <div>
      {/* Hero */}
      <section
        className="relative overflow-hidden text-white"
        style={{
          background: `linear-gradient(135deg, ${primaryColor || 'var(--color-primary)'}, #1F2925)`,
        }}
      >
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 md:grid-cols-2 md:py-16 lg:px-8">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1 text-xs font-bold tracking-wide text-terracotta-100 backdrop-blur-sm">
              {storeName ? `${storeName} · ` : ''}Despachos programados en Santiago · Lun, Mié y Vie
            </span>
            <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              Nutrición real y fresca directo a su plato
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-sage-100 sm:text-base">
              Alimento súper premium, dieta BARF congelada y snacks naturales para perros y
              gatos. Suscríbete mensualmente con hasta 15% de descuento y paga seguro con
              Webpay Plus.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a
                href="#catalogo"
                className="rounded-2xl bg-terracotta-500 px-6 py-3.5 text-sm font-bold text-white shadow-md transition hover:bg-terracotta-600"
              >
                Ver catálogo completo
              </a>
              <button
                type="button"
                onClick={() => {
                  setPetType('DOG');
                  document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="rounded-2xl bg-white/15 px-5 py-3.5 text-sm font-bold text-white backdrop-blur-sm transition hover:bg-white/25"
              >
                Perros
              </button>
              <button
                type="button"
                onClick={() => {
                  setPetType('CAT');
                  document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="rounded-2xl bg-white/15 px-5 py-3.5 text-sm font-bold text-white backdrop-blur-sm transition hover:bg-white/25"
              >
                Gatos
              </button>
            </div>
          </div>

          <div className="relative hidden md:block">
            <div className="overflow-hidden rounded-3xl border-4 border-white/20 shadow-2xl">
              <img
                src="https://images.unsplash.com/photo-1587300003388-59208cc962cb?auto=format&fit=crop&w=900&q=80"
                alt="Perro feliz esperando su alimento"
                className="h-[340px] w-full object-cover"
              />
            </div>
            <div className="absolute -bottom-4 -left-4 rounded-2xl bg-white p-4 text-ink shadow-xl">
              <p className="text-xs font-bold text-terracotta-600">Corte horario 14:00 hrs</p>
              <p className="text-sm font-extrabold">Pide antes de las 14:00 y recibe hoy*</p>
              <p className="text-[11px] text-ink/60">*Válido Lunes, Miércoles y Viernes</p>
            </div>
          </div>
        </div>
      </section>

      {/* Beneficios */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Truck,
              title: 'Despacho Lun / Mié / Vie',
              desc: 'Ventana 10:00 a 18:00 hrs o retiro gratis en Providencia.',
            },
            {
              icon: RefreshCw,
              title: 'Suscripción Mensual',
              desc: 'Ahorra entre 10% y 15% en cada saco programado.',
            },
            {
              icon: CreditCard,
              title: 'Webpay Plus y Multi-pago',
              desc: 'Débito, crédito, transferencia, contra entrega o billeteras.',
            },
            {
              icon: ShieldCheck,
              title: 'Stock y Calidad Real',
              desc: 'Asesoría nutricional directa vía WhatsApp.',
            },
          ].map((item) => (
            <div
              key={item.title}
              className="flex items-start gap-3 rounded-2xl border border-sage-200/80 bg-white p-4 shadow-xs"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sage-50 text-sage-600">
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
            <span>Filtrar catálogo</span>
            {brands.length > 0 && (
              <span className="rounded-full bg-sand px-2.5 py-0.5 text-xs font-semibold text-ink/70">
                {products.length} productos
              </span>
            )}
          </div>

          <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar marca o receta..."
                className="w-full rounded-xl border border-sage-200 bg-oat py-2.5 pl-9 pr-3 text-xs font-medium text-ink focus:border-sage-500 focus:outline-none"
              />
            </div>

            <select
              value={petType}
              onChange={(e) => setPetType(e.target.value as PetType | '')}
              className="rounded-xl border border-sage-200 bg-oat px-3 py-2.5 text-xs font-semibold text-ink focus:border-sage-500 focus:outline-none"
            >
              <option value="">Todas las mascotas</option>
              <option value="DOG">Perros</option>
              <option value="CAT">Gatos</option>
            </select>

            <select
              value={lifeStage}
              onChange={(e) => setLifeStage(e.target.value as LifeStage | '')}
              className="rounded-xl border border-sage-200 bg-oat px-3 py-2.5 text-xs font-semibold text-ink focus:border-sage-500 focus:outline-none"
            >
              <option value="">Todas las etapas</option>
              <option value="PUPPY">Cachorro / Kitten</option>
              <option value="ADULT">Adulto</option>
              <option value="SENIOR">Senior</option>
            </select>

            <select
              value={foodType}
              onChange={(e) => setFoodType(e.target.value as FoodType | '')}
              className="rounded-xl border border-sage-200 bg-oat px-3 py-2.5 text-xs font-semibold text-ink focus:border-sage-500 focus:outline-none"
            >
              <option value="">Todos los formatos</option>
              <option value="DRY">Alimento Seco (Extrusado)</option>
              <option value="WET">Alimento Húmedo</option>
              <option value="BARF">Dieta BARF Congelada</option>
              <option value="SNACKS">Snacks Naturales</option>
            </select>
          </div>

          {(petType || lifeStage || foodType || search) && (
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
        ) : products.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-sage-200 bg-white p-10 text-center">
            <p className="text-base font-bold text-ink">
              No encontramos productos con esos filtros.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-3 rounded-xl bg-sage-500 px-4 py-2 text-xs font-bold text-white"
            >
              Mostrar todo el catálogo
            </button>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
