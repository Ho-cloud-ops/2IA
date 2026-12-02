"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useApp } from "@/components/app-provider";
import {
  IconBook,
  IconChart,
  IconChat,
  IconCompare,
  IconCube,
  IconKey,
  IconPlus,
  IconTrash,
  IconX,
} from "@/components/ui/icons";
import { Toasts } from "@/components/ui/primitives";

const NAV = [
  { href: "/", label: "Chat IA", icon: IconChat, hint: "Conversation avec un modèle" },
  { href: "/comparateur", label: "Comparateur", icon: IconCompare, hint: "Un prompt, N modèles" },
  { href: "/modeles", label: "Modèles", icon: IconCube, hint: "Catalogue & tarifs" },
  { href: "/metriques", label: "Métriques", icon: IconChart, hint: "Latence, tokens, coûts" },
  { href: "/bibliotheque", label: "Bibliothèque", icon: IconBook, hint: "Prompts réutilisables" },
  { href: "/reglages", label: "Clés & réglages", icon: IconKey, hint: "BYOK, paramètres" },
];

function Wordmark() {
  return (
    <Link href="/" className="group flex items-center gap-2.5">
      <span className="relative grid h-9 w-9 place-items-center">
        <svg viewBox="0 0 40 40" className="h-9 w-9">
          <defs>
            <linearGradient id="mark" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e8a33d" />
              <stop offset="100%" stopColor="#6fe3b1" />
            </linearGradient>
          </defs>
          <rect x="1.5" y="1.5" width="37" height="37" rx="11" fill="#0e1211" stroke="url(#mark)" strokeWidth="1.4" />
          <path
            d="M11 27 L20 12 L29 27"
            fill="none"
            stroke="url(#mark)"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M15.4 22.4 H24.6" stroke="#e8a33d" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </span>
      <span className="leading-none">
        <span className="block font-display text-[19px] font-extrabold tracking-[-0.03em] text-white">
          2<span className="text-amber-brand">AI</span>
        </span>
        <span className="mt-0.5 block font-mono text-[9.5px] uppercase tracking-[0.2em] text-mist-500">
          model arena
        </span>
      </span>
    </Link>
  );
}

function QuotaStrip() {
  const { limits, config, channels } = useApp();
  const anyKey = Object.values(channels).some(Boolean);
  const free = limits?.globalFree ?? { used: 0, limit: config.globalFreeDay };
  const minute = limits?.minute ?? { used: 0, limit: config.perIpMinute };
  const freePct = Math.min(100, (free.used / Math.max(1, free.limit)) * 100);
  const minPct = Math.min(100, (minute.used / Math.max(1, minute.limit)) * 100);

  return (
    <div className="flex items-center gap-4">
      {!anyKey ? (
        <Link
          href="/reglages"
          className="group hidden items-center gap-2 rounded-full border border-amber-brand/35 bg-amber-brand/10 px-3 py-1.5 transition hover:bg-amber-brand/18 lg:inline-flex"
        >
          <span className="pulse-ring h-1.5 w-1.5 rounded-full bg-amber-brand" />
          <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-amber-soft">
            Mode simulation
          </span>
          <span className="text-[11px] text-amber-brand/80 transition group-hover:text-amber-soft">
            → clé BYOK
          </span>
        </Link>
      ) : (
        <span className="hidden items-center gap-2 rounded-full border border-mint/30 bg-mint/8 px-3 py-1.5 lg:inline-flex">
          <span className="h-1.5 w-1.5 rounded-full bg-mint" />
          <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-mint">
            API actives
          </span>
        </span>
      )}

      <div className="hidden min-w-[132px] sm:block">
        <div className="mb-1 flex items-baseline justify-between gap-2">
          <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-mist-500">
            Quota gratuit
          </span>
          <span className="font-mono text-[10.5px] text-mist-300">
            {free.used}/{free.limit}
          </span>
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-white/8">
          <div
            className={`h-full rounded-full transition-[width] duration-700 ${
              freePct > 85 ? "bg-rose-brand" : freePct > 60 ? "bg-amber-brand" : "bg-mint"
            }`}
            style={{ width: `${Math.max(freePct, free.used ? 3 : 0)}%` }}
          />
        </div>
        <div className="mt-1 flex items-baseline justify-between gap-2">
          <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-mist-500">
            /min IP
          </span>
          <span className="font-mono text-[10.5px] text-mist-400">
            {minute.used}/{minute.limit}
          </span>
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-white/8">
          <div
            className="h-full rounded-full bg-sky-brand transition-[width] duration-500"
            style={{ width: `${Math.max(minPct, minute.used ? 4 : 0)}%` }}
          />
        </div>
      </div>
    </div>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { threads, activeThreadId, selectThread, newThread, deleteThread } = useApp();

  return (
    <div className="flex h-full flex-col gap-6 overflow-y-auto px-4 py-5">
      <Wordmark />

      <nav className="flex flex-col gap-1">
        {NAV.map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 transition-all duration-200 ${
                active
                  ? "bg-white/7 text-white"
                  : "text-mist-400 hover:bg-white/4 hover:text-mist-100"
              }`}
            >
              <span
                className={`absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-amber-brand transition-all duration-300 ${
                  active ? "opacity-100" : "opacity-0 group-hover:opacity-40"
                }`}
              />
              <Icon
                className={`h-[18px] w-[18px] transition-colors ${
                  active ? "text-amber-brand" : "text-mist-500 group-hover:text-mist-200"
                }`}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-medium leading-tight">{item.label}</span>
                <span className="block truncate text-[10.5px] leading-tight text-mist-500">
                  {item.hint}
                </span>
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="min-h-0 flex-1">
        <div className="mb-2 flex items-center justify-between px-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-mist-500">
            Conversations
          </p>
          <button
            type="button"
            onClick={() => {
              newThread();
              onNavigate?.();
            }}
            className="rounded-md p-1 text-mist-500 transition hover:bg-white/8 hover:text-amber-brand"
            aria-label="Nouvelle conversation"
          >
            <IconPlus className="h-3.5 w-3.5" />
          </button>
        </div>
        <ul className="flex flex-col gap-0.5">
          {threads.slice(0, 8).map((t) => {
            const active = t.id === activeThreadId;
            return (
              <li key={t.id} className="group flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    selectThread(t.id);
                    onNavigate?.();
                  }}
                  className={`min-w-0 flex-1 truncate rounded-lg px-2.5 py-2 text-left text-[12.5px] transition ${
                    active
                      ? "bg-white/6 text-mist-100"
                      : "text-mist-400 hover:bg-white/4 hover:text-mist-200"
                  }`}
                >
                  <span className="block truncate">{t.title || "Sans titre"}</span>
                  <span className="font-mono text-[9.5px] text-mist-500">
                    {t.messages.length} msg
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteThread(t.id)}
                  className="rounded-md p-1.5 text-mist-600 opacity-0 transition group-hover:opacity-100 hover:bg-rose-brand/12 hover:text-rose-brand"
                  aria-label="Supprimer la conversation"
                >
                  <IconTrash className="h-3.5 w-3.5" />
                </button>
              </li>
            );
          })}
          {!threads.length ? (
            <li className="px-2.5 py-2 text-[12px] text-mist-500">Aucune conversation.</li>
          ) : null}
        </ul>
      </div>

      <div className="rounded-xl border border-white/8 bg-ink-850/60 p-3">
        <p className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-mist-500">
          Phase 1 — local
        </p>
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-mist-400">
          Budget 0 €, aucun compte, aucune clé conservée côté serveur. Les métriques sont
          journalisées en PostgreSQL.
        </p>
        <p className="mt-2 font-mono text-[10px] text-mist-600">v1.0 — sept. 2026</p>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [drawer, setDrawer] = useState(false);
  const pathname = usePathname();

  return (
    <div className="relative min-h-screen">
      <div className="app-backdrop">
        <div className="app-grid" />
        <div className="app-noise" />
      </div>

      <div className="relative z-10 flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-[268px] shrink-0 border-r border-white/7 bg-ink-900/70 backdrop-blur-xl lg:block">
          <SidebarContent />
        </aside>

        {drawer ? (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div
              className="absolute inset-0 bg-ink-950/80 backdrop-blur-sm"
              onClick={() => setDrawer(false)}
            />
            <aside className="anim-fade-slide absolute left-0 top-0 h-full w-[280px] border-r border-white/10 bg-ink-900">
              <button
                type="button"
                onClick={() => setDrawer(false)}
                className="absolute right-3 top-4 rounded-lg p-1.5 text-mist-400 hover:bg-white/8"
                aria-label="Fermer le menu"
              >
                <IconX className="h-4 w-4" />
              </button>
              <SidebarContent onNavigate={() => setDrawer(false)} />
            </aside>
          </div>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-white/7 bg-ink-950/72 px-4 py-3 backdrop-blur-xl sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setDrawer(true)}
                className="btn-ghost rounded-lg p-2 text-mist-300 lg:hidden"
                aria-label="Ouvrir le menu"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <path d="M4 7h16M4 12h16M4 17h10" />
                </svg>
              </button>
              <div className="hidden min-w-0 sm:block">
                <p className="truncate font-display text-[15px] font-semibold tracking-[-0.01em] text-white">
                  {NAV.find((n) => n.href === pathname)?.label ?? "2AI"}
                </p>
                <p className="truncate font-mono text-[10px] uppercase tracking-[0.16em] text-mist-500">
                  {NAV.find((n) => n.href === pathname)?.hint ?? "plateforme de test"}
                </p>
              </div>
            </div>
            <QuotaStrip />
          </header>

          <main className="min-w-0 flex-1 px-4 pb-16 pt-6 sm:px-6 lg:px-8">{children}</main>

          <footer className="border-t border-white/7 px-4 py-5 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-[10.5px] uppercase tracking-[0.14em] text-mist-600">
              <span>2AI · test & comparaison de modèles · MVP v1</span>
              <span className="flex flex-wrap items-center gap-4">
                <span>FastAPI-equivalent : Next.js API routes</span>
                <span>PostgreSQL · Drizzle</span>
                <span className="text-mist-500">BYOK · zéro stockage de clé</span>
              </span>
            </div>
          </footer>
        </div>
      </div>

      <Toasts />
    </div>
  );
}
