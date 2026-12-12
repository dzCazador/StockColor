"use client";

import { useEffect } from "react";
import type { ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "../providers/auth-provider";

function LoadingScreen({ message = "Cargando..." }: { message?: string }) {
  return (
    <main className="p-6">
      <p className="text-sm text-slate-600" role="status" aria-live="polite">
        {message}
      </p>
    </main>
  );
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, loading } = useAuth();

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      const next = pathname ? `?next=${encodeURIComponent(pathname)}` : "";
      router.replace(`/login${next}`);
    }
  }, [isAuthenticated, loading, pathname, router]);

  if (loading) return <LoadingScreen message="Validando sesión..." />;
  if (!isAuthenticated) return <LoadingScreen message="Redirigiendo al ingreso..." />;

  return <>{children}</>;
}
