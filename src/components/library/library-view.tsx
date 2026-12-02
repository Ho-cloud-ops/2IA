"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/app-provider";
import { CopyButton, Reveal, SectionHeading } from "@/components/ui/primitives";
import {
  IconBook,
  IconCompare,
  IconPlus,
  IconSearch,
  IconSend,
  IconSpark,
  IconTrash,
} from "@/components/ui/icons";

type Prompt = {
  id: number;
  clientId: string;
  title: string;
  content: string;
  category: string;
  modelId: string | null;
  uses: number;
  createdAt: string;
};

const SEEDS: { title: string; content: string; category: string }[] = [
  {
    title: "Banc de test — raisonnement",
    content:
      "Un train part de A à 8h15 à 90 km/h, un autre part de B (450 km plus loin) à 9h00 à 110 km/h en direction de A. À quelle heure et à quelle distance de A se croisent-ils ? Détaille chaque étape du calcul.",
    category: "raisonnement",
  },
  {
    title: "Banc de test — code",
    content:
      "Implémente en TypeScript un `LRUCache<K,V>` générique sans dépendance, avec `get`, `put`, capacité configurable, complexité O(1), et une suite de tests couvrant l'éviction.",
    category: "code",
  },
  {
    title: "Banc de test — extraction JSON",
    content:
      'Extrais de ce texte un objet JSON strict {"entites":[{"nom","type","date"}]} sans commentaire : "Le 14 mars, le modèle Claude 3.5 a été publié tandis qu\'OpenAI préparait GPT-4o à San Francisco."',
    category: "extraction",
  },
  {
    title: "Banc de test — français soutenu",
    content:
      "Réécris ce paragraphe dans un registre académique, sans en altérer le sens : « On a regardé les résultats et franchement c'est pas mal, mais il faut encore bosser sur la latence avant de mettre ça en prod. »",
    category: "rédaction",
  },
];

export function LibraryView() {
  const { clientId, modelsById, pushToast, setSelectedModelId } = useApp();
  const router = useRouter();
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [form, setForm] = useState({ title: "", content: "", category: "autre" });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!clientId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/prompts?clientId=${encodeURIComponent(clientId)}`, {
        cache: "no-store",
      });
      const json = await res.json();
      setPrompts(json.prompts ?? []);
    } catch {
      pushToast({ kind: "error", title: "Bibliothèque indisponible" });
    } finally {
      setLoading(false);
    }
  }, [clientId, pushToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const categories = useMemo(
    () => Array.from(new Set(prompts.map((p) => p.category))).sort(),
    [prompts],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return prompts.filter((p) => {
      if (category !== "all" && p.category !== category) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [prompts, query, category]);

  const create = useCallback(
    async (payload: { title?: string; content: string; category?: string }) => {
      if (payload.content.trim().length < 3) {
        pushToast({ kind: "error", title: "Prompt trop court" });
        return;
      }
      setSaving(true);
      try {
        const res = await fetch("/api/prompts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ clientId, ...payload }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error ?? "sauvegarde refusée");
        if (json.duplicate) {
          pushToast({ kind: "info", title: "Prompt déjà présent dans la bibliothèque" });
        } else {
          setPrompts((prev) => [json.prompt as Prompt, ...prev]);
          pushToast({ kind: "success", title: "Prompt enregistré" });
        }
        setForm({ title: "", content: "", category: "autre" });
      } catch (err) {
        pushToast({
          kind: "error",
          title: "Enregistrement impossible",
          detail: err instanceof Error ? err.message : undefined,
        });
      } finally {
        setSaving(false);
      }
    },
    [clientId, pushToast],
  );

  const remove = useCallback(
    async (id: number) => {
      const res = await fetch(`/api/prompts?id=${id}&clientId=${encodeURIComponent(clientId)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setPrompts((prev) => prev.filter((p) => p.id !== id));
        pushToast({ kind: "info", title: "Prompt supprimé" });
      } else {
        pushToast({ kind: "error", title: "Suppression impossible" });
      }
    },
    [clientId, pushToast],
  );

  const inject = useCallback(
    async (p: Prompt, target: "/" | "/comparateur") => {
      try {
        localStorage.setItem("2ai:inject-prompt", p.content);
        if (p.modelId && modelsById[p.modelId]) setSelectedModelId(p.modelId);
        await fetch("/api/prompts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ clientId, id: p.id }),
        });
        setPrompts((prev) => prev.map((x) => (x.id === p.id ? { ...x, uses: x.uses + 1 } : x)));
      } catch {
        /* la navigation prime */
      }
      router.push(target);
    },
    [clientId, modelsById, router, setSelectedModelId],
  );

  return (
    <div className="mx-auto max-w-[1200px]">
      <SectionHeading
        eyebrow="Bibliothèque — évolution V2"
        title="Prompts favoris et jeux d'essai réutilisables"
        description="Constituez un jeu de prompts stable : c'est la condition d'une comparaison honnête entre modèles. La bibliothèque est rattachée à un identifiant anonyme local — aucun compte, conformément au périmètre V1."
        actions={
          <span className="chip flex items-center gap-1.5 text-mist-400">
            <IconBook className="h-3 w-3" /> {prompts.length} prompt{prompts.length > 1 ? "s" : ""}
          </span>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <Reveal className="panel rounded-2xl p-4">
            <h2 className="mb-3 flex items-center gap-2 font-display text-[15px] font-semibold text-white">
              <IconPlus className="h-4 w-4 text-amber-brand" /> Nouveau prompt
            </h2>
            <input
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="Titre (optionnel)"
              className="mb-2 w-full rounded-xl border border-white/10 bg-ink-850 px-3 py-2 text-[13px] text-mist-100 outline-none transition focus:border-amber-brand/45"
            />
            <textarea
              value={form.content}
              onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
              rows={7}
              placeholder="Collez ici le prompt à réutiliser…"
              className="w-full resize-none rounded-xl border border-white/10 bg-ink-850 px-3 py-2.5 text-[13px] leading-relaxed text-mist-200 outline-none transition focus:border-amber-brand/45"
            />
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {["raisonnement", "code", "rédaction", "extraction", "autre"].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, category: c }))}
                  className={`chip transition ${
                    form.category === c
                      ? "border-amber-brand/45 bg-amber-brand/12 text-amber-soft"
                      : "text-mist-500 hover:text-mist-200"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void create(form)}
              disabled={saving || form.content.trim().length < 3}
              className="btn-primary mt-3 w-full rounded-xl px-4 py-2.5 text-[13px] disabled:opacity-35"
            >
              {saving ? "Enregistrement…" : "Enregistrer le prompt"}
            </button>
          </Reveal>

          <Reveal delay={80} className="panel rounded-2xl p-4">
            <h2 className="mb-3 flex items-center gap-2 font-display text-[14px] font-semibold text-white">
              <IconSpark className="h-4 w-4 text-mint" /> Jeux d’essai prêts à l’emploi
            </h2>
            <ul className="flex flex-col gap-2">
              {SEEDS.map((s) => (
                <li key={s.title}>
                  <button
                    type="button"
                    onClick={() => void create(s)}
                    className="group w-full rounded-xl border border-white/8 bg-white/3 px-3 py-2.5 text-left transition hover:border-mint/35 hover:bg-mint/6"
                  >
                    <span className="flex items-center gap-2">
                      <span className="text-[12.5px] font-medium text-mist-100">{s.title}</span>
                      <IconPlus className="ml-auto h-3.5 w-3.5 text-mist-600 transition group-hover:text-mint" />
                    </span>
                    <span className="mt-0.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-mist-500">
                      {s.category}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>

        <div className="min-w-0">
          <div className="panel mb-4 flex flex-wrap items-center gap-2 rounded-2xl p-3">
            <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-white/10 bg-ink-850 px-3 py-2">
              <IconSearch className="h-4 w-4 text-mist-500" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher dans la bibliothèque…"
                className="w-full bg-transparent text-[13px] text-mist-100 outline-none placeholder:text-mist-600"
              />
            </div>
            <button
              type="button"
              onClick={() => setCategory("all")}
              className={`chip transition ${category === "all" ? "border-amber-brand/45 bg-amber-brand/12 text-amber-soft" : "text-mist-500 hover:text-mist-200"}`}
            >
              toutes
            </button>
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`chip transition ${category === c ? "border-amber-brand/45 bg-amber-brand/12 text-amber-soft" : "text-mist-500 hover:text-mist-200"}`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {filtered.map((p, i) => (
              <Reveal key={p.id} delay={Math.min(i * 50, 300)}>
                <article className="panel panel-hover flex h-full flex-col rounded-2xl p-4">
                  <header className="mb-2 flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-[14px] font-semibold text-white">{p.title}</h3>
                      <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-mist-500">
                        {p.category} · utilisé {p.uses}× ·{" "}
                        {p.modelId ? modelsById[p.modelId]?.name ?? p.modelId : "tous modèles"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void remove(p.id)}
                      className="rounded-lg p-1.5 text-mist-600 transition hover:bg-rose-brand/12 hover:text-rose-brand"
                      aria-label="Supprimer"
                    >
                      <IconTrash className="h-3.5 w-3.5" />
                    </button>
                  </header>

                  <p className="mb-3 line-clamp-5 flex-1 whitespace-pre-wrap text-[12.5px] leading-relaxed text-mist-300">
                    {p.content}
                  </p>

                  <footer className="flex flex-wrap items-center gap-1.5 border-t border-white/7 pt-3">
                    <button
                      type="button"
                      onClick={() => void inject(p, "/")}
                      className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11.5px]"
                    >
                      <IconSend className="h-3.5 w-3.5" /> Dans le chat
                    </button>
                    <button
                      type="button"
                      onClick={() => void inject(p, "/comparateur")}
                      className="btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11.5px] text-mist-300"
                    >
                      <IconCompare className="h-3.5 w-3.5" /> Comparer
                    </button>
                    <CopyButton value={p.content} label="Copier" />
                  </footer>
                </article>
              </Reveal>
            ))}

            {!filtered.length && !loading ? (
              <div className="panel col-span-full grid place-items-center rounded-2xl px-6 py-16 text-center">
                <div className="mb-4 grid h-12 w-12 place-items-center rounded-2xl border border-amber-brand/25 bg-amber-brand/8">
                  <IconBook className="h-5 w-5 text-amber-brand" />
                </div>
                <h3 className="font-display text-[17px] font-semibold text-white">
                  Bibliothèque vide
                </h3>
                <p className="mt-2 max-w-md text-[13px] leading-relaxed text-mist-400">
                  Enregistrez vos prompts de référence — ou importez un jeu d’essai prêt à l’emploi —
                  pour comparer les modèles sur des entrées strictement identiques.
                </p>
              </div>
            ) : null}

            {loading
              ? Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="panel rounded-2xl p-4">
                    <div className="skeleton mb-2 h-4 w-1/2 rounded" />
                    <div className="skeleton mb-1.5 h-3 w-full rounded" />
                    <div className="skeleton h-3 w-4/5 rounded" />
                  </div>
                ))
              : null}
          </div>
        </div>
      </div>
    </div>
  );
}
