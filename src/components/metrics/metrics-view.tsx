"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiGet } from "@/lib/client";
import { useApp } from "@/components/app-provider";
import {
  AreaChart,
  BarRow,
  CountUp,
  Gauge,
  Reveal,
  SectionHeading,
  Skeleton,
} from "@/components/ui/primitives";
import {
  IconAlert,
  IconBolt,
  IconChart,
  IconClock,
  IconCoins,
  IconDatabase,
  IconDownload,
  IconLayers,
  IconRefresh,
  IconShield,
  IconSpark,
} from "@/components/ui/icons";
import { formatMs, formatTokens, formatUsd, microsToUsd, relativeTime } from "@/lib/metrics";

type Stats = {
  range: string;
  generatedAt: string;
  totals: {
    requests: number;
    succeeded: number;
    failed: number;
    rejected: number;
    simulated: number;
    byok: number;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    costMicros: number;
    avgLatencyMs: number;
    p50LatencyMs: number;
    p95LatencyMs: number;
    compareRuns: number;
  };
  models: {
    modelId: string;
    provider: string;
    requests: number;
    errors: number;
    simulated: number;
    tokens: number;
    costMicros: number;
    avgLatencyMs: number;
    p95LatencyMs: number;
    tokensPerSecond: number;
  }[];
  series: { label: string; requests: number; tokens: number; costMicros: number; avgLatencyMs: number }[];
  byProvider: { provider: string; count: number }[];
  byStatus: { ok: number; error: number; rate_limited: number };
};

type LogRow = {
  id: number;
  createdAt: string;
  mode: string;
  modelId: string;
  modelName: string;
  vendor: string;
  channel: string;
  status: string;
  simulated: boolean;
  byok: boolean;
  latencyMs: number;
  ttftMs: number | null;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costMicros: number;
  temperature: number | null;
  maxTokens: number | null;
  error: string | null;
};

const RANGES = [
  { id: "24h", label: "24 h" },
  { id: "7d", label: "7 jours" },
  { id: "30d", label: "30 jours" },
] as const;

function bucketLabel(iso: string, hourly: boolean): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return hourly
    ? `${String(d.getHours()).padStart(2, "0")}h`
    : `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function MetricsView() {
  const { limits, config, modelsById, pushToast } = useApp();
  const [range, setRange] = useState<string>("24h");
  const [stats, setStats] = useState<Stats | null>(null);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, l] = await Promise.all([
        apiGet<Stats>(`/api/stats?range=${range}`),
        apiGet<{ logs: LogRow[] }>(`/api/logs?range=${range}&limit=50`),
      ]);
      setStats(s);
      setLogs(l.logs);
    } catch (err) {
      pushToast({
        kind: "error",
        title: "Métriques indisponibles",
        detail: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast, range]);

  useEffect(() => {
    void load();
  }, [load]);

  const hourly = range === "24h";
  const series = useMemo(
    () =>
      (stats?.series ?? []).map((p) => ({
        label: bucketLabel(p.label, hourly),
        value: p.requests,
      })),
    [stats, hourly],
  );
  const latencySeries = useMemo(
    () =>
      (stats?.series ?? []).map((p) => ({
        label: bucketLabel(p.label, hourly),
        value: p.avgLatencyMs,
      })),
    [stats, hourly],
  );

  const maxModelLatency = Math.max(1, ...(stats?.models ?? []).map((m) => m.avgLatencyMs));
  const maxModelTokens = Math.max(1, ...(stats?.models ?? []).map((m) => m.tokens));
  const maxProvider = Math.max(1, ...(stats?.byProvider ?? []).map((p) => p.count));

  const successRate = stats?.totals.requests
    ? Math.round((stats.totals.succeeded / stats.totals.requests) * 100)
    : 0;

  return (
    <div className="mx-auto max-w-[1400px]">
      <SectionHeading
        eyebrow="Observabilité"
        title="Métriques d'usage et de performance"
        description="Chaque appel est journalisé en PostgreSQL : latence, temps avant premier token, tokens consommés, coût estimé et statut. Le contenu des prompts n'est jamais conservé."
        actions={
          <>
            <div className="flex items-center gap-1 rounded-xl border border-white/10 p-1">
              {RANGES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRange(r.id)}
                  className={`rounded-lg px-3 py-1.5 text-[12px] font-medium transition ${
                    range === r.id ? "bg-amber-brand/15 text-amber-soft" : "text-mist-400 hover:bg-white/5"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void load()}
              className="btn-ghost rounded-xl p-2.5 text-mist-300"
              title="Actualiser"
            >
              <IconRefresh className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={() => window.open(`/api/export?format=csv&range=${range}`, "_blank")}
              className="btn-ghost inline-flex items-center gap-2 rounded-xl px-3 py-2.5 text-[12.5px] text-mist-300"
            >
              <IconDownload className="h-4 w-4" /> CSV
            </button>
            <button
              type="button"
              onClick={() => window.open(`/api/export?format=json-download&range=${range}`, "_blank")}
              className="btn-ghost inline-flex items-center gap-2 rounded-xl px-3 py-2.5 text-[12.5px] text-mist-300"
            >
              <IconDownload className="h-4 w-4" /> JSON
            </button>
          </>
        }
      />

      {/* KPI */}
      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={<IconLayers className="h-4 w-4" />}
          label="Requêtes journalisées"
          tone="#e8a33d"
          value={<CountUp value={stats?.totals.requests ?? 0} />}
          footer={`${stats?.totals.compareRuns ?? 0} appels comparateur · ${successRate}% de succès`}
          loading={loading}
        />
        <Kpi
          icon={<IconClock className="h-4 w-4" />}
          label="Latence moyenne"
          tone="#7fb2ff"
          value={<CountUp value={stats?.totals.avgLatencyMs ?? 0} suffix=" ms" />}
          footer={`p50 ${formatMs(stats?.totals.p50LatencyMs ?? 0)} · p95 ${formatMs(stats?.totals.p95LatencyMs ?? 0)}`}
          loading={loading}
        />
        <Kpi
          icon={<IconSpark className="h-4 w-4" />}
          label="Tokens consommés"
          tone="#6fe3b1"
          value={<CountUp value={stats?.totals.totalTokens ?? 0} />}
          footer={`${formatTokens(stats?.totals.promptTokens ?? 0)} entrée · ${formatTokens(stats?.totals.completionTokens ?? 0)} sortie`}
          loading={loading}
        />
        <Kpi
          icon={<IconCoins className="h-4 w-4" />}
          label="Coût estimé"
          tone="#ff9f6b"
          value={formatUsd(stats?.totals.costMicros ?? 0)}
          footer={`${stats?.totals.simulated ?? 0} réponses simulées · ${stats?.totals.byok ?? 0} en BYOK`}
          loading={loading}
        />
      </div>

      <div className="mb-5 grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <Reveal className="panel rounded-2xl p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-[15.5px] font-semibold text-white">
              Volume de requêtes
            </h2>
            <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-mist-500">
              pas {hourly ? "horaire" : "journalier"}
            </span>
          </div>
          {loading && !stats ? (
            <Skeleton className="h-[132px] w-full rounded-xl" />
          ) : (
            <AreaChart data={series} color="#6fe3b1" valueFormat={(n) => `${n} req.`} />
          )}
          <div className="mt-5 border-t border-white/7 pt-4">
            <h3 className="mb-3 font-mono text-[10.5px] uppercase tracking-[0.14em] text-mist-500">
              Latence moyenne par période
            </h3>
            {loading && !stats ? (
              <Skeleton className="h-[110px] w-full rounded-xl" />
            ) : (
              <AreaChart
                data={latencySeries}
                height={110}
                color="#7fb2ff"
                valueFormat={(n) => formatMs(n)}
              />
            )}
          </div>
        </Reveal>

        <Reveal delay={80} className="panel flex flex-col gap-5 rounded-2xl p-5">
          <div>
            <h2 className="mb-3 font-display text-[15.5px] font-semibold text-white">
              Protection du quota gratuit
            </h2>
            <div className="flex flex-col gap-4">
              <Gauge
                value={limits?.globalFree.used ?? 0}
                max={limits?.globalFree.limit ?? config.globalFreeDay}
                label="Quota global journalier"
                tone="#6fe3b1"
                caption="Coupure automatique à l'approche de la limite"
              />
              <Gauge
                value={limits?.day.used ?? 0}
                max={limits?.day.limit ?? config.perIpDay}
                label="Votre IP — journée"
                tone="#7fb2ff"
              />
              <Gauge
                value={limits?.minute.used ?? 0}
                max={limits?.minute.limit ?? config.perIpMinute}
                label="Votre IP — minute"
                tone="#e8a33d"
                size={64}
              />
            </div>
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-white/8 bg-white/3 p-3">
              <IconShield className="mt-0.5 h-4 w-4 shrink-0 text-mint" />
              <p className="text-[11.5px] leading-relaxed text-mist-400">
                Compteurs fenêtrés persistés en PostgreSQL (sémantique Redis : incrément atomique
                <span className="font-mono"> ON CONFLICT DO UPDATE</span>). Aucun contenu de prompt,
                aucune clé API.
              </p>
            </div>
          </div>

          <div className="border-t border-white/7 pt-4">
            <h3 className="mb-3 font-display text-[14px] font-semibold text-white">
              Répartition par fournisseur
            </h3>
            {stats?.byProvider.length ? (
              <div className="flex flex-col gap-2.5">
                {stats.byProvider.map((p) => (
                  <div key={p.provider} className="flex items-center gap-3">
                    <span className="w-24 shrink-0 truncate text-[12px] text-mist-300">{p.provider}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/6">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-brand/50 to-amber-brand transition-[width] duration-1000"
                        style={{ width: `${(p.count / maxProvider) * 100}%` }}
                      />
                    </div>
                    <span className="w-8 shrink-0 text-right font-mono text-[11.5px] text-mist-400">
                      {p.count}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-mist-500">Aucun appel sur la période.</p>
            )}
          </div>
        </Reveal>
      </div>

      <div className="mb-5 grid gap-4 lg:grid-cols-2">
        <Reveal className="panel rounded-2xl p-5">
          <h2 className="mb-4 flex items-center gap-2 font-display text-[15.5px] font-semibold text-white">
            <IconBolt className="h-4 w-4 text-sky-brand" /> Latence moyenne par modèle
          </h2>
          {stats?.models.length ? (
            <div className="flex flex-col gap-3.5">
              {stats.models.slice(0, 8).map((m) => (
                <BarRow
                  key={m.modelId}
                  label={modelsById[m.modelId]?.name ?? m.modelId}
                  sublabel={`${m.requests} req · p95 ${formatMs(m.p95LatencyMs)} · ${m.tokensPerSecond.toFixed(1).replace(".", ",")} tok/s`}
                  value={m.avgLatencyMs}
                  max={maxModelLatency}
                  color={modelsById[m.modelId]?.color ?? "#7fb2ff"}
                  display={formatMs(m.avgLatencyMs)}
                />
              ))}
            </div>
          ) : (
            <EmptyHint />
          )}
        </Reveal>

        <Reveal delay={80} className="panel rounded-2xl p-5">
          <h2 className="mb-4 flex items-center gap-2 font-display text-[15.5px] font-semibold text-white">
            <IconDatabase className="h-4 w-4 text-mint" /> Tokens consommés par modèle
          </h2>
          {stats?.models.length ? (
            <div className="flex flex-col gap-3.5">
              {stats.models.slice(0, 8).map((m) => (
                <BarRow
                  key={m.modelId}
                  label={modelsById[m.modelId]?.name ?? m.modelId}
                  sublabel={`coût ${formatUsd(m.costMicros)} · ${m.errors} erreur(s) · ${m.simulated} simulée(s)`}
                  value={m.tokens}
                  max={maxModelTokens}
                  color={modelsById[m.modelId]?.color ?? "#6fe3b1"}
                  display={formatTokens(m.tokens)}
                />
              ))}
            </div>
          ) : (
            <EmptyHint />
          )}
        </Reveal>
      </div>

      <Reveal className="panel overflow-hidden rounded-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 px-5 py-4">
          <h2 className="flex items-center gap-2 font-display text-[15.5px] font-semibold text-white">
            <IconChart className="h-4 w-4 text-amber-brand" /> Journal des requêtes
          </h2>
          <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-mist-500">
            {logs.length} dernières entrées · {stats ? microsToUsd(stats.totals.costMicros).toFixed(4).replace(".", ",") : "0"} $ cumulés
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-left">
            <thead>
              <tr className="border-b border-white/8 font-mono text-[9.5px] uppercase tracking-[0.14em] text-mist-500">
                <th className="px-5 py-2.5 font-medium">Horodatage</th>
                <th className="px-3 py-2.5 font-medium">Modèle</th>
                <th className="px-3 py-2.5 font-medium">Mode</th>
                <th className="px-3 py-2.5 font-medium">Statut</th>
                <th className="px-3 py-2.5 text-right font-medium">Latence</th>
                <th className="px-3 py-2.5 text-right font-medium">TTFT</th>
                <th className="px-3 py-2.5 text-right font-medium">Tokens</th>
                <th className="px-3 py-2.5 text-right font-medium">Coût</th>
                <th className="px-5 py-2.5 text-right font-medium">t°</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id} className="border-b border-white/5 text-[12.5px] transition hover:bg-white/3">
                  <td className="px-5 py-2.5 font-mono text-[11.5px] text-mist-500">
                    {relativeTime(l.createdAt)}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ background: modelsById[l.modelId]?.color ?? "#5c6d67" }}
                      />
                      <span className="text-mist-100">{l.modelName}</span>
                      {l.simulated ? (
                        <span className="chip border-amber-brand/35 text-amber-soft">sim</span>
                      ) : null}
                      {l.byok ? <span className="chip border-sky-brand/35 text-sky-brand">byok</span> : null}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-mist-500">{l.mode}</td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`chip ${
                        l.status === "ok"
                          ? "border-mint/30 text-mint"
                          : l.status === "rate_limited"
                            ? "border-amber-brand/35 text-amber-soft"
                            : "border-rose-brand/35 text-rose-brand"
                      }`}
                    >
                      {l.status}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-[11.5px] text-sky-brand">
                    {l.status === "ok" ? formatMs(l.latencyMs) : "—"}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-[11.5px] text-mist-400">
                    {l.ttftMs ? formatMs(l.ttftMs) : "—"}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-[11.5px] text-mist-300">
                    {l.totalTokens ? formatTokens(l.totalTokens) : "—"}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-[11.5px] text-clay">
                    {l.costMicros ? formatUsd(l.costMicros) : "—"}
                  </td>
                  <td className="px-5 py-2.5 text-right font-mono text-[11.5px] text-mist-500">
                    {l.temperature !== null ? l.temperature.toFixed(2).replace(".", ",") : "—"}
                  </td>
                </tr>
              ))}
              {!logs.length && !loading ? (
                <tr>
                  <td colSpan={9} className="px-5 py-12 text-center">
                    <p className="flex items-center justify-center gap-2 text-[13px] text-mist-400">
                      <IconAlert className="h-4 w-4 text-amber-brand" />
                      Aucune requête journalisée sur cette période.
                    </p>
                    <p className="mt-1.5 text-[12px] text-mist-500">
                      Envoyez un message dans le chat ou lancez une comparaison pour alimenter le
                      tableau de bord.
                    </p>
                  </td>
                </tr>
              ) : null}
              {loading && !logs.length
                ? Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="border-b border-white/5">
                      <td colSpan={9} className="px-5 py-3">
                        <Skeleton className="h-4 w-full" />
                      </td>
                    </tr>
                  ))
                : null}
            </tbody>
          </table>
        </div>
      </Reveal>
    </div>
  );
}

function Kpi({
  icon,
  label,
  value,
  footer,
  tone,
  loading,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  footer: string;
  tone: string;
  loading?: boolean;
}) {
  return (
    <Reveal className="panel panel-hover relative overflow-hidden rounded-2xl p-4">
      <span
        className="absolute inset-x-0 top-0 h-[2px] opacity-70"
        style={{ background: `linear-gradient(90deg, transparent, ${tone}, transparent)` }}
      />
      <div className="mb-3 flex items-center gap-2" style={{ color: tone }}>
        {icon}
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-mist-500">{label}</p>
      </div>
      {loading ? (
        <Skeleton className="h-8 w-28 rounded-lg" />
      ) : (
        <p className="font-display text-[27px] font-bold leading-none tracking-[-0.02em] text-white">
          {value}
        </p>
      )}
      <p className="mt-2 text-[11.5px] leading-snug text-mist-500">{footer}</p>
    </Reveal>
  );
}

function EmptyHint() {
  return (
    <p className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center text-[12.5px] text-mist-500">
      Pas encore de données — les métriques apparaissent dès le premier appel de modèle.
    </p>
  );
}
