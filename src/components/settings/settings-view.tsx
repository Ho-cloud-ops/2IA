"use client";

import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/app-provider";
import { Callout, Reveal, SectionHeading, StatusDot } from "@/components/ui/primitives";
import {
  IconAlert,
  IconCheck,
  IconDatabase,
  IconKey,
  IconShield,
  IconSliders,
  IconTrash,
  IconX,
} from "@/components/ui/icons";
import type { Channel } from "@/lib/models";

const CHANNELS: {
  id: Channel;
  label: string;
  models: string;
  placeholder: string;
  docs: string;
  docsLabel: string;
  envVar: string;
}[] = [
  {
    id: "freellmapi",
    label: "FreeLLMAPI",
    models: "Routeur local multi-fournisseurs (127.0.0.1:31415/v1)",
    placeholder: "freellmapi-…",
    docs: "http://127.0.0.1:31415",
    docsLabel: "127.0.0.1:31415",
    envVar: "FREELLMAPI_API_KEY",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    models: "Modèles gratuits et modèles premium routés",
    placeholder: "sk-or-v1-…",
    docs: "https://openrouter.ai/keys",
    docsLabel: "openrouter.ai/keys",
    envVar: "OPENROUTER_API_KEY",
  },
];

type Health = {
  ok: boolean;
  service: string;
  version: string;
  phase: string;
  database: string;
  models: number;
  freeModels: number;
  premiumModels: number;
  loggedRequests: number;
  rateLimits: { perIpMinute: number; perIpDay: number; globalFreeDay: number };
  time: string;
};

function KeyField({ channel }: { channel: (typeof CHANNELS)[number] }) {
  const { apiKeys, setApiKey, channels: serverKeys, pushToast } = useApp();
  const [value, setValue] = useState("");
  const [visible, setVisible] = useState(false);
  const stored = apiKeys[channel.id] ?? "";
  const server = serverKeys[channel.id];

  const tone = stored
    ? "border-mint/35 bg-mint/6"
    : server
      ? "border-sky-brand/30 bg-sky-brand/6"
      : "border-white/9";

  return (
    <Reveal className={`panel rounded-2xl p-4 ${tone}`}>
      <header className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-display text-[15.5px] font-semibold text-white">
            <IconKey className="h-4 w-4 text-amber-brand" />
            {channel.label}
          </h3>
          <p className="mt-0.5 text-[11.5px] text-mist-500">{channel.models}</p>
        </div>
        <span
          className={`chip flex items-center gap-1.5 ${
            stored
              ? "border-mint/35 text-mint"
              : server
                ? "border-sky-brand/35 text-sky-brand"
                : "border-amber-brand/35 text-amber-soft"
          }`}
        >
          <StatusDot tone={stored ? "mint" : server ? "mist" : "amber"} />
          {stored ? "clé locale" : server ? "clé serveur" : "à saisir"}
        </span>
      </header>

      <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-ink-950/70 px-3 py-2">
        <input
          type={visible ? "text" : "password"}
          value={stored ? "•".repeat(Math.min(stored.length, 28)) : value}
          readOnly={Boolean(stored)}
          onChange={(e) => setValue(e.target.value)}
          placeholder={channel.placeholder}
          spellCheck={false}
          autoComplete="off"
          className="w-full bg-transparent font-mono text-[12.5px] text-mist-100 outline-none placeholder:text-mist-600"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="font-mono text-[10px] uppercase tracking-[0.1em] text-mist-500 transition hover:text-mist-200"
        >
          {visible ? "masquer" : "afficher"}
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {stored ? (
          <button
            type="button"
            onClick={() => {
              setApiKey(channel.id, "");
              setValue("");
              pushToast({
                kind: "info",
                title: `Clé ${channel.label} retirée`,
                detail: "Effacée du sessionStorage de cet onglet.",
              });
            }}
            className="btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] text-rose-brand"
          >
            <IconX className="h-3.5 w-3.5" /> Retirer la clé
          </button>
        ) : (
          <button
            type="button"
            disabled={!value.trim()}
            onClick={() => {
              setApiKey(channel.id, value);
              pushToast({
                kind: "success",
                title: `Clé ${channel.label} mémorisée`,
                detail: "Uniquement dans cet onglet, jamais envoyée ni stockée côté serveur.",
              });
              setValue("");
            }}
            className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] disabled:opacity-35"
          >
            <IconCheck className="h-3.5 w-3.5" /> Utiliser cette clé
          </button>
        )}
        <a
          href={channel.docs}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] text-mist-300"
        >
          Obtenir une clé · {channel.docsLabel}
        </a>
        <span className="ml-auto font-mono text-[10px] text-mist-600">env : {channel.envVar}</span>
      </div>
    </Reveal>
  );
}

export function SettingsView() {
  const { settings, setSettings, apiKeys, clearKeys, limits, config, pushToast, models } = useApp();
  const [health, setHealth] = useState<Health | null>(null);

  const loadHealth = useCallback(async () => {
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      setHealth((await res.json()) as Health);
    } catch {
      setHealth(null);
    }
  }, []);

  useEffect(() => {
    // Chargement asynchrone : le setState intervient hors du corps de l'effet.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadHealth();
  }, [loadHealth]);

  const keyCount = Object.values(apiKeys).filter(Boolean).length;

  const wipeLocal = () => {
    try {
      localStorage.removeItem("2ai:threads:v1");
      localStorage.removeItem("2ai:settings:v1");
      clearKeys();
      pushToast({
        kind: "success",
        title: "Données locales effacées",
        detail: "Conversations, préférences et clés BYOK ont été supprimées de ce navigateur.",
      });
      window.setTimeout(() => window.location.reload(), 900);
    } catch {
      pushToast({ kind: "error", title: "Effacement impossible" });
    }
  };

  return (
    <div className="mx-auto max-w-[1200px]">
      <SectionHeading
        eyebrow="BYOK & configuration"
        title="Vos clés, votre navigateur, rien d'autre"
        description="Le principe Bring Your Own Key : la clé est saisie côté client, conservée en sessionStorage pour la durée de l'onglet, transmise dans l'en-tête d'authentification le temps de la requête, puis oubliée. Aucun schéma de base de données ne contient de champ de clé."
      />

      <div className="mb-6 grid gap-3 md:grid-cols-3">
        <Fact
          icon={<IconShield className="h-4 w-4 text-mint" />}
          title="Zéro stockage serveur"
          text="La table `request_logs` ne contient que modèle, latence, tokens, coût et statut. Les prompts ne sont pas conservés."
        />
        <Fact
          icon={<IconKey className="h-4 w-4 text-amber-brand" />}
          title={`${keyCount} clé(s) active(s)`}
          text="Mémorisées dans sessionStorage uniquement. Fermer l'onglet les supprime définitivement."
        />
        <Fact
          icon={<IconDatabase className="h-4 w-4 text-sky-brand" />}
          title="Quota partagé protégé"
          text={`${config.globalFreeDay} appels gratuits/jour au global, ${config.perIpMinute}/min et ${config.perIpDay}/jour par IP.`}
        />
      </div>

      <section className="mb-8">
        <h2 className="mb-3 font-display text-[17px] font-semibold text-white">
          Clés API personnelles (BYOK)
        </h2>
        <div className="grid gap-3 lg:grid-cols-2">
          {CHANNELS.map((c) => (
            <KeyField key={c.id} channel={c} />
          ))}
        </div>
        <div className="mt-4">
          <Callout tone="warn" title="Modèles premium sans clé">
            Tant qu’aucune clé n’est disponible pour un canal, les modèles correspondants basculent
            en <strong>mode simulation</strong> : la plateforme reste utilisable de bout en bout
            (comparateur, métriques, exports) avec des réponses générées localement et clairement
            badgeées.
          </Callout>
        </div>
      </section>

      <div className="mb-8 grid gap-4 lg:grid-cols-2">
        <Reveal className="panel rounded-2xl p-5">
          <h2 className="mb-4 flex items-center gap-2 font-display text-[16px] font-semibold text-white">
            <IconSliders className="h-4 w-4 text-amber-brand" /> Paramètres par défaut
          </h2>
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
            Tokens max en sortie
            <span className="text-[13px] text-mint">{settings.maxTokens}</span>
          </label>
          <input
            type="range"
            min={128}
            max={8192}
            step={128}
            value={settings.maxTokens}
            onChange={(e) => setSettings({ maxTokens: Number(e.target.value) })}
            className="w-full"
          />
          <label className="mt-4 mb-1.5 block font-mono text-[10.5px] uppercase tracking-[0.14em] text-mist-400">
            Prompt système par défaut
          </label>
          <textarea
            value={settings.systemPrompt}
            onChange={(e) => setSettings({ systemPrompt: e.target.value })}
            rows={5}
            className="w-full resize-none rounded-xl border border-white/10 bg-ink-850 px-3 py-2 text-[12.5px] leading-relaxed text-mist-200 outline-none transition focus:border-amber-brand/45"
          />
          <p className="mt-2 text-[11.5px] text-mist-500">
            Ces valeurs sont appliquées au chat et au comparateur, et journalisées avec chaque
            requête pour garantir la reproductibilité des tests.
          </p>
        </Reveal>

        <Reveal delay={80} className="panel rounded-2xl p-5">
          <h2 className="mb-4 flex items-center gap-2 font-display text-[16px] font-semibold text-white">
            <IconDatabase className="h-4 w-4 text-mint" /> État du service
          </h2>
          <dl className="flex flex-col gap-2.5">
            <Row label="Santé" value={health?.ok ? "opérationnel" : "inconnu"} tone={health?.ok ? "text-mint" : "text-rose-brand"} />
            <Row label="Version" value={health?.version ?? "—"} />
            <Row label="Phase" value={health?.phase ?? "—"} />
            <Row label="Persistance" value={health?.database ?? "—"} />
            <Row label="Modèles au catalogue" value={`${health?.models ?? models.length} (${health?.freeModels ?? 0} gratuits / ${health?.premiumModels ?? 0} BYOK)`} />
            <Row label="Requêtes journalisées" value={String(health?.loggedRequests ?? 0)} />
            <Row
              label="Compteurs IP"
              value={`${limits?.minute.used ?? 0}/${limits?.minute.limit ?? config.perIpMinute} min · ${limits?.day.used ?? 0}/${limits?.day.limit ?? config.perIpDay} jour`}
            />
            <Row
              label="Quota gratuit global"
              value={`${limits?.globalFree.used ?? 0}/${limits?.globalFree.limit ?? config.globalFreeDay}`}
            />
            <Row label="Horodatage" value={health ? new Date(health.time).toLocaleTimeString("fr-FR") : "—"} />
          </dl>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void loadHealth()}
              className="btn-ghost rounded-lg px-3 py-1.5 text-[12px] text-mist-300"
            >
              Re-tester /api/health
            </button>
            <button
              type="button"
              onClick={() => window.open("/api/health", "_blank")}
              className="btn-ghost rounded-lg px-3 py-1.5 text-[12px] text-mist-300"
            >
              Voir la réponse brute
            </button>
          </div>

          <div className="mt-5 border-t border-white/8 pt-4">
            <h3 className="mb-2 flex items-center gap-2 font-display text-[13.5px] font-semibold text-rose-brand">
              <IconAlert className="h-4 w-4" /> Zone sensible
            </h3>
            <p className="mb-3 text-[11.5px] leading-relaxed text-mist-400">
              Supprime les conversations locales, les préférences et les clés BYOK de ce navigateur.
              Le journal serveur des métriques n’est pas affecté.
            </p>
            <button
              type="button"
              onClick={wipeLocal}
              className="inline-flex items-center gap-2 rounded-lg border border-rose-brand/40 bg-rose-brand/10 px-3 py-2 text-[12px] font-semibold text-rose-brand transition hover:bg-rose-brand/18"
            >
              <IconTrash className="h-3.5 w-3.5" /> Effacer mes données locales
            </button>
          </div>
        </Reveal>
      </div>

      <Reveal className="panel rounded-2xl p-5">
        <h2 className="mb-4 font-display text-[16px] font-semibold text-white">
          Architecture réellement déployée
        </h2>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Layer
            title="Frontend"
            stack="React 19 · TypeScript · Tailwind v4"
            detail="Rendu App Router, SSE consommé en fetch stream, état en contexte + localStorage."
          />
          <Layer
            title="Backend"
            stack="Next.js API Routes (async)"
            detail="Équivalent fonctionnel du backend FastAPI prévu : /api/chat, /api/compare, /api/models, /api/stats, /api/export."
          />
          <Layer
            title="Adaptateurs LLM"
            stack="FreeLLMAPI · OpenRouter"
            detail="Contrat unique messages/température/max_tokens, parsing SSE par fournisseur, normalisation de l'usage."
          />
          <Layer
            title="Données & limitation"
            stack="PostgreSQL · Drizzle ORM"
            detail="request_logs, usage_counters, saved_prompts. Compteurs fenêtrés upsertés façon Redis."
          />
        </div>
      </Reveal>
    </div>
  );
}

function Fact({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <Reveal className="panel rounded-2xl p-4">
      <div className="mb-2 flex items-center gap-2">
        {icon}
        <p className="text-[13px] font-semibold text-mist-100">{title}</p>
      </div>
      <p className="text-[11.5px] leading-relaxed text-mist-400">{text}</p>
    </Reveal>
  );
}

function Row({ label, value, tone = "text-mist-200" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-white/5 pb-2 last:border-0">
      <dt className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-mist-500">{label}</dt>
      <dd className={`text-right font-mono text-[12px] ${tone}`}>{value}</dd>
    </div>
  );
}

function Layer({ title, stack, detail }: { title: string; stack: string; detail: string }) {
  return (
    <div className="rounded-xl border border-white/8 bg-white/3 p-3.5">
      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-amber-brand">{title}</p>
      <p className="mt-1.5 text-[13px] font-semibold text-white">{stack}</p>
      <p className="mt-1.5 text-[11.5px] leading-relaxed text-mist-400">{detail}</p>
    </div>
  );
}
