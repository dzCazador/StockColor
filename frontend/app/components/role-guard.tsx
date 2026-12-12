"use client";

import type { ReactNode } from "react";
import { useAuth } from "../providers/auth-provider";
import type { UserRole } from "../services/session";

function ForbiddenScreen() {
  return (
    <main className="p-6">
      <div className="mx-auto max-w-2xl rounded-lg border border-red-200 bg-red-50 p-6">
        <h1 className="text-xl font-semibold text-red-800">Acceso denegado</h1>
        <p className="mt-2 text-sm text-red-700">No tenés permisos para ver esta sección.</p>
      </div>
    </main>
  );
}

function LoadingScreen({ message = "Cargando..." }: { message?: string }) {
  return (
    <main className="p-6">
      <p className="text-sm text-slate-600" role="status" aria-live="polite">
        {message}
      </p>
    </main>
  );
}

export function RoleGuard({
  allowedRoles,
  children,
}: {
  allowedRoles: UserRole[];
  children: ReactNode;
}) {
  const { rol, loading } = useAuth();

  if (loading) return <LoadingScreen message="Validando sesión..." />;
  if (!rol) return <LoadingScreen message="Redirigiendo al ingreso..." />;
  if (!allowedRoles.includes(rol)) return <ForbiddenScreen />;

  return <>{children}</>;
}
