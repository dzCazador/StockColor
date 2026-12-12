"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "../services/api";
import {
  clearSession,
  getSession,
  setSession,
  type Session,
  type UserRole,
} from "../services/session";

type LoginResponse = {
  accessToken: string;
  usuario: {
    usuario: string;
    rol: UserRole;
  };
};

type MeResponse = {
  usuario: string;
  rol: UserRole;
};

type AuthContextValue = {
  usuario: string | null;
  rol: UserRole | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (usuario: string, clave: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredSession(): Session | null {
  return getSession();
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [usuario, setUsuario] = useState<string | null>(() => readStoredSession()?.usuario ?? null);
  const [rol, setRol] = useState<UserRole | null>(() => readStoredSession()?.rol ?? null);
  const [loading, setLoading] = useState<boolean>(() => Boolean(readStoredSession()?.token));

  const applySession = useCallback((session: Session | null) => {
    if (session) {
      setSession(session);
      setUsuario(session.usuario);
      setRol(session.rol);
    } else {
      clearSession();
      setUsuario(null);
      setRol(null);
    }
  }, []);

  const logout = useCallback(() => {
    applySession(null);
    router.replace("/login");
  }, [applySession, router]);

  useEffect(() => {
    const current = readStoredSession();
    if (!current?.token) {
      return;
    }

    let active = true;
    void (async () => {
      try {
        const me = await apiFetch<MeResponse>("/api/auth/me", { method: "GET", auth: true });
        if (!active) return;
        applySession({ token: current.token, usuario: me.usuario, rol: me.rol });
      } catch {
        if (!active) return;
        // On 401 apiFetch already cleared storage and redirected to /login.
        // On transient errors (e.g. network), keep the stored session so the
        // user is not logged out by a temporary connectivity issue.
        const stillHasSession = getSession();
        if (!stillHasSession) {
          setUsuario(null);
          setRol(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [applySession]);

  const login = useCallback(
    async (nombreUsuario: string, clave: string): Promise<void> => {
      const data = await apiFetch<LoginResponse>("/api/auth/login", {
        method: "POST",
        auth: false,
        body: JSON.stringify({ usuario: nombreUsuario, clave }),
      });

      const session: Session = {
        token: data.accessToken,
        usuario: data.usuario.usuario,
        rol: data.usuario.rol,
      };
      applySession(session);
    },
    [applySession],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      usuario,
      rol,
      loading,
      isAuthenticated: Boolean(usuario && rol),
      login,
      logout,
    }),
    [usuario, rol, loading, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
