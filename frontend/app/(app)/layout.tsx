"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import {
  CircleHelp,
  ClipboardList,
  FileSpreadsheet,
  LogOut,
  Menu,
  Package,
  ReceiptText,
  ShoppingCart,
  Users,
  X,
} from "lucide-react";
import AppearanceDropdown from "../components/appearance-dropdown";
import { RequireAuth } from "../components/require-auth";
import { useAuth } from "../providers/auth-provider";

type MenuItem = {
  href: string;
  label: string;
  icon: typeof Users;
};

const MENU_ITEMS: MenuItem[] = [
  { href: "/clientas", label: "Clientas", icon: Users },
  { href: "/stock", label: "Stock", icon: Package },
  { href: "/reposicion", label: "Reposición", icon: ShoppingCart },
  { href: "/comprobantes", label: "Comprobantes", icon: ReceiptText },
  { href: "/importar", label: "Importar", icon: FileSpreadsheet },
  { href: "/admin/auditoria", label: "Auditoría", icon: ClipboardList },
  { href: "/ayuda", label: "Ayuda", icon: CircleHelp },
];

function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { usuario, rol, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Mantiene vivo Render mientras haya una sesión abierta en el navegador.
  useEffect(() => {
    const ping = () => {
      void fetch("/api/health", { method: "GET", cache: "no-store" }).catch(() => undefined);
    };
    ping();
    const id = window.setInterval(ping, 10 * 60 * 1000);
    return () => window.clearInterval(id);
  }, []);

  const navContent = (
    <>
      <div className="border-b border-slate-200 px-4 py-4">
        <p className="text-sm font-semibold text-slate-900">StockColor</p>
        {usuario ? (
          <p className="mt-1 text-xs text-slate-600">
            {usuario}
            {rol ? ` (${rol.toLowerCase()})` : ""}
          </p>
        ) : null}
      </div>

      <nav aria-label="Menú principal" className="flex-1 p-2">
        <ul className="space-y-1">
          {MENU_ITEMS.map((item) => {
            const active = isActivePath(pathname, item.href);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={[
                    "flex items-center gap-3 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400",
                    active
                      ? "bg-slate-900 text-white"
                      : "text-slate-700 hover:bg-slate-100 hover:text-slate-900",
                  ].join(" ")}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-slate-200 p-4">
        <AppearanceDropdown />
        <button
          type="button"
          onClick={logout}
          className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Cerrar sesión
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 md:flex">
      {/* Mobile top bar */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="inline-flex items-center justify-center rounded-md border border-slate-300 p-2 text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400"
          aria-label="Abrir menú"
          aria-expanded={mobileOpen}
          aria-controls="mobile-sidebar"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <p className="text-sm font-semibold text-slate-900">StockColor</p>
        <div className="w-9" aria-hidden="true" />
      </div>

      {/* Mobile overlay */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true">
          <button
            type="button"
            className="absolute inset-0 bg-slate-900/40 dark:bg-black/60"
            aria-label="Cerrar menú"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            id="mobile-sidebar"
            className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-white"
          >
            <div className="flex items-center justify-end border-b border-slate-200 px-3 py-2">
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center justify-center rounded-md p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-400"
                aria-label="Cerrar menú"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            {navContent}
          </aside>
        </div>
      ) : null}

      {/* Desktop sidebar */}
      <aside className="hidden border-r border-slate-200 bg-white md:flex md:min-h-screen md:w-64 md:flex-col">
        {navContent}
      </aside>

      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export default function AuthenticatedLayout({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <AppShell>{children}</AppShell>
    </RequireAuth>
  );
}
