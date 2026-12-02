"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useApp, type ModelInfo } from "@/components/app-provider";
import { IconCheck, IconChevron, IconKey, IconSearch } from "@/components/ui/icons";

function priceLabel(model: ModelInfo): string {
  if (model.free) return "gratuit";
  return `${model.promptPrice} / ${model.completionPrice} $·M`;
}

export function ModelRow({
  model,
  selected,
  onSelect,
  disabled = false,
}: {
  model: ModelInfo;
  selected: boolean;
  onSelect: () => void;
  disabled?: boolean;
}) {
  const { apiKeys, channels } = useApp();
  const hasKey = Boolean(apiKeys[model.channel]?.trim()) || channels[model.channel];
  const status = model.free
    ? { label: "quota partagé", tone: "text-mint", dot: "bg-mint" }
    : hasKey
      ? { label: "clé détectée", tone: "text-sky-brand", dot: "bg-sky-brand" }
      : { label: "BYOK requis", tone: "text-amber-brand", dot: "bg-amber-brand" };

  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      className={`group flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition-all duration-200 ${
        selected
          ? "border-amber-brand/45 bg-amber-brand/8"
          : "border-transparent hover:border-white/12 hover:bg-white/4"
      } ${disabled ? "cursor-not-allowed opacity-40" : ""}`}
    >
      <span
        className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full transition-transform duration-300 group-hover:scale-125"
        style={{ background: model.color, boxShadow: `0 0 12px ${model.color}66` }}
      />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-[13.5px] font-semibold text-mist-100">{model.name}</span>
          <span className="text-[11px] text-mist-500">{model.vendor}</span>
          <span className={`ml-auto font-mono text-[10px] uppercase tracking-[0.1em] ${status.tone}`}>
            {status.label}
          </span>
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10.5px] text-mist-500">
          <span>{priceLabel(model)}</span>
          <span>ctx {(model.contextWindow / 1000).toLocaleString("fr-FR")}k</span>
          <span>~{model.refLatencyMs} ms</span>
          <span className={status.dot === "bg-amber-brand" ? "text-amber-brand/70" : ""}>
            {model.tags.slice(0, 3).join(" · ")}
          </span>
        </span>
      </span>
      {selected ? <IconCheck className="mt-1 h-4 w-4 text-amber-brand" /> : null}
    </button>
  );
}

export function ModelPicker({
  value,
  onChange,
  exclude = [],
  disabledIds = [],
  align = "left",
}: {
  value: string;
  onChange: (id: string) => void;
  exclude?: string[];
  disabledIds?: string[];
  align?: "left" | "right";
}) {
  const { models } = useApp();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "free" | "premium">("all");
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const current = models.find((m) => m.id === value);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return models.filter((m) => {
      if (exclude.includes(m.id)) return false;
      if (filter === "free" && !m.free) return false;
      if (filter === "premium" && m.free) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.vendor.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.tags.some((t) => t.includes(q))
      );
    });
  }, [models, query, filter, exclude]);

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="btn-ghost flex items-center gap-2.5 rounded-xl px-3 py-2 text-left"
        aria-expanded={open}
      >
        <span
          className="h-2.5 w-2.5 rounded-full"
          style={{
            background: current?.color ?? "#5c6d67",
            boxShadow: `0 0 10px ${current?.color ?? "#5c6d67"}55`,
          }}
        />
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-semibold text-mist-100">
            {current?.name ?? "Choisir un modèle"}
          </span>
          <span className="block truncate font-mono text-[10px] text-mist-500">
            {current ? `${current.vendor} · ${current.channelLabel}` : "—"}
          </span>
        </span>
        <IconChevron
          className={`ml-1 h-4 w-4 text-mist-400 transition-transform duration-300 ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open ? (
        <div
          className={`anim-pop absolute z-40 mt-2 w-[min(92vw,430px)] overflow-hidden rounded-2xl border border-white/10 bg-ink-900/97 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.95)] backdrop-blur-xl ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          <div className="border-b border-white/8 p-3">
            <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-ink-850 px-2.5 py-2">
              <IconSearch className="h-3.5 w-3.5 text-mist-500" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher un modèle, un fournisseur, une capacité…"
                className="w-full bg-transparent text-[12.5px] text-mist-100 outline-none placeholder:text-mist-600"
              />
            </div>
            <div className="mt-2.5 flex items-center gap-1.5">
              {(
                [
                  { id: "all", label: `Tous (${models.length})` },
                  { id: "free", label: `Gratuits (${models.filter((m) => m.free).length})` },
                  { id: "premium", label: `Premium BYOK (${models.filter((m) => !m.free).length})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] transition ${
                    filter === f.id
                      ? "bg-amber-brand/18 text-amber-soft"
                      : "text-mist-500 hover:bg-white/5 hover:text-mist-200"
                  }`}
                >
                  {f.label}
                </button>
              ))}
              <span className="ml-auto flex items-center gap-1 font-mono text-[9.5px] uppercase tracking-[0.12em] text-mist-600">
                <IconKey className="h-3 w-3" /> non stocké
              </span>
            </div>
          </div>
          <div className="max-h-[min(52vh,420px)] overflow-y-auto p-2">
            {list.length ? (
              list.map((m) => (
                <ModelRow
                  key={m.id}
                  model={m}
                  selected={m.id === value}
                  disabled={disabledIds.includes(m.id)}
                  onSelect={() => {
                    onChange(m.id);
                    setOpen(false);
                  }}
                />
              ))
            ) : (
              <p className="px-3 py-8 text-center text-[12.5px] text-mist-500">
                Aucun modèle ne correspond à « {query} ».
              </p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
