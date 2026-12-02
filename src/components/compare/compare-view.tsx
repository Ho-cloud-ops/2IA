"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useApp, type ModelInfo } from "@/components/app-provider";
import { apiPost } from "@/lib/client";
import { formatMs, formatTokens, formatUsd, microsToUsd } from "@/lib/metrics";
import { CopyButton, Markdown, Reveal, SectionHeading } from "@/components/ui/primitives";
import {
  IconAlert,
  IconBolt,
  IconClock,
  IconCoins,
  IconCompare,
  IconDownload,
  IconPlus,
  IconRefresh,
  IconSpark,
  IconTrophy,
  IconX,
} from "@/components/ui/icons";

type CompareResult = {
  modelId: string;
  modelName: string;
  vendor: string;
  ok: boolean;
  text?: string;
  error?: string;
  metrics?: {
    latencyMs: number;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    costMicros: number;
    simulated: boolean;
    byok: boolean;
    charsPerSecond: number;
  };
};

const PRESETS = [
  {
    label: "Explication pédagogique",
    prompt:
      "Explique la différence entre fine-tuning et RAG pour adapter un LLM à un domaine métier. Structure en deux parties, avec un cas d'usage concret pour chacune.",
  },
  {
    label: "Génération de code",
    prompt:
      "Écris une fonction Python `parse_logs(ligne: str) -> dict` qui extrait horodatage, niveau et message d'une ligne de log nginx, avec gestion des lignes malformées et 3 tests pytest.",
  },
  {
    label: "Raisonnement chiffré",
    prompt:
      "Un service traite 1 200 requêtes/minute avec une latence moyenne de 180 ms et 4 workers. Estime le nombre de workers nécessaires pour absorber un pic de 5 000 requêtes/minute en gardant une latence sous 250 ms. Détaille le calcul.",
  },
  {
    label: "Rédaction FR",
    prompt:
      "Rédige un e-mail de 150 mots à un client pour annoncer un retard de livraison de 2 semaines, ton professionnel et empathique, sans jargon.",
  },
];

export function CompareView() {
  const { models, modelsById, settings, setSettings, apiKeys, clientId, pushToast, config, refreshCatalog } =
    useApp();

  const [selected, setSelected] = useState<string[]>([
    "meta-llama/llama-3.3-70b-instruct",
    "deepseek/deepseek-r1:free",
    "google/gemini-2.0-flash-exp:free",
  ]);
  const [prompt, setPrompt] = useState(PRESETS[0]!.prompt);
  const [results, setResults] = useState<CompareResult[] | null>(null);
  const [ranking, setRanking] = useState<Record<string, string | null>>({});
  const [elapsed, setElapsed] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    if (!models.length) return;
    setSelected((prev) => {
      const valid = prev.filter((id) => modelsById[id]);
      if (valid.length >= 2) return valid;
      return models
        .filter((m) => m.free)
        .slice(0, 3)
        .map((m) => m.id);
    });
  }, [models, modelsById]);

  useEffect(() => {
    if (!loading) return;
    const start = performance.now();
    const t = window.setInterval(() => setElapsed(performance.now() - start), 80);
    return () => window.clearInterval(t);
  }, [loading]);

  const toggle = useCallback(
    (id: string) => {
      setSelected((prev) => {
        if (prev.includes(id)) {
          if (prev.length <= 2) {
            pushToast({
              kind: "info",
              title: "Minimum 2 modèles",
              detail: "Le comparateur oppose au moins deux modèles.",
            });
            return prev;
          }
          return prev.filter((x) => x !== id);
        }
        if (prev.length >= config.maxParallelCompare) {
          pushToast({
            kind: "info",
            title: `${config.maxParallelCompare} modèles maximum`,
            detail: "Limite fixée pour préserver le quota gratuit partagé.",
          });
          return prev;
        }
        return [...prev, id];
      });
    },
    [config.maxParallelCompare, pushToast],
  );

  const run = useCallback(async () => {
    if (selected.length < 2) return;
    if (!prompt.trim()) {
      pushToast({ kind: "error", title: "Prompt vide" });
      return;
    }
    setLoading(true);
    setError(null);
    setResults(null);
    setElapsed(0);
    try {
      const data = await apiPost<{
        elapsedMs: number;
        results: CompareResult[];
        ranking: Record<string, string | null>;
      }>("/api/compare", {
        modelIds: selected,
        messages: [{ role: "user", content: prompt.trim() }],
        temperature: settings.temperature,
        maxTokens: settings.maxTokens,
        apiKeys,
        clientId,
      });
      setResults(data.results);
      setRanking(data.ranking);
      setElapsed(data.elapsedMs);
      void refreshCatalog();
      pushToast({
        kind: "success",
        title: `${data.results.filter((r) => r.ok).length} réponses reçues`,
        detail: `Fan-out parallèle terminé en ${formatMs(data.elapsedMs)}.`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message);
      pushToast({ kind: "error", title: "Comparaison échouée", detail: message });
    } finally {
      setLoading(false);
    }
  }, [apiKeys, clientId, prompt, pushToast, refreshCatalog, selected, settings]);

  const summary = useMemo(() => {
    const ok = (results ?? []).filter((r) => r.ok && r.metrics);
    const tokens = ok.reduce((s, r) => s + (r.metrics?.totalTokens ?? 0), 0);
    const cost = ok.reduce((s, r) => s + (r.metrics?.costMicros ?? 0), 0);
    const slowest = ok.reduce((s, r) => Math.max(s, r.metrics?.latencyMs ?? 0), 0);
    const fastest = ok.reduce(
      (s, r) => (s === 0 ? r.metrics?.latencyMs ?? 0 : Math.min(s, r.metrics?.latencyMs ?? 0)),
      0,
    );
    return { count: ok.length, tokens, cost, slowest, fastest };
  }, [results]);

  const exportCsv = useCallback(() => {
    if (!results) return;
    const header = [
      "modele",
      "fournisseur",
      "statut",
      "latence_ms",
      "tokens_entree",
      "tokens_sortie",
      "cout_usd",
      "simule",
      "reponse",
    ];
    const lines = results.map((r) =>
      [
        r.modelId,
        r.vendor,
        r.ok ? "ok" : "erreur",
        r.metrics?.latencyMs ?? "",
        r.metrics?.promptTokens ?? "",
        r.metrics?.completionTokens ?? "",
        microsToUsd(r.metrics?.costMicros ?? 0).toFixed(6),
        r.metrics?.simulated ? "oui" : "non",
        (r.ok ? r.text : r.error) ?? "",
      ]
        .map((c) => {
          const s = String(c);
          return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(";"),
    );
    const blob = new Blob([`\uFEFF${header.join(";")}\n${lines.join("\n")}`], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `2ai-comparaison-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ kind: "success", title: "Export CSV généré", detail: `${results.length} lignes.` });
  }, [results, pushToast]);

  const available = models.filter((m) => !selected.includes(m.id));

  return (
    <div className="mx-auto max-w-[1500px]">
      <SectionHeading
        eyebrow="Comparateur"
        title="Un prompt, plusieurs modèles, côte à côte"
        description="Le même prompt est envoyé en parallèle à 2 à 4 modèles. Latence, tokens et coût estimé sont relevés pour chaque réponse afin d'objectiver le choix."
        actions={
          <>
            {results ? (
              <button type="button" onClick={exportCsv} className="btn-ghost rounded-xl px-3 py-2 text-[12.5px] text-mist-300">
                <IconDownload className="h-4 w-4" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void run()}
              disabled={loading}
              className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-[13.5px] disabled:opacity-50"
            >
              {loading ? <IconRefresh className="h-4 w-4 animate-spin" /> : <IconCompare className="h-4 w-4" />}
              {loading ? `Comparaison… ${formatMs(elapsed)}` : "Lancer la comparaison"}
            </button>
          </>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        {/* Colonne de configuration */}
        <div className="flex flex-col gap-4">
          <Reveal className="panel rounded-2xl p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-[15px] font-semibold text-white">
                Modèles opposés
                <span className="ml-2 font-mono text-[11px] font-normal text-mist-500">
                  {selected.length}/{config.maxParallelCompare}
                </span>
              </h2>
              <button
                type="button"
                onClick={() => setPickerOpen((o) => !o)}
                className="btn-ghost rounded-lg px-2.5 py-1.5 text-[11.5px] text-mist-300"
              >
                <IconPlus className="h-3.5 w-3.5" /> Ajouter
              </button>
            </div>

            <ul className="flex flex-col gap-2">
              {selected.map((id) => {
                const m = modelsById[id];
                if (!m) return null;
                return (
                  <li
                    key={id}
                    className="group flex items-center gap-2.5 rounded-xl border border-white/8 bg-white/3 px-3 py-2.5 transition hover:border-white/16"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ background: m.color, boxShadow: `0 0 10px ${m.color}66` }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-mist-100">{m.name}</span>
                      <span className="block truncate font-mono text-[10px] text-mist-500">
                        {m.vendor} · {m.free ? "gratuit" : `${m.promptPrice}/${m.completionPrice} $·M`}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => toggle(id)}
                      className="rounded-md p-1 text-mist-600 opacity-0 transition group-hover:opacity-100 hover:bg-rose-brand/12 hover:text-rose-brand"
                      aria-label={`Retirer ${m.name}`}
                    >
                      <IconX className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>

            {pickerOpen ? (
              <div className="anim-pop mt-3 max-h-72 overflow-y-auto rounded-xl border border-white/10 bg-ink-850 p-2">
                {available.length ? (
                  available.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        toggle(m.id);
                        if (selected.length + 1 >= config.maxParallelCompare) setPickerOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition hover:bg-white/5"
                    >
                      <span className="h-2 w-2 rounded-full" style={{ background: m.color }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12.5px] text-mist-100">{m.name}</span>
                        <span className="block truncate font-mono text-[10px] text-mist-500">
                          {m.vendor} · {m.channelLabel}
                        </span>
                      </span>
                      <IconPlus className="h-3.5 w-3.5 text-mist-500" />
                    </button>
                  ))
                ) : (
                  <p className="px-2 py-4 text-center text-[12px] text-mist-500">
                    Tous les modèles du catalogue sont déjà sélectionnés.
                  </p>
                )}
              </div>
            ) : null}
          </Reveal>

          <Reveal delay={60} className="panel rounded-2xl p-4">
            <h2 className="mb-3 font-display text-[15px] font-semibold text-white">Prompt commun</h2>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={7}
              className="w-full resize-none rounded-xl border border-white/10 bg-ink-850 px-3 py-2.5 text-[13px] leading-relaxed text-mist-200 outline-none transition focus:border-amber-brand/45"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setPrompt(p.prompt)}
                  className="chip text-mist-400 transition hover:border-amber-brand/40 hover:text-amber-soft"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </Reveal>

          <Reveal delay={120} className="panel rounded-2xl p-4">
            <h2 className="mb-3 font-display text-[15px] font-semibold text-white">Réglages avancés</h2>
            <label className="mb-1.5 flex items-baseline justify-between font-mono text-[10.5px] uppercase tracking-[0.14em] text-mist-400">
              Température
              <span className="text-[13px] text-amber-brand">
                {settings.temperature.toFixed(2).replace(".", ",")}
              </span>
            </label>
            <input
              type="range"
              min={0}
              max={2}
              step={0.05}
              value={settings.temperature}
              onChange={(e) => setSettings({ temperature: Number(e.target.value) })}
              className="w-full"
            />
            <label className="mt-4 mb-1.5 flex items-baseline justify-between font-mono text-[10.5px] uppercase tracking-[0.14em] text-mist-400">
              Tokens max
              <span className="text-[13px] text-mint">{settings.maxTokens}</span>
            </label>
            <input
              type="range"
              min={128}
              max={4096}
              step={128}
              value={settings.maxTokens}
              onChange={(e) => setSettings({ maxTokens: Number(e.target.value) })}
              className="w-full"
            />
            <p className="mt-3 text-[11.5px] leading-snug text-mist-500">
              Les mêmes réglages sont appliqués à tous les modèles pour garantir une comparaison à
              armes égales. Chaque requête du fan-out consomme {selected.length} jetons de rate
              limit.
            </p>
          </Reveal>
        </div>

        {/* Colonne de résultats */}
        <div className="min-w-0">
          {error ? (
            <div className="mb-4 flex items-start gap-3 rounded-2xl border border-rose-brand/35 bg-rose-brand/8 p-4">
              <IconAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-brand" />
              <div>
                <p className="text-[13.5px] font-semibold text-rose-brand">Comparaison interrompue</p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-mist-300">{error}</p>
                <button
                  type="button"
                  onClick={() => void run()}
                  className="btn-ghost mt-3 inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-[12px] text-mist-200"
                >
                  <IconRefresh className="h-3.5 w-3.5" /> Relancer
                </button>
              </div>
            </div>
          ) : null}

          {summary.count > 0 ? (
            <div className="anim-pop mb-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-white/8 bg-white/3 px-4 py-3">
              <SummaryItem icon={<IconSpark className="h-4 w-4" />} label="réponses" value={`${summary.count}/${selected.length}`} tone="text-mint" />
              <SummaryItem icon={<IconClock className="h-4 w-4" />} label="fan-out total" value={formatMs(elapsed)} tone="text-sky-brand" />
              <SummaryItem icon={<IconBolt className="h-4 w-4" />} label="plus rapide" value={formatMs(summary.fastest)} tone="text-amber-soft" />
              <SummaryItem icon={<IconCoins className="h-4 w-4" />} label="coût cumulé" value={formatUsd(summary.cost)} tone="text-clay" />
              <SummaryItem icon={<IconSpark className="h-4 w-4" />} label="tokens" value={formatTokens(summary.tokens)} />
              {results ? (
                <button
                  type="button"
                  onClick={exportCsv}
                  className="btn-ghost ml-auto inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-[12px] text-mist-300"
                >
                  <IconDownload className="h-3.5 w-3.5" /> Exporter ce test
                </button>
              ) : null}
            </div>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {loading && !results
              ? selected.map((id, i) => (
                <div key={id} className="panel rounded-2xl p-4" style={{ animationDelay: `${i * 60}ms` }}>
                  <div className="mb-3 flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: modelsById[id]?.color }} />
                    <span className="text-[13px] font-semibold text-mist-200">{modelsById[id]?.name}</span>
                    <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.12em] text-amber-brand">
                      en attente…
                    </span>
                  </div>
                  <div className="space-y-2">
                    <div className="skeleton h-3 w-full rounded" />
                    <div className="skeleton h-3 w-11/12 rounded" />
                    <div className="skeleton h-3 w-4/5 rounded" />
                    <div className="skeleton h-3 w-2/3 rounded" />
                  </div>
                </div>
              ))
              : null}

            {results?.map((r, i) => {
              const model = modelsById[r.modelId];
              const badges: string[] = [];
              if (ranking.fastest === r.modelId) badges.push("le plus rapide");
              if (ranking.cheapest === r.modelId) badges.push("le moins cher");
              if (ranking.longest === r.modelId) badges.push("le plus détaillé");
              return (
                <Reveal key={r.modelId} delay={i * 80}>
                  <CompareCard
                    result={r}
                    model={model}
                    badges={badges}
                    isFastest={ranking.fastest === r.modelId}
                  />
                </Reveal>
              );
            })}
          </div>

          {!loading && !results ? (
            <div className="panel grid place-items-center rounded-2xl px-6 py-20 text-center">
              <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl border border-mint/25 bg-mint/8">
                <IconCompare className="h-6 w-6 text-mint" />
              </div>
              <h3 className="font-display text-[19px] font-semibold text-white">
                Prêt à départager {selected.length} modèles
              </h3>
              <p className="mt-2 max-w-md text-[13px] leading-relaxed text-mist-400">
                Choisissez un prompt (ou l’un des jeux d’essai), puis lancez la comparaison. Les
                réponses arrivent en parallèle et sont classées par latence, coût et volume de
                tokens.
              </p>
              <button
                type="button"
                onClick={() => void run()}
                className="btn-primary mt-5 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-[13.5px]"
              >
                <IconCompare className="h-4 w-4" /> Lancer la comparaison
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function SummaryItem({
  icon,
  label,
  value,
  tone = "text-mist-100",
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span className={`${tone} opacity-75`}>{icon}</span>
      <span>
        <span className="block font-mono text-[9.5px] uppercase tracking-[0.16em] text-mist-500">
          {label}
        </span>
        <span className={`block font-mono text-[14px] font-semibold tabular-nums ${tone}`}>{value}</span>
      </span>
    </div>
  );
}

function CompareCard({
  result,
  model,
  badges,
  isFastest,
}: {
  result: CompareResult;
  model?: ModelInfo;
  badges: string[];
  isFastest: boolean;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const color = model?.color ?? "#7d8f88";

  return (
    <article
      className={`panel panel-hover flex h-full flex-col rounded-2xl p-4 ${isFastest ? "ring-1 ring-amber-brand/35" : ""}`}
    >
      <header className="mb-3 flex items-start gap-2.5">
        <span
          className="mt-1 h-3 w-3 shrink-0 rounded-full"
          style={{ background: color, boxShadow: `0 0 14px ${color}77` }}
        />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-[15px] font-semibold tracking-[-0.01em] text-white">
            {result.modelName}
          </h3>
          <p className="truncate font-mono text-[10.5px] text-mist-500">
            {result.vendor} · {model?.channelLabel ?? "—"}
          </p>
        </div>
        {badges.length ? (
          <span
            className="inline-flex items-center gap-1 rounded-full border border-amber-brand/35 bg-amber-brand/12 px-2 py-1 font-mono text-[9.5px] uppercase tracking-[0.1em] text-amber-soft"
            title={badges.join(" · ")}
          >
            <IconTrophy className="h-3 w-3" />
            {badges[0]}
          </span>
        ) : null}
      </header>

      {result.ok && result.metrics ? (
        <>
          <div className="mb-3 grid grid-cols-3 gap-2">
            <MiniStat label="latence" value={formatMs(result.metrics.latencyMs)} tone="text-sky-brand" />
            <MiniStat label="tokens" value={formatTokens(result.metrics.totalTokens)} />
            <MiniStat
              label="coût"
              value={formatUsd(result.metrics.costMicros)}
              tone={result.metrics.costMicros > 0 ? "text-clay" : "text-mist-400"}
            />
          </div>
          <div className="mb-3 flex flex-wrap items-center gap-1.5">
            <span className="chip text-mist-500">
              {result.metrics.charsPerSecond.toFixed(0)} car/s
            </span>
            <span className="chip text-mist-500">
              {result.metrics.promptTokens}↑ / {result.metrics.completionTokens}↓
            </span>
            {result.metrics.simulated ? (
              <span className="chip border-amber-brand/40 bg-amber-brand/12 text-amber-soft">simulation</span>
            ) : null}
            {result.metrics.byok ? <span className="chip border-sky-brand/35 text-sky-brand">BYOK</span> : null}
            {badges.length > 1 ? (
              <span className="chip border-mint/30 text-mint">{badges.slice(1).join(" · ")}</span>
            ) : null}
          </div>
          <div
            className={`min-h-0 flex-1 overflow-hidden transition-all duration-500 ${collapsed ? "max-h-24" : "max-h-[520px] overflow-y-auto"}`}
          >
            <Markdown text={result.text ?? ""} />
          </div>
          <footer className="mt-3 flex items-center gap-1.5 border-t border-white/7 pt-3">
            <CopyButton value={result.text ?? ""} label="Copier" />
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="btn-ghost rounded-lg px-2.5 py-1.5 text-[11.5px] text-mist-300"
            >
              {collapsed ? "Déplier" : "Replier"}
            </button>
          </footer>
        </>
      ) : (
        <div className="flex flex-1 items-start gap-2.5 rounded-xl border border-rose-brand/28 bg-rose-brand/8 p-3">
          <IconAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-brand" />
          <p className="text-[12.5px] leading-snug text-rose-brand">{result.error ?? "Échec inconnu"}</p>
        </div>
      )}
    </article>
  );
}

function MiniStat({ label, value, tone = "text-mist-100" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-lg border border-white/7 bg-white/3 px-2 py-1.5">
      <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-mist-500">{label}</p>
      <p className={`font-mono text-[12.5px] font-semibold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}
