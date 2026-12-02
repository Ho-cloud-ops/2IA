"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useApp, type ModelInfo } from "@/components/app-provider";
import { Reveal, SectionHeading, StatusDot } from "@/components/ui/primitives";
import { IconBolt, IconCompare, IconKey, IconSearch, IconSend, IconShield } from "@/components/ui/icons";
import { formatTokens } from "@/lib/metrics";

type SortKey = "name" | "price" | "latency" | "context";

const SORTS: { id: SortKey; label: string }[] = [
  { id: "name", label: "nom" },
  { id: "price", label: "coût" },
  { id: "latency", label: "latence" },
  { id: "context", label: "contexte" },
];

export function ModelsView() {
  const { models, channels, setSelectedModelId, config } = useApp();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [only, setOnly] = useState<"all" | "free" | "premium">("all");
  const [vendors, setVendors] = useState<string[]>([]);
  const [sort, setSort] = useState<SortKey>("name");

  const allVendors = useMemo(() => Array.from(new Set(models.map((m) => m.vendor))).sort(), [models]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = models.filter((m) => {
      if (only === "free" && !m.free) return false;
      if (only === "premium" && m.free) return false;
      if (vendors.length && !vendors.includes(m.vendor)) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.vendor.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.blurb.toLowerCase().includes(q) ||
        m.tags.some((t) => t.includes(q))
      );
    });
    return list.sort((a, b) => {
      switch (sort) {
        case "price":
          return a.promptPrice + a.completionPrice - (b.promptPrice + b.completionPrice);
        case "latency":
          return a.refLatencyMs - b.refLatencyMs;
        case "context":
          return b.contextWindow - a.contextWindow;
        default:
          return a.name.localeCompare(b.name);
      }
    });
  }, [models, only, query, sort, vendors]);

  const maxContext = Math.max(1, ...models.map((m) => m.contextWindow));

  const openInChat = (m: ModelInfo) => {
    setSelectedModelId(m.id);
    router.push("/");
  };

  const openInCompare = (m: ModelInfo) => {
    setSelectedModelId(m.id);
    router.push("/comparateur");
  };

  return (
    <div className="mx-auto max-w-[1400px]">
      <SectionHeading
        eyebrow="Catalogue"
        title={`${models.length} modèles, un seul point d'entrée`}
        description="Les modèles gratuits passent par l'API unique OpenRouter (quota partagé, protégé par rate limiting). Les modèles premium sont appelés en direct via les SDK HTTP d'Anthropic, OpenAI et Mistral avec votre propre clé."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span className="chip flex items-center gap-1.5 border-mint/30 text-mint">
              <StatusDot tone="mint" /> {models.filter((m) => m.free).length} gratuits
            </span>
            <span className="chip flex items-center gap-1.5 border-amber-brand/35 text-amber-soft">
              <IconKey className="h-3 w-3" /> {models.filter((m) => !m.free).length} BYOK
            </span>
          </div>
        }
      />

      <div className="panel mb-6 flex flex-wrap items-center gap-3 rounded-2xl p-3">
        <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-white/10 bg-ink-850 px-3 py-2">
          <IconSearch className="h-4 w-4 text-mist-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrer par nom, fournisseur, capacité…"
            className="w-full bg-transparent text-[13px] text-mist-100 outline-none placeholder:text-mist-600"
          />
        </div>

        <div className="flex items-center gap-1">
          {(
            [
              { id: "all", label: "Tous" },
              { id: "free", label: "Gratuits" },
              { id: "premium", label: "Premium" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setOnly(f.id)}
              className={`rounded-lg px-3 py-2 text-[12px] font-medium transition ${
                only === f.id ? "bg-amber-brand/15 text-amber-soft" : "text-mist-400 hover:bg-white/5"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-mist-500">tri</span>
          {SORTS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSort(s.id)}
              className={`rounded-lg px-2.5 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.1em] transition ${
                sort === s.id ? "bg-white/8 text-mist-100" : "text-mist-500 hover:text-mist-200"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-1.5">
        {allVendors.map((v) => {
          const active = vendors.includes(v);
          return (
            <button
              key={v}
              type="button"
              onClick={() => setVendors((prev) => (active ? prev.filter((x) => x !== v) : [...prev, v]))}
              className={`chip transition ${
                active
                  ? "border-sky-brand/45 bg-sky-brand/12 text-sky-brand"
                  : "text-mist-500 hover:border-white/20 hover:text-mist-200"
              }`}
            >
              {v}
            </button>
          );
        })}
        {vendors.length ? (
          <button
            type="button"
            onClick={() => setVendors([])}
            className="chip border-rose-brand/35 text-rose-brand transition hover:bg-rose-brand/10"
          >
            réinitialiser
          </button>
        ) : null}
        <span className="ml-auto font-mono text-[11px] text-mist-500">
          {filtered.length} modèle{filtered.length > 1 ? "s" : ""} affiché{filtered.length > 1 ? "s" : ""}
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((m, i) => {
          const hasKey = m.free || channels[m.channel] ;
          const ctxPct = Math.max(4, (m.contextWindow / maxContext) * 100);
          return (
            <Reveal key={m.id} delay={Math.min(i * 45, 360)}>
              <article className="panel panel-hover flex h-full flex-col rounded-2xl p-4">
                <header className="mb-3 flex items-start gap-3">
                  <span
                    className="mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-xl border font-display text-[12px] font-bold"
                    style={{
                      borderColor: `${m.color}44`,
                      background: `${m.color}14`,
                      color: m.color,
                    }}
                  >
                    {m.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-display text-[16px] font-semibold tracking-[-0.01em] text-white">
                      {m.name}
                    </h3>
                    <p className="truncate font-mono text-[10.5px] text-mist-500">{m.id}</p>
                  </div>
                </header>

                <div className="mb-3 flex flex-wrap gap-1.5">
                  <span className="chip text-mist-400">{m.vendor}</span>
                  {m.tags.slice(0, 3).map((t) => (
                    <span key={t} className="chip border-white/8 text-mist-500">
                      {t}
                    </span>
                  ))}
                </div>

                <p className="mb-4 text-[12.5px] leading-relaxed text-mist-400">{m.blurb}</p>

                <dl className="mb-3 grid grid-cols-2 gap-2">
                  <Spec label="Entrée / M" value={m.free ? "0,00 $" : `${m.promptPrice} $`} />
                  <Spec label="Sortie / M" value={m.free ? "0,00 $" : `${m.completionPrice} $`} />
                  <Spec label="Sortie max" value={formatTokens(m.maxOutput)} />
                  <Spec label="Latence réf." value={`~${m.refLatencyMs} ms`} />
                </dl>

                <div className="mb-4">
                  <div className="mb-1 flex items-baseline justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-mist-500">
                    <span>contexte</span>
                    <span className="text-mist-300">{formatTokens(m.contextWindow)} tok</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/7">
                    <div
                      className="h-full rounded-full transition-[width] duration-1000"
                      style={{ width: `${ctxPct}%`, background: `linear-gradient(90deg, ${m.color}55, ${m.color})` }}
                    />
                  </div>
                </div>

                <div className="mt-auto flex items-center gap-2">
                  <span
                    className={`chip flex items-center gap-1.5 ${
                      m.free
                        ? "border-mint/30 text-mint"
                        : hasKey
                          ? "border-sky-brand/35 text-sky-brand"
                          : "border-amber-brand/40 bg-amber-brand/10 text-amber-soft"
                    }`}
                  >
                    {m.free ? (
                      <>
                        <StatusDot tone="mint" /> quota partagé
                      </>
                    ) : hasKey ? (
                      <>
                        <IconShield className="h-3 w-3" /> clé serveur
                      </>
                    ) : (
                      <>
                        <IconKey className="h-3 w-3" /> BYOK requis
                      </>
                    )}
                  </span>
                  <span className="chip text-mist-600">{m.channelLabel}</span>
                  <div className="ml-auto flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openInChat(m)}
                      className="btn-ghost rounded-lg p-2 text-mist-300 transition hover:text-amber-brand"
                      title="Ouvrir dans le chat"
                    >
                      <IconSend className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openInCompare(m)}
                      className="btn-ghost rounded-lg p-2 text-mist-300 transition hover:text-mint"
                      title="Ajouter au comparateur"
                    >
                      <IconCompare className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            </Reveal>
          );
        })}
      </div>

      {!filtered.length ? (
        <div className="panel grid place-items-center rounded-2xl px-6 py-16 text-center">
          <p className="font-display text-[18px] font-semibold text-white">Aucun modèle ne correspond</p>
          <p className="mt-2 text-[13px] text-mist-400">
            Élargissez la recherche ou réinitialisez les filtres de fournisseur.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setVendors([]);
              setOnly("all");
            }}
            className="btn-ghost mt-4 rounded-xl px-4 py-2 text-[12.5px] text-mist-200"
          >
            Réinitialiser les filtres
          </button>
        </div>
      ) : null}

      <Reveal delay={120}>
        <section className="panel mt-8 rounded-2xl p-5">
          <h2 className="mb-4 font-display text-[17px] font-semibold text-white">
            Grille tarifaire & routage
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left">
              <thead>
                <tr className="border-b border-white/10 font-mono text-[10px] uppercase tracking-[0.14em] text-mist-500">
                  <th className="py-2 pr-3 font-medium">Modèle</th>
                  <th className="py-2 pr-3 font-medium">Canal</th>
                  <th className="py-2 pr-3 font-medium">Entrée $/M</th>
                  <th className="py-2 pr-3 font-medium">Sortie $/M</th>
                  <th className="py-2 pr-3 font-medium">Contexte</th>
                  <th className="py-2 pr-3 font-medium">Sortie max</th>
                  <th className="py-2 font-medium">Coût / 1k req. (500→800 tok)</th>
                </tr>
              </thead>
              <tbody>
                {models.map((m) => {
                  const per1k = ((500 * m.promptPrice + 800 * m.completionPrice) / 1_000_000) * 1000;
                  return (
                    <tr key={m.id} className="border-b border-white/5 text-[12.5px] transition hover:bg-white/3">
                      <td className="py-2 pr-3">
                        <span className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full" style={{ background: m.color }} />
                          <span className="text-mist-100">{m.name}</span>
                        </span>
                      </td>
                      <td className="py-2 pr-3 font-mono text-[11px] text-mist-500">{m.channelLabel}</td>
                      <td className="py-2 pr-3 font-mono text-[11.5px] text-mist-300">{m.promptPrice.toFixed(2).replace(".", ",")}</td>
                      <td className="py-2 pr-3 font-mono text-[11.5px] text-mist-300">{m.completionPrice.toFixed(2).replace(".", ",")}</td>
                      <td className="py-2 pr-3 font-mono text-[11.5px] text-mist-400">{formatTokens(m.contextWindow)}</td>
                      <td className="py-2 pr-3 font-mono text-[11.5px] text-mist-400">{formatTokens(m.maxOutput)}</td>
                      <td className="py-2 font-mono text-[11.5px]">
                        {per1k === 0 ? (
                          <span className="text-mint">0,00 $</span>
                        ) : (
                          <span className="text-clay">{per1k.toFixed(2).replace(".", ",")} $</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Note
              icon={<IconShield className="h-4 w-4 text-mint" />}
              title="Quota protégé"
              text={`${config.globalFreeDay} appels gratuits / jour au global, ${config.perIpMinute} / min et ${config.perIpDay} / jour par IP.`}
            />
            <Note
              icon={<IconKey className="h-4 w-4 text-amber-brand" />}
              title="BYOK non stocké"
              text="Votre clé vit dans sessionStorage, transite dans l'en-tête d'authentification, puis disparaît. Aucun champ de base ne la contient."
            />
            <Note
              icon={<IconBolt className="h-4 w-4 text-sky-brand" />}
              title="Adaptateurs normalisés"
              text="Un contrat unique (messages, température, max_tokens, usage) masque les différences entre OpenRouter, Anthropic, OpenAI et Mistral."
            />
          </div>
        </section>
      </Reveal>
    </div>
  );
}

function Spec({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-white/7 bg-white/3 px-2.5 py-1.5">
      <dt className="font-mono text-[9px] uppercase tracking-[0.14em] text-mist-500">{label}</dt>
      <dd className="font-mono text-[12px] font-medium text-mist-200">{value}</dd>
    </div>
  );
}

function Note({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="rounded-xl border border-white/8 bg-white/3 p-3">
      <div className="mb-1.5 flex items-center gap-2">
        {icon}
        <p className="text-[12.5px] font-semibold text-mist-100">{title}</p>
      </div>
      <p className="text-[11.5px] leading-relaxed text-mist-400">{text}</p>
    </div>
  );
}
