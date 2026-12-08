import { useEffect } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AlertTriangle, Lock, RefreshCw, Store } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { CartDrawer } from './components/CartDrawer';
import { ProtectedRoute } from './components/ProtectedRoute';
import { HomePage } from './pages/HomePage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { WebpayReturnPage } from './pages/WebpayReturnPage';
import { OrderConfirmationPage } from './pages/OrderConfirmationPage';
import { OrderReceiptPage } from './pages/OrderReceiptPage';
import { OrderTrackingPage } from './pages/OrderTrackingPage';
import { DriverDeliveryPage } from './pages/DriverDeliveryPage';
import { ContactPage } from './pages/ContactPage';
import { AuthPage } from './pages/AuthPage';
import { AccountPage } from './pages/AccountPage';
import { AdminPage } from './pages/AdminPage';
import { AdminOrdersPage } from './pages/AdminOrdersPage';
import { SuperAdminPage } from './pages/SuperAdminPage';
import { PlatformLandingPage } from './pages/PlatformLandingPage';
import { useAuthStore } from './store/useAuthStore';
import { useTenantStore } from './store/useTenantStore';
import { isPlatformPortalMode } from './lib/tenant';

function AppShell() {
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const authInitialized = useAuthStore((s) => s.initialized);
  const bootstrapSession = useAuthStore((s) => s.bootstrapSession);

  const slug = useTenantStore((s) => s.slug);
  const storeName = useTenantStore((s) => s.name);
  const tenantLoading = useTenantStore((s) => s.loading);
  const tenantError = useTenantStore((s) => s.error);
  const errorStatus = useTenantStore((s) => s.errorStatus);
  const fetchStorefrontConfig = useTenantStore((s) => s.fetchStorefrontConfig);

  const portalMode = isPlatformPortalMode();
  const isSuperAdminRoute = location.pathname.startsWith('/superadmin');
  const isAdminRoute = location.pathname.startsWith('/admin');
  const isDriverRoute = location.pathname.startsWith('/reparto/');
  const isPlatformRoute =
    portalMode ||
    isSuperAdminRoute ||
    isAdminRoute ||
    isDriverRoute ||
    location.pathname.startsWith('/login') ||
    location.pathname.startsWith('/auth');

  useEffect(() => {
    void bootstrapSession();
  }, [bootstrapSession]);

  useEffect(() => {
    if (!portalMode) {
      void fetchStorefrontConfig();
    }
  }, [portalMode, location.search, fetchStorefrontConfig]);

  if (isSuperAdminRoute) {
    return (
      <Routes>
        <Route path="/superadmin" element={<SuperAdminPage />} />
      </Routes>
    );
  }

  if (isAdminRoute && !portalMode) {
    return (
      <Routes>
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/admin/orders" element={<AdminOrdersPage />} />
      </Routes>
    );
  }

  if (isDriverRoute && !portalMode) {
    return (
      <Routes>
        <Route path="/reparto/:token" element={<DriverDeliveryPage />} />
      </Routes>
    );
  }

  if (portalMode) {
    if (location.pathname === '/' && !authInitialized) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm font-semibold text-slate-300">
          Verificando sesión...
        </div>
      );
    }

    if (
      authInitialized &&
      user?.role === 'ROLE_SUPER_ADMIN' &&
      location.pathname === '/'
    ) {
      return <Navigate to="/superadmin" replace />;
    }

    return (
      <Routes>
        <Route
          path="/"
          element={
            user?.role === 'ROLE_SUPER_ADMIN' ? (
              <Navigate to="/superadmin" replace />
            ) : (
              <PlatformLandingPage />
            )
          }
        />
        <Route
          path="/auth"
          element={
            <div className="min-h-screen bg-oat text-ink">
              <AuthPage />
            </div>
          }
        />
        <Route
          path="/login"
          element={
            <div className="min-h-screen bg-oat text-ink">
              <AuthPage />
            </div>
          }
        />
        <Route path="/superadmin" element={<SuperAdminPage />} />
        <Route path="*" element={<PlatformLandingPage />} />
      </Routes>
    );
  }

  if (tenantLoading && !isPlatformRoute) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-oat px-4 text-ink">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-sage-200 border-t-sage-600" />
        <p className="mt-4 text-sm font-semibold text-ink/70">Cargando tienda...</p>
      </div>
    );
  }

  if (!isPlatformRoute && errorStatus === 404) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-oat px-4 text-center text-ink">
        <div className="max-w-md rounded-3xl border border-sage-200 bg-white p-8 shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sand text-ink/70">
            <Store className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-xl font-extrabold text-ink">Tienda no encontrada</h1>
          <p className="mt-2 text-sm text-ink/70">
            No encontramos ninguna tienda asociada a <code className="font-bold">{slug}</code>.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <a
              href="https://tienda.fodtech.cl"
              className="rounded-2xl bg-sage-500 px-5 py-2.5 text-xs font-extrabold text-white transition hover:bg-sage-600"
            >
              Ir a tienda principal
            </a>
            <Link
              to="/login"
              className="rounded-2xl border border-sage-200 px-5 py-2.5 text-xs font-bold text-ink hover:bg-sand"
            >
              Acceso Plataforma
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isPlatformRoute && errorStatus === 403) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-oat px-4 text-center text-ink">
        <div className="max-w-md rounded-3xl border border-amber-200 bg-white p-8 shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-xl font-extrabold text-ink">
            Tienda temporalmente suspendida
          </h1>
          <p className="mt-2 text-sm text-ink/70">
            La vitrina <code className="font-bold">{slug}</code> se encuentra deshabilitada en este momento.
          </p>
          <div className="mt-6 flex justify-center">
            <Link
              to="/login"
              className="rounded-2xl border border-sage-200 px-5 py-2.5 text-xs font-bold text-ink hover:bg-sand"
            >
              Acceso Administradores
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!isPlatformRoute && tenantError && !storeName) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-oat px-4 text-center text-ink">
        <div className="max-w-md rounded-3xl border border-red-200 bg-white p-8 shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-xl font-extrabold text-ink">No pudimos abrir la tienda</h1>
          <p className="mt-2 text-sm text-ink/70">
            No fue posible obtener la configuración de esta vitrina en este momento. Intenta nuevamente en unos segundos.
          </p>
          <button
            type="button"
            onClick={() => void fetchStorefrontConfig()}
            className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-sage-500 px-5 py-2.5 text-xs font-extrabold text-white transition hover:bg-sage-600"
          >
            <RefreshCw className="h-4 w-4" />
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-oat text-ink">
      <Navbar />
      <CartDrawer />
      <main className="flex-1">
          <Routes>
            <Route path="/" element={<HomePage mode="home" />} />
            <Route path="/catalogo" element={<HomePage mode="catalog" />} />
            <Route path="/ofertas" element={<HomePage mode="offers" />} />
            <Route path="/contacto" element={<ContactPage />} />
            <Route path="/producto/:slug" element={<ProductDetailPage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/checkout/webpay-return" element={<WebpayReturnPage />} />
            <Route
              path="/checkout/confirmation/:orderNumber"
              element={<OrderConfirmationPage />}
            />
            <Route path="/boleta/:orderNumber" element={<OrderReceiptPage />} />
            <Route path="/seguimiento/:orderNumber" element={<OrderTrackingPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/login" element={<AuthPage />} />
            <Route
              path="/account"
              element={
                <ProtectedRoute allowedRoles={['ROLE_CUSTOMER']}>
                  <AccountPage />
                </ProtectedRoute>
              }
            />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/admin/orders" element={<AdminOrdersPage />} />
            <Route path="/superadmin" element={<SuperAdminPage />} />
          </Routes>
        </main>
        <Footer />
      </div>
    );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}
