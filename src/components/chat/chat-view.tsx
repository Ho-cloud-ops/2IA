"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp, type Message } from "@/components/app-provider";
import { ModelPicker } from "@/components/chat/model-picker";
import { streamChat, type ChatMetrics } from "@/lib/client";
import { formatMs, formatTokens, formatUsd } from "@/lib/metrics";
import { CopyButton, Markdown, Reveal } from "@/components/ui/primitives";
import {
  IconAlert,
  IconBolt,
  IconBook,
  IconClock,
  IconCoins,
  IconRefresh,
  IconSend,
  IconSliders,
  IconSpark,
  IconStop,
  IconTrash,
} from "@/components/ui/icons";

const SUGGESTIONS = [
  {
    title: "Comparer deux architectures",
    prompt:
      "Compare une architecture microservices et un monolithe modulaire pour une startup de 5 développeurs. Réponds avec un tableau puis une recommandation argumentée.",
    tag: "raisonnement",
  },
  {
    title: "Générer du code testé",
    prompt:
      "Écris en TypeScript une fonction `debounce` générique avec annulation, typage strict, et trois cas de tests unitaires.",
    tag: "code",
  },
  {
    title: "Synthétiser un cahier des charges",
    prompt:
      "Résume en 5 puces les risques principaux d'une plateforme gratuite de test de modèles d'IA et propose une mitigation concrète pour chacun.",
    tag: "synthèse",
  },
  {
    title: "Rédaction en français soutenu",
    prompt:
      "Rédige un paragraphe d'introduction pour un mémoire d'ingénieur IA sur la comparaison de modèles de langage, dans un registre académique.",
    tag: "rédaction",
  },
];

function MetricChip({
  icon,
  label,
  value,
  tone = "text-mist-300",
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-lg border border-white/8 bg-white/3 px-2 py-1"
      title={label}
    >
      <span className={`${tone} opacity-80`}>{icon}</span>
      <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-mist-500">{label}</span>
      <span className={`font-mono text-[11px] font-medium tabular-nums ${tone}`}>{value}</span>
    </span>
  );
}

function MetricsBar({ metrics, modelId }: { metrics: ChatMetrics; modelId: string }) {
  const { modelsById } = useApp();
  const model = modelsById[modelId];
  const tps =
    metrics.latencyMs > 0 && metrics.completionTokens > 0
      ? (metrics.completionTokens / metrics.latencyMs) * 1000
      : 0;

  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5">
      <MetricChip
        icon={<IconClock className="h-3.5 w-3.5" />}
        label="latence"
        value={formatMs(metrics.latencyMs)}
        tone="text-sky-brand"
      />
      {metrics.ttftMs ? (
        <MetricChip
          icon={<IconBolt className="h-3.5 w-3.5" />}
          label="1er token"
          value={formatMs(metrics.ttftMs)}
          tone="text-amber-soft"
        />
      ) : null}
      <MetricChip
        icon={<IconSpark className="h-3.5 w-3.5" />}
        label="tokens"
        value={`${formatTokens(metrics.promptTokens)}→${formatTokens(metrics.completionTokens)}`}
      />
      <MetricChip
        icon={<IconBolt className="h-3.5 w-3.5" />}
        label="débit"
        value={`${tps.toFixed(1).replace(".", ",")} tok/s`}
        tone="text-mint"
      />
      <MetricChip
        icon={<IconCoins className="h-3.5 w-3.5" />}
        label="coût"
        value={formatUsd(metrics.costMicros)}
        tone={metrics.costMicros > 0 ? "text-clay" : "text-mist-400"}
      />
      {model ? (
        <span className="chip text-mist-500">
          t={model.vendor} · ctx {(model.contextWindow / 1000).toLocaleString("fr-FR")}k
        </span>
      ) : null}
      {metrics.simulated ? (
        <span className="chip border-amber-brand/40 bg-amber-brand/12 text-amber-soft">
          simulation
        </span>
      ) : null}
      {metrics.byok ? <span className="chip border-sky-brand/35 text-sky-brand">BYOK</span> : null}
    </div>
  );
}

export function ChatView() {
  const {
    activeThread,
    updateThread,
    selectedModelId,
    setSelectedModelId,
    settings,
    setSettings,
    apiKeys,
    clientId,
    pushToast,
    refreshCatalog,
    modelsById,
    ready,
  } = useApp();

  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [liveText, setLiveText] = useState("");
  const [liveMessageId, setLiveMessageId] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [panel, setPanel] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  /** Référence stable au texte streamé, lue par les callbacks asynchrones. */
  const liveTextRef = useRef("");

  const model = modelsById[selectedModelId];
  const messages = useMemo(() => activeThread?.messages ?? [], [activeThread]);

  useEffect(() => {
    if (!streaming) return;
    const start = performance.now();
    const timer = window.setInterval(() => setElapsed(performance.now() - start), 90);
    return () => window.clearInterval(timer);
  }, [streaming]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, liveText]);

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "0px";
    ta.style.height = `${Math.min(220, ta.scrollHeight)}px`;
  }, [draft]);

  // Injection d'un prompt depuis la bibliothèque ou le comparateur.
  useEffect(() => {
    try {
      const pending = localStorage.getItem("2ai:inject-prompt");
      if (!pending) return;
      localStorage.removeItem("2ai:inject-prompt");
      setDraft(pending);
      window.setTimeout(() => textareaRef.current?.focus(), 120);
    } catch {
      /* stockage indisponible */
    }
  }, []);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    setStreaming(false);
  }, []);

  const send = useCallback(
    async (raw?: string) => {
      const content = (raw ?? draft).trim();
      if (!content || !activeThread || streaming) return;
      if (!selectedModelId) {
        pushToast({ kind: "error", title: "Aucun modèle sélectionné" });
        return;
      }

      const userMsg: Message = {
        id: `u_${Date.now()}`,
        role: "user",
        content,
        modelId: selectedModelId,
        createdAt: Date.now(),
      };
      const assistantId = `a_${Date.now()}`;
      const assistantMsg: Message = {
        id: assistantId,
        role: "assistant",
        content: "",
        modelId: selectedModelId,
        pending: true,
        createdAt: Date.now(),
      };

      const history = [
        ...(settings.systemPrompt.trim()
          ? [{ role: "system" as const, content: settings.systemPrompt.trim() }]
          : []),
        ...messages
          .filter((m) => !m.pending && m.content)
          .map((m) => ({ role: m.role, content: m.content })),
        { role: "user" as const, content },
      ];

      updateThread(activeThread.id, (t) => ({
        ...t,
        title: t.messages.length ? t.title : content.slice(0, 48) + (content.length > 48 ? "…" : ""),
        modelId: selectedModelId,
        messages: [...t.messages, userMsg, assistantMsg],
        updatedAt: Date.now(),
      }));

      setDraft("");
      setLiveText("");
      setLiveMessageId(assistantId);
      setStreaming(true);
      setElapsed(0);

      const controller = new AbortController();
      abortRef.current = controller;
      let settled = false;

      try {
        await streamChat(
          {
            modelId: selectedModelId,
            messages: history,
            temperature: settings.temperature,
            maxTokens: Math.min(settings.maxTokens, model?.maxOutput ?? 4096),
            apiKeys,
            clientId,
          },
          {
            onDelta: (delta) => setLiveText((prev) => prev + delta),
            onDone: ({ metrics }) => {
              settled = true;
              updateThread(activeThread.id, (t) => ({
                ...t,
                updatedAt: Date.now(),
                messages: t.messages.map((m) =>
                  m.id === assistantId
                    ? { ...m, content: liveTextRef.current, metrics, pending: false }
                    : m,
                ),
              }));
              void refreshCatalog();
            },
            onError: (message) => {
              settled = true;
              updateThread(activeThread.id, (t) => ({
                ...t,
                updatedAt: Date.now(),
                messages: t.messages.map((m) =>
                  m.id === assistantId
                    ? {
                        ...m,
                        content: liveTextRef.current,
                        error: message,
                        pending: false,
                      }
                    : m,
                ),
              }));
              pushToast({ kind: "error", title: "Appel modèle échoué", detail: message });
              void refreshCatalog();
            },
          },
          controller.signal,
        );
      } catch (err) {
        pushToast({
          kind: "error",
          title: "Erreur réseau",
          detail: err instanceof Error ? err.message : String(err),
        });
      } finally {
        // Interruption manuelle ou coupure réseau : on fige le texte partiel
        // plutôt que de laisser un message bloqué en état « en attente ».
        if (!settled) {
          const partial = liveTextRef.current;
          updateThread(activeThread.id, (t) => ({
            ...t,
            updatedAt: Date.now(),
            messages: t.messages.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content: partial,
                    pending: false,
                    error: partial ? "Génération interrompue." : "Génération interrompue avant le premier token.",
                  }
                : m,
            ),
          }));
        }
        setStreaming(false);
        setLiveMessageId(null);
        setLiveText("");
        liveTextRef.current = "";
      }
    },
    [
      activeThread,
      apiKeys,
      clientId,
      draft,
      messages,
      model,
      pushToast,
      refreshCatalog,
      selectedModelId,
      settings,
      streaming,
      updateThread,
    ],
  );

  useEffect(() => {
    liveTextRef.current = liveText;
  }, [liveText]);

  const regenerate = useCallback(() => {
    if (!activeThread) return;
    const lastUser = [...activeThread.messages].reverse().find((m) => m.role === "user");
    if (!lastUser) return;
    updateThread(activeThread.id, (t) => ({
      ...t,
      messages: t.messages.filter((m) => m.id !== lastUser.id),
    }));
    window.setTimeout(() => void send(lastUser.content), 60);
  }, [activeThread, send, updateThread]);

  const estimatedTokens = useMemo(() => Math.ceil(draft.length / 3.8), [draft]);

  if (!ready) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 py-10">
        <div className="skeleton h-8 w-64 rounded-lg" />
        <div className="skeleton h-40 rounded-2xl" />
        <div className="skeleton h-24 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="mx-auto flex h-full max-w-5xl flex-col">
      {/* Barre d'outils du chat */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <ModelPicker value={selectedModelId} onChange={setSelectedModelId} />

        <button
          type="button"
          onClick={() => setPanel((p) => !p)}
          className={`btn-ghost flex items-center gap-2 rounded-xl px-3 py-2 text-[12.5px] ${
            panel ? "border-amber-brand/40 text-amber-soft" : "text-mist-300"
          }`}
        >
          <IconSliders className="h-4 w-4" />
          Réglages avancés
          <span className="font-mono text-[10px] text-mist-500">
            t={settings.temperature.toFixed(2).replace(".", ",")} · {settings.maxTokens} tok
          </span>
        </button>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={regenerate}
            disabled={streaming || !messages.some((m) => m.role === "assistant")}
            className="btn-ghost rounded-xl px-3 py-2 text-[12.5px] text-mist-300 disabled:opacity-35"
          >
            <IconRefresh className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (!activeThread || !messages.length) return;
              updateThread(activeThread.id, (t) => ({ ...t, messages: [] }));
              pushToast({ kind: "info", title: "Conversation vidée" });
            }}
            disabled={streaming || !messages.length}
            className="btn-ghost rounded-xl px-3 py-2 text-[12.5px] text-mist-300 disabled:opacity-35"
          >
            <IconTrash className="h-4 w-4" />
          </button>
        </div>
      </div>

      {panel ? (
        <div className="anim-pop panel mb-4 grid gap-5 rounded-2xl p-4 md:grid-cols-3">
          <div>
            <label className="mb-2 flex items-baseline justify-between font-mono text-[10.5px] uppercase tracking-[0.14em] text-mist-400">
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
            <p className="mt-2 text-[11.5px] leading-snug text-mist-500">
              0 = déterministe et reproductible, 2 = créatif mais instable. Pour un banc de
              comparaison fiable, restez sous 0,8.
            </p>
          </div>
          <div>
            <label className="mb-2 flex items-baseline justify-between font-mono text-[10.5px] uppercase tracking-[0.14em] text-mist-400">
              Tokens max en sortie
              <span className="text-[13px] text-mint">{settings.maxTokens}</span>
            </label>
            <input
              type="range"
              min={128}
              max={model?.maxOutput ?? 4096}
              step={128}
              value={Math.min(settings.maxTokens, model?.maxOutput ?? 4096)}
              onChange={(e) => setSettings({ maxTokens: Number(e.target.value) })}
              className="w-full"
            />
            <p className="mt-2 text-[11.5px] leading-snug text-mist-500">
              Plafond du modèle : {model ? formatTokens(model.maxOutput) : "—"} tokens · contexte{" "}
              {model ? formatTokens(model.contextWindow) : "—"}.
            </p>
          </div>
          <div>
            <label className="mb-2 block font-mono text-[10.5px] uppercase tracking-[0.14em] text-mist-400">
              Prompt système
            </label>
            <textarea
              value={settings.systemPrompt}
              onChange={(e) => setSettings({ systemPrompt: e.target.value })}
              rows={4}
              className="w-full resize-none rounded-xl border border-white/10 bg-ink-850 px-3 py-2 text-[12.5px] leading-relaxed text-mist-200 outline-none transition focus:border-amber-brand/45"
            />
          </div>
        </div>
      ) : null}

      {/* Fil de discussion */}
      <div className="panel flex-1 overflow-y-auto rounded-2xl px-4 py-5 sm:px-6">
        {messages.length === 0 ? (
          <div className="mx-auto max-w-2xl py-6 text-center">
            <div className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl border border-amber-brand/25 bg-amber-brand/8">
              <IconSpark className="h-6 w-6 text-amber-brand spin-slow" />
            </div>
            <h2 className="font-display text-[26px] font-bold tracking-[-0.02em] text-white">
              Interrogez un modèle, mesurez la réponse
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-[13.5px] leading-relaxed text-mist-400">
              Chaque réponse est horodatée et jaugée : latence, temps avant premier token, tokens
              consommés, débit et coût estimé. Le modèle actif est{" "}
              <span className="text-mist-100">{model?.name ?? "…"}</span>.
            </p>
            <div className="mt-7 grid gap-2.5 text-left sm:grid-cols-2">
              {SUGGESTIONS.map((s, i) => (
                <Reveal key={s.title} delay={i * 70}>
                  <button
                    type="button"
                    onClick={() => void send(s.prompt)}
                    className="panel-hover h-full w-full rounded-xl border border-white/8 bg-white/3 p-3.5 text-left"
                  >
                    <span className="chip mb-2 inline-block text-mist-500">{s.tag}</span>
                    <span className="block text-[13px] font-semibold text-mist-100">{s.title}</span>
                    <span className="mt-1 line-clamp-2 block text-[11.5px] leading-snug text-mist-500">
                      {s.prompt}
                    </span>
                  </button>
                </Reveal>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {messages.map((m, index) => {
              const isLive = streaming && m.id === liveMessageId;
              const content = isLive ? liveText : m.content;
              return (
                <article
                  key={m.id}
                  className={`anim-rise flex gap-3 ${m.role === "user" ? "justify-end" : ""}`}
                  style={{ animationDelay: `${Math.min(index * 25, 200)}ms` }}
                >
                  {m.role === "assistant" ? (
                    <span
                      className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-xl border text-[11px] font-bold"
                      style={{
                        borderColor: `${(modelsById[m.modelId]?.color ?? "#5c6d67")}44`,
                        background: `${(modelsById[m.modelId]?.color ?? "#5c6d67")}14`,
                        color: modelsById[m.modelId]?.color ?? "#a9b8b2",
                      }}
                    >
                      {(modelsById[m.modelId]?.name ?? "AI").slice(0, 2).toUpperCase()}
                    </span>
                  ) : null}

                  <div className={`min-w-0 max-w-[min(100%,760px)] ${m.role === "user" ? "text-right" : ""}`}>
                    <div className="mb-1 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-mist-600">
                      {m.role === "user" ? (
                        <>
                          <span>vous</span>
                          <span>·</span>
                          <span>{modelsById[m.modelId]?.name ?? "—"}</span>
                        </>
                      ) : (
                        <span>{modelsById[m.modelId]?.name ?? "modèle"}</span>
                      )}
                    </div>

                    <div
                      className={
                        m.role === "user"
                          ? "inline-block rounded-2xl rounded-tr-md border border-amber-brand/22 bg-amber-brand/8 px-4 py-2.5 text-left text-[14px] leading-relaxed text-mist-100"
                          : "rounded-2xl rounded-tl-md border border-white/8 bg-white/3 px-4 py-3"
                      }
                    >
                      {m.role === "user" ? (
                        <p className="whitespace-pre-wrap">{content}</p>
                      ) : content ? (
                        <Markdown text={content} streaming={isLive} />
                      ) : isLive ? (
                        <div className="space-y-2 py-1">
                          <div className="skeleton h-3 w-3/4 rounded" />
                          <div className="skeleton h-3 w-1/2 rounded" />
                        </div>
                      ) : null}

                      {m.error ? (
                        <div className="mt-2 flex items-start gap-2 rounded-lg border border-rose-brand/30 bg-rose-brand/8 px-3 py-2 text-left">
                          <IconAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-brand" />
                          <p className="text-[12.5px] leading-snug text-rose-brand">{m.error}</p>
                        </div>
                      ) : null}
                    </div>

                    {m.role === "assistant" && m.metrics ? (
                      <MetricsBar metrics={m.metrics} modelId={m.modelId} />
                    ) : null}

                    {isLive ? (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        <MetricChip
                          icon={<IconClock className="h-3.5 w-3.5" />}
                          label="en cours"
                          value={formatMs(elapsed)}
                          tone="text-amber-soft"
                        />
                        <MetricChip
                          icon={<IconSpark className="h-3.5 w-3.5" />}
                          label="flux"
                          value={`${Math.ceil(liveText.length / 3.8)} tok est.`}
                          tone="text-mint"
                        />
                      </div>
                    ) : null}

                    {!m.pending && content && m.role === "assistant" && !m.error ? (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <CopyButton value={content} label="Copier la réponse" />
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await fetch("/api/prompts", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  clientId,
                                  content,
                                  modelId: m.modelId,
                                  category: "réponse",
                                  title: `Réponse — ${modelsById[m.modelId]?.name ?? "modèle"}`,
                                }),
                              });
                              if (!res.ok) throw new Error("sauvegarde refusée");
                              pushToast({
                                kind: "success",
                                title: "Réponse enregistrée",
                                detail: "Retrouvez-la dans la bibliothèque de prompts.",
                              });
                            } catch (err) {
                              pushToast({
                                kind: "error",
                                title: "Sauvegarde impossible",
                                detail: err instanceof Error ? err.message : undefined,
                              });
                            }
                          }}
                          className="btn-ghost inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] text-mist-300 hover:text-mist-100"
                        >
                          <IconBook className="h-3.5 w-3.5" />
                          Sauvegarder
                        </button>
                      </div>
                    ) : null}
                  </div>
                </article>
              );
            })}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Zone de saisie */}
      <div className="mt-4">
        <div className="panel rounded-2xl p-3 transition-colors focus-within:border-amber-brand/35">
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            rows={1}
            placeholder={`Écrivez votre prompt… (Entrée pour envoyer, Maj+Entrée pour un saut de ligne) — ${model?.name ?? "modèle"}`}
            className="max-h-[220px] w-full resize-none bg-transparent px-2 py-1.5 text-[14px] leading-relaxed text-mist-100 outline-none placeholder:text-mist-600"
          />
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 font-mono text-[10.5px] text-mist-500">
              <span>~{estimatedTokens} tok</span>
              <span className="text-mist-700">|</span>
              <span>
                contexte {model ? `${Math.round(((estimatedTokens + 400) / model.contextWindow) * 1000) / 10}%` : "—"}
              </span>
              {model?.requiresByok ? (
                <>
                  <span className="text-mist-700">|</span>
                  <span className="text-amber-brand">clé BYOK requise</span>
                </>
              ) : null}
            </div>

            <div className="ml-auto flex items-center gap-2">
              {streaming ? (
                <button
                  type="button"
                  onClick={stop}
                  className="inline-flex items-center gap-2 rounded-xl border border-rose-brand/40 bg-rose-brand/12 px-4 py-2.5 text-[13px] font-semibold text-rose-brand transition hover:bg-rose-brand/20"
                >
                  <IconStop className="h-3.5 w-3.5" />
                  Interrompre
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void send()}
                  disabled={!draft.trim()}
                  className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-[13px] disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <IconSend className="h-4 w-4" />
                  Envoyer
                </button>
              )}
            </div>
          </div>
        </div>
        <p className="mt-2 px-1 text-[11px] leading-relaxed text-mist-600">
          Le contenu de vos prompts n’est pas journalisé : seules les métriques d’usage (latence,
          tokens, coût, modèle) sont conservées en base. Votre clé API reste dans votre navigateur
          (sessionStorage) et transite uniquement le temps de la requête.
        </p>
      </div>
    </div>
  );
}
