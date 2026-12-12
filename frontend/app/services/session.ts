export type UserRole = "ADMIN" | "CONSULTA";

export type Session = {
  token: string;
  usuario: string;
  rol: UserRole;
};

const STORAGE_KEY = "sc.session";
const EXPIRED_MESSAGE = "Tu sesión venció";

function isRole(value: unknown): value is UserRole {
  return value === "ADMIN" || value === "CONSULTA";
}

export function getSession(): Session | null {
  if (typeof window === "undefined") return null;
  const raw = window.sessionStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<Session>;
    if (
      typeof parsed.token === "string" &&
      parsed.token.length > 0 &&
      typeof parsed.usuario === "string" &&
      isRole(parsed.rol)
    ) {
      return { token: parsed.token, usuario: parsed.usuario, rol: parsed.rol };
    }
    return null;
  } catch {
    return null;
  }
}

export function setSession(session: Session): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(STORAGE_KEY);
}

export function getExpiredSessionMessage(): string {
  return EXPIRED_MESSAGE;
}
