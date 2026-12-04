import { Link, NavLink } from 'react-router-dom';
import { ShoppingBag, User, ShieldCheck, Truck, Sparkles } from 'lucide-react';
import { useCartStore, computeCartTotals } from '../store/useCartStore';
import { useAuthStore } from '../store/useAuthStore';

export function Navbar() {
  const items = useCartStore((s) => s.items);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);
  const { itemCount } = computeCartTotals(items);
  const user = useAuthStore((s) => s.user);

  return (
    <header className="sticky top-0 z-40 border-b border-sage-200/70 bg-oat/95 backdrop-blur-md">
      <div className="bg-sage-600 px-4 py-1.5 text-center text-xs font-medium text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <Truck className="h-3.5 w-3.5 text-terracotta-100" />
            Despachos Lun, Mié y Vie (10:00–18:00 hrs) · Corte horario 14:00 hrs
          </span>
          <span className="hidden text-sage-200 sm:inline">|</span>
          <span className="inline-flex items-center gap-1">
            <Sparkles className="h-3.5 w-3.5 text-terracotta-100" />
            Envío gratis sobre $45.000 CLP
          </span>
        </div>
      </div>

      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sage-500 text-lg font-extrabold text-white shadow-sm">
            🐾
          </div>
          <div>
            <span className="block text-base font-extrabold tracking-tight text-ink sm:text-lg">
              Patitas & Nutrición
            </span>
            <span className="block text-[11px] font-medium text-sage-600">
              Alimento Real · Chile
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-6 text-sm font-semibold text-ink/80 md:flex">
          <NavLink
            to="/"
            className={({ isActive }) =>
              isActive ? 'text-sage-600' : 'transition hover:text-sage-600'
            }
          >
            Catálogo
          </NavLink>
          <a href="#reglas-despacho" className="transition hover:text-sage-600">
            Despacho Lun/Mié/Vie
          </a>
          {user && (
            <NavLink
              to="/account"
              className={({ isActive }) =>
                isActive ? 'text-sage-600' : 'transition hover:text-sage-600'
              }
            >
              Mis Pedidos y Suscripciones
            </NavLink>
          )}
          {user?.role === 'ROLE_ADMIN' && (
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
              Admin & Ruta
            </NavLink>
          )}
        </nav>

        <div className="flex items-center gap-2.5">
          {user ? (
            <Link
              to="/account"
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

          {user?.role === 'ROLE_ADMIN' && (
            <Link
              to="/admin"
              className="inline-flex items-center rounded-full bg-terracotta-500 p-2 text-white md:hidden"
              title="Panel Admin"
            >
              <ShieldCheck className="h-4 w-4" />
            </Link>
          )}

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="relative inline-flex items-center gap-2 rounded-full bg-sage-500 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-sage-600 sm:text-sm"
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="hidden sm:inline">Carrito</span>
            {itemCount > 0 && (
              <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-terracotta-500 px-1.5 text-[11px] font-bold text-white">
                {itemCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
