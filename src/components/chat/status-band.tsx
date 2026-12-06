"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/app-provider";
import { apiGet } from "@/lib/client";
import { formatMs, formatUsd } from "@/lib/metrics";
import { IconBolt, IconClock, IconCoins, IconLayers } from "@/components/ui/icons";

type Mini = {
  totals: { requests: number; avgLatencyMs: number; costMicros: number; totalTokens: number };
};

/** Bandeau console : relie immédiatement l'interface aux données persistées. */
export function StatusBand() {
  const { models, limits, config, channels } = useApp();
  const [stats, setStats] = useState<Mini | null>(null);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const data = await apiGet<Mini>("/api/stats?range=24h");
        if (alive) setStats(data);
      } catch {
        /* silencieux */
      }
    };
    void tick();
    const timer = window.setInterval(tick, 30_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  const freeCount = models.filter((m) => m.free).length;
  const premiumCount = models.filter((m) => !m.free).length;
  const freeLeft = Math.max(0, (limits?.globalFree.limit ?? config.globalFreeDay) - (limits?.globalFree.used ?? 0));

  const items = [
    {
      icon: <IconLayers className="h-3.5 w-3.5" />,
      label: "catalogue",
      value: `${models.length || "—"} modèles`,
      hint: `${freeCount} gratuits · ${premiumCount} BYOK`,
      tone: "text-amber-brand",
    },
    {
      icon: <IconClock className="h-3.5 w-3.5" />,
      label: "latence moy. 24 h",
      value: stats ? formatMs(stats.totals.avgLatencyMs) : "—",
      hint: `${stats?.totals.requests ?? 0} requêtes journalisées`,
      tone: "text-sky-brand",
    },
    {
      icon: <IconCoins className="h-3.5 w-3.5" />,
      label: "coût 24 h",
      value: stats ? formatUsd(stats.totals.costMicros) : "—",
      hint: stats && stats.totals.costMicros === 0 ? "100 % quota gratuit" : "modèles premium",
      tone: "text-clay",
    },
    {
      icon: <IconBolt className="h-3.5 w-3.5" />,
      label: "quota restant",
      value: `${freeLeft}`,
      hint: `appels gratuits aujourd'hui · ${
        channels.freellmapi
          ? "FreeLLMAPI actif"
          : channels.openrouter
            ? "OpenRouter actif"
            : "clé requise"
      }`,
      tone: "text-mint",
    },
  ];

  return (
    <div className="mb-5 grid gap-px overflow-hidden rounded-2xl border border-white/8 bg-white/5 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((it, i) => (
        <div
          key={it.label}
          className="anim-rise flex items-center gap-3 bg-ink-900/80 px-4 py-3"
          style={{ animationDelay: `${i * 70}ms` }}
        >
          <span className={`${it.tone}`}>{it.icon}</span>
          <span className="min-w-0">
            <span className="block font-mono text-[9.5px] uppercase tracking-[0.16em] text-mist-500">
              {it.label}
            </span>
            <span className={`block font-display text-[17px] font-bold leading-tight ${it.tone}`}>
              {it.value}
            </span>
            <span className="block truncate text-[10.5px] text-mist-500">{it.hint}</span>
          </span>
        </div>
      ))}
    </div>
  );
}
