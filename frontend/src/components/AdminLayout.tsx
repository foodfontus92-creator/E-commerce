import { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, LogOut, ShieldCheck } from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import { useTenantStore } from '../store/useTenantStore';
import { getStoreInitials } from '../lib/tenant';

interface AdminLayoutProps {
  children: ReactNode;
}

export function AdminLayout({ children }: AdminLayoutProps) {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const storeName = useTenantStore((s) => s.name) || 'Mi Tienda';
  const logoUrl = useTenantStore((s) => s.logoUrl);
  const primaryColor = useTenantStore((s) => s.primaryColor);
  const accentColor = primaryColor || '#4A6B5D';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={storeName}
                className="h-10 w-10 rounded-xl border border-slate-200 bg-white object-cover"
              />
            ) : (
              <div
                className="flex h-10 w-10 items-center justify-center rounded-xl text-xs font-extrabold text-white shadow-xs"
                style={{ backgroundColor: accentColor }}
              >
                {getStoreInitials(storeName)}
              </div>
            )}

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-extrabold tracking-tight text-slate-900 sm:text-base">
                  {storeName}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                    user?.role === 'ROLE_OPERATOR'
                      ? 'bg-sky-100 text-sky-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  <ShieldCheck className="h-3 w-3" />
                  {user?.role === 'ROLE_OPERATOR' ? 'OPERADOR DESPACHO' : 'ADMIN TIENDA'}
                </span>
              </div>
              <p className="hidden text-xs text-slate-500 sm:block">
                {user?.role === 'ROLE_OPERATOR'
                  ? 'Gestión Operativa de Pedidos, Reparto y Hojas de Ruta'
                  : 'Panel de Gestión Comercial, Catálogo, Cupones y Despacho'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {user?.email && (
              <span className="hidden rounded-lg border border-slate-200 bg-slate-100 px-3 py-1.5 font-mono text-xs text-slate-700 lg:inline-block">
                {user.email}
              </span>
            )}
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:border-slate-300 hover:bg-slate-100"
            >
              <Eye className="h-3.5 w-3.5 text-slate-500" />
              <span className="hidden sm:inline">Ver Tienda (Vista Previa)</span>
              <span className="sm:hidden">Vista Previa</span>
            </Link>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Cerrar sesión</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
