import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Building2,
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

  const isAdminRole =
    user?.role === 'ROLE_ADMIN' ||
    user?.role === 'ROLE_OPERATOR' ||
    user?.role === 'ROLE_SUPER_ADMIN';
  const quickQuery = searchParams.get('q') ?? '';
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

  return (
    <header className="sticky top-0 z-40 border-b border-sage-200/70 bg-oat/95 backdrop-blur-md">
      {(user?.role === 'ROLE_ADMIN' || user?.role === 'ROLE_OPERATOR') && (
        <div className="bg-slate-950 px-4 py-2 text-center text-xs font-semibold text-white shadow-sm">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-amber-300">
              <ShieldCheck className="h-4 w-4" />
              Modo Vista Previa Tienda (sesión activa: {user.email})
            </span>
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-4 py-1 text-xs font-extrabold text-slate-950 shadow-xs transition hover:bg-emerald-400"
            >
              {user.role === 'ROLE_OPERATOR'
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
            <img
              src={logoUrl}
              alt={storeName}
              className="h-10 w-10 rounded-2xl border border-sage-200 bg-white object-cover shadow-sm"
            />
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
          {(user?.role === 'ROLE_ADMIN' || user?.role === 'ROLE_OPERATOR') && (
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                `inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs ${
                  isActive
                    ? 'bg-terracotta-500 text-white'
                    : 'bg-terracotta-50 text-terracotta-600 hover:bg-terracotta-100'
                }`
              }
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {user.role === 'ROLE_OPERATOR' ? 'Reparto' : 'Admin'}
            </NavLink>
          )}
          {user?.role === 'ROLE_SUPER_ADMIN' && (
            <NavLink
              to="/superadmin"
              className={({ isActive }) =>
                `inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs ${
                  isActive
                    ? 'bg-ink text-white'
                    : 'bg-sand text-ink hover:bg-sage-100'
                }`
              }
            >
              <Building2 className="h-3.5 w-3.5" />
              SuperAdmin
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

          {(user?.role === 'ROLE_ADMIN' || user?.role === 'ROLE_OPERATOR') && (
            <Link
              to="/admin"
              className="inline-flex items-center rounded-full bg-terracotta-500 p-2 text-white md:hidden"
              title="Panel de Tienda"
            >
              <ShieldCheck className="h-4 w-4" />
            </Link>
          )}

          {user?.role === 'ROLE_SUPER_ADMIN' && (
            <Link
              to="/superadmin"
              className="inline-flex items-center rounded-full bg-ink p-2 text-white md:hidden"
              title="SuperAdmin SaaS"
            >
              <Building2 className="h-4 w-4" />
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

      {/* Sub-barra móvil: enlaces directos y buscador en pantallas pequeñas */}
      <div className="flex items-center justify-between gap-2 border-t border-sage-200/60 px-4 py-2 md:hidden">
        <div className="flex items-center gap-2 text-xs font-bold">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `rounded-lg px-2.5 py-1 ${isActive ? 'bg-sage-500 text-white' : 'text-ink/75'}`
            }
          >
            Inicio
          </NavLink>
          <NavLink
            to="/catalogo"
            className={({ isActive }) =>
              `rounded-lg px-2.5 py-1 ${isActive ? 'bg-sage-500 text-white' : 'text-ink/75'}`
            }
          >
            Catálogo
          </NavLink>
          <NavLink
            to="/ofertas"
            className={({ isActive }) =>
              `inline-flex items-center gap-1 rounded-lg px-2.5 py-1 ${
                isActive ? 'bg-terracotta-500 text-white' : 'bg-terracotta-50 text-terracotta-600'
              }`
            }
          >
            <Flame className="h-3 w-3" />
            Ofertas
          </NavLink>
          <NavLink
            to="/contacto"
            className={({ isActive }) =>
              `rounded-lg px-2.5 py-1 ${isActive ? 'bg-sage-500 text-white' : 'text-ink/75'}`
            }
          >
            Contacto
          </NavLink>
        </div>

        <div className="relative flex-1 sm:hidden">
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
