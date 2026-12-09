import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ChevronDown,
  Flame,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { useCartStore, computeCartTotals } from '../store/useCartStore';
import { useAuthStore } from '../store/useAuthStore';
import { useTenantStore } from '../store/useTenantStore';
import { getStoreInitials } from '../lib/tenant';
import { api } from '../lib/api';
import type { CatalogTagItem, CategoryItem, Product } from '../types/api';

export function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const items = useCartStore((s) => s.items);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);
  const { itemCount } = computeCartTotals(items);
  const user = useAuthStore((s) => s.user);
  const storeName = useTenantStore((s) => s.name) || 'Tienda Online';
  const tagline = useTenantStore((s) => s.tagline);
  const announcementBar = useTenantStore((s) => s.announcementBar);
  const logoUrl = useTenantStore((s) => s.logoUrl);
  const primaryColor = useTenantStore((s) => s.primaryColor);
  const brandBgStyle = { backgroundColor: primaryColor || 'var(--color-primary)' };

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [catalogTags, setCatalogTags] = useState<CatalogTagItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [hoveredCatId, setHoveredCatId] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<CategoryItem[]>('/categories')
      .then((res) => setCategories(res.data))
      .catch(() => setCategories([]));

    api
      .get<CatalogTagItem[]>('/categories/tags')
      .then((res) => setCatalogTags(res.data))
      .catch(() => setCatalogTags([]));

    api
      .get<Product[]>('/products')
      .then((res) => setProducts(res.data))
      .catch(() => setProducts([]));
  }, [storeName]);

  // Cruza cada categoría con los grupos de etiquetas que realmente tienen productos en ella
  const categoryMenus = useMemo(() => {
    const result = new Map<string, Array<[string, CatalogTagItem[]]>>();
    for (const cat of categories) {
      const usedTagIds = new Set<string>();
      for (const p of products) {
        if (p.categoryId === cat.id) {
          for (const t of p.tags ?? []) {
            usedTagIds.add(t.id);
          }
        }
      }
      const groupMap = new Map<string, CatalogTagItem[]>();
      for (const tag of catalogTags) {
        if (!usedTagIds.has(tag.id)) continue;
        const list = groupMap.get(tag.groupName) ?? [];
        list.push(tag);
        groupMap.set(tag.groupName, list);
      }
      result.set(cat.id, Array.from(groupMap.entries()));
    }
    return result;
  }, [categories, catalogTags, products]);

  const isAdminRole =
    user?.role === 'ROLE_ADMIN' ||
    user?.role === 'ROLE_OPERATOR' ||
    user?.role === 'ROLE_SUPER_ADMIN';
  const quickQuery = searchParams.get('q') ?? '';
  const activeCategoryParam = searchParams.get('category') ?? '';
  const isCatalogView =
    location.pathname === '/' ||
    location.pathname === '/catalogo' ||
    location.pathname === '/ofertas';

  const handleQuickSearch = (value: string) => {
    const nextParams = new URLSearchParams(searchParams);
    if (value.trim()) {
      nextParams.set('q', value);
    } else {
      nextParams.delete('q');
    }

    if (isCatalogView) {
      setSearchParams(nextParams, { replace: true });
    } else {
      const qs = nextParams.toString();
      navigate(qs ? `/catalogo?${qs}` : '/catalogo');
    }
  };

  const handleSelectCategoryNav = (categoryId: string, tagId?: string) => {
    setHoveredCatId(null);
    const nextParams = new URLSearchParams();
    if (categoryId) nextParams.set('category', categoryId);
    if (tagId) nextParams.set('tag', tagId);
    const qs = nextParams.toString();
    navigate(qs ? `/catalogo?${qs}` : '/catalogo');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-sage-200/70 bg-oat/95 backdrop-blur-md">
      {isAdminRole && user && (
        <div className="bg-slate-950 px-4 py-2 text-center text-xs font-semibold text-white shadow-sm">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-amber-300">
              <ShieldCheck className="h-4 w-4" />
              Modo Vista Previa Tienda (sesión activa: {user.email})
            </span>
            <Link
              to={user.role === 'ROLE_SUPER_ADMIN' ? '/superadmin' : '/admin'}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-4 py-1 text-xs font-extrabold text-slate-950 shadow-xs transition hover:bg-emerald-400"
            >
              {user.role === 'ROLE_SUPER_ADMIN'
                ? 'Volver al Panel SuperAdmin'
                : user.role === 'ROLE_OPERATOR'
                ? 'Volver al Panel Reparto'
                : 'Volver al Panel Admin'}
            </Link>
          </div>
        </div>
      )}

      {announcementBar && (
        <div
          className="px-4 py-1.5 text-center text-xs font-medium text-white"
          style={brandBgStyle}
        >
          <div className="mx-auto flex max-w-7xl items-center justify-center gap-2">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-white/90" />
            <span>{announcementBar}</span>
          </div>
        </div>
      )}

      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <Link to="/" className="flex shrink-0 items-center gap-2.5">
          {logoUrl ? (
            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-sage-200 bg-white shadow-sm">
              <img
                src={logoUrl}
                alt={storeName}
                className="h-full w-full object-contain"
              />
            </div>
          ) : (
            <div
              className="flex h-10 w-10 items-center justify-center rounded-2xl text-sm font-extrabold tracking-tight text-white shadow-sm"
              style={brandBgStyle}
            >
              {getStoreInitials(storeName)}
            </div>
          )}
          <div>
            <span className="block text-base font-extrabold tracking-tight text-ink sm:text-lg">
              {storeName}
            </span>
            {tagline && (
              <span className="block text-[11px] font-medium text-ink/65">
                {tagline}
              </span>
            )}
          </div>
        </Link>

        <nav className="hidden items-center gap-5 text-sm font-semibold text-ink/80 md:flex">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              isActive ? 'text-sage-600 font-bold' : 'transition hover:text-sage-600'
            }
          >
            Inicio
          </NavLink>
          <NavLink
            to="/catalogo"
            className={({ isActive }) =>
              isActive ? 'text-sage-600 font-bold' : 'transition hover:text-sage-600'
            }
          >
            Catálogo
          </NavLink>
          <NavLink
            to="/ofertas"
            className={({ isActive }) =>
              `inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold transition ${
                isActive
                  ? 'bg-terracotta-500 text-white shadow-xs'
                  : 'bg-terracotta-50 text-terracotta-600 hover:bg-terracotta-100'
              }`
            }
          >
            <Flame className="h-3.5 w-3.5" />
            Ofertas / Packs
          </NavLink>
          <NavLink
            to="/contacto"
            className={({ isActive }) =>
              isActive ? 'text-sage-600 font-bold' : 'transition hover:text-sage-600'
            }
          >
            Contacto
          </NavLink>

          {user && !isAdminRole && (
            <NavLink
              to="/account"
              className={({ isActive }) =>
                isActive ? 'text-sage-600 font-bold' : 'transition hover:text-sage-600'
              }
            >
              Mis Pedidos
            </NavLink>
          )}
        </nav>

        <div className="flex items-center gap-2">
          {/* Buscador rápido en tiempo real */}
          <div className="relative hidden sm:block sm:w-44 lg:w-60">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink/45" />
            <input
              type="text"
              value={quickQuery}
              onChange={(e) => handleQuickSearch(e.target.value)}
              placeholder="Buscar producto..."
              aria-label="Buscar en catálogo"
              className="w-full rounded-full border border-sage-200 bg-white py-2 pl-8 pr-7 text-xs font-medium text-ink placeholder:text-ink/45 focus:border-sage-500 focus:outline-none"
            />
            {quickQuery && (
              <button
                type="button"
                onClick={() => handleQuickSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink/45 hover:text-ink"
                aria-label="Limpiar búsqueda"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {user ? (
            <Link
              to={
                user.role === 'ROLE_SUPER_ADMIN'
                  ? '/superadmin'
                  : user.role === 'ROLE_ADMIN' || user.role === 'ROLE_OPERATOR'
                  ? '/admin'
                  : '/account'
              }
              className="inline-flex items-center gap-2 rounded-full border border-sage-200 bg-white px-3.5 py-2 text-xs font-semibold text-ink transition hover:border-sage-500 sm:text-sm"
            >
              <User className="h-4 w-4 text-sage-600" />
              <span className="hidden sm:inline">{user.fullName.split(' ')[0]}</span>
            </Link>
          ) : (
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 rounded-full border border-sage-200 bg-white px-3.5 py-2 text-xs font-semibold text-ink transition hover:border-sage-500 sm:text-sm"
            >
              <User className="h-4 w-4 text-sage-600" />
              <span>Ingresar</span>
            </Link>
          )}

          {!isAdminRole && (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              style={brandBgStyle}
              className="relative inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:opacity-90 sm:text-sm"
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="hidden sm:inline">Carrito</span>
              {itemCount > 0 && (
                <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-terracotta-500 px-1.5 text-[11px] font-bold text-white">
                  {itemCount}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Barra secundaria de Categorías con desplegables dinámicos (Desktop) */}
      {categories.length > 0 && (
        <div className="hidden border-t border-sage-200/60 bg-white/85 md:block">
          <div className="mx-auto flex max-w-7xl items-center gap-1 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => handleSelectCategoryNav('')}
              className={`px-3 py-2 text-xs font-bold transition ${
                location.pathname === '/catalogo' && !activeCategoryParam
                  ? 'border-b-2 border-sage-600 text-sage-700'
                  : 'text-ink/70 hover:text-sage-600'
              }`}
            >
              Todo el Catálogo
            </button>

            {categories.map((cat) => {
              const groups = categoryMenus.get(cat.id) ?? [];
              const hasDropdown = groups.length > 0;
              const isSelected = activeCategoryParam === cat.id;

              return (
                <div
                  key={cat.id}
                  className="relative"
                  onMouseEnter={() => setHoveredCatId(cat.id)}
                  onMouseLeave={() => setHoveredCatId((prev) => (prev === cat.id ? null : prev))}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectCategoryNav(cat.id)}
                    className={`inline-flex items-center gap-1 px-3 py-2 text-xs font-bold transition ${
                      isSelected
                        ? 'border-b-2 border-sage-600 text-sage-700'
                        : 'text-ink/80 hover:text-sage-600'
                    }`}
                  >
                    <span>{cat.name}</span>
                    {hasDropdown && (
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-150 ${
                          hoveredCatId === cat.id ? 'rotate-180 text-sage-600' : 'text-ink/45'
                        }`}
                      />
                    )}
                  </button>

                  {hasDropdown && hoveredCatId === cat.id && (
                    <div className="absolute left-0 top-full z-50 min-w-[240px] rounded-b-2xl rounded-tr-2xl border border-sage-200 bg-white p-3.5 shadow-xl">
                      <div className="mb-2 border-b border-sage-100 pb-2">
                        <button
                          type="button"
                          onClick={() => handleSelectCategoryNav(cat.id)}
                          className="text-xs font-extrabold text-sage-700 hover:underline"
                        >
                          Ver todo en {cat.name} →
                        </button>
                      </div>

                      <div className="space-y-3">
                        {groups.map(([groupName, groupTags]) => (
                          <div key={groupName}>
                            <span className="block text-[10px] font-extrabold uppercase tracking-wider text-ink/45">
                              {groupName}
                            </span>
                            <div className="mt-1 flex flex-col gap-0.5">
                              {groupTags.map((tag) => (
                                <button
                                  key={tag.id}
                                  type="button"
                                  onClick={() => handleSelectCategoryNav(cat.id, tag.id)}
                                  className="rounded-lg px-2 py-1 text-left text-xs font-semibold text-ink/80 transition hover:bg-oat hover:text-sage-700"
                                >
                                  {tag.name}
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Sub-barra móvil: carrusel horizontal de enlaces y buscador */}
      <div className="flex flex-col gap-2 border-t border-sage-200/60 px-4 py-2 md:hidden">
        <div className="no-scrollbar flex w-full items-center gap-1.5 overflow-x-auto whitespace-nowrap text-xs font-bold">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 ${
                isActive ? 'bg-sage-500 text-white' : 'text-ink/75'
              }`
            }
          >
            Inicio
          </NavLink>
          <NavLink
            to="/catalogo"
            className={({ isActive }) =>
              `shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 ${
                isActive ? 'bg-sage-500 text-white' : 'text-ink/75'
              }`
            }
          >
            Catálogo
          </NavLink>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleSelectCategoryNav(cat.id)}
              className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 ${
                activeCategoryParam === cat.id
                  ? 'bg-sage-500 text-white'
                  : 'bg-white text-ink/75'
              }`}
            >
              {cat.name}
            </button>
          ))}
          <NavLink
            to="/ofertas"
            className={({ isActive }) =>
              `inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 ${
                isActive ? 'bg-terracotta-500 text-white' : 'bg-terracotta-50 text-terracotta-600'
              }`
            }
          >
            <Flame className="h-3 w-3 shrink-0" />
            Ofertas
          </NavLink>
          <NavLink
            to="/contacto"
            className={({ isActive }) =>
              `shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 ${
                isActive ? 'bg-sage-500 text-white' : 'text-ink/75'
              }`
            }
          >
            Contacto
          </NavLink>
          {user && !isAdminRole && (
            <NavLink
              to="/account"
              className={({ isActive }) =>
                `shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 ${
                  isActive ? 'bg-sage-500 text-white' : 'text-ink/75'
                }`
              }
            >
              Mis Pedidos
            </NavLink>
          )}
        </div>

        <div className="relative w-full sm:hidden">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink/45" />
          <input
            type="text"
            value={quickQuery}
            onChange={(e) => handleQuickSearch(e.target.value)}
            placeholder="Buscar..."
            className="w-full rounded-full border border-sage-200 bg-white py-1.5 pl-8 pr-3 text-xs text-ink focus:border-sage-500 focus:outline-none"
          />
        </div>
      </div>
    </header>
  );
}