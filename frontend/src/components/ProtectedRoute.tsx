import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { getDefaultRouteForRole } from '../lib/roles';
import { useAuthStore } from '../store/useAuthStore';
import type { Role } from '../types/api';

interface ProtectedRouteProps {
  allowedRoles: Role[];
  redirectTo?: string;
  children: ReactNode;
}

export function ProtectedRoute({
  allowedRoles,
  redirectTo = '/login',
  children,
}: ProtectedRouteProps) {
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);

  if (!initialized) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-ink/60">
        Verificando permisos...
      </div>
    );
  }

  if (!user) {
    return <Navigate to={redirectTo} replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
  }

  return <>{children}</>;
}
