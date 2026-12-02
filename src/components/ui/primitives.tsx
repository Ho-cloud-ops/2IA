"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { renderMarkdown } from "@/lib/markdown";
import { useApp } from "@/components/app-provider";
import { IconAlert, IconCheck, IconCopy, IconX } from "./icons";

/* ————————————————————————————— Révélation au scroll ————————————————————— */

export function Reveal({
  children,
  delay = 0,
  className = "",
  as: Tag = "div",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
  as?: any;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      const raf = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(raf);
    }
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setVisible(true);
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -40px 0px" },
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, []);

  return (
    <Tag
      ref={ref as any}
      className={`reveal ${visible ? "is-visible" : ""} ${className}`}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </Tag>
  );
}

/* ————————————————————————————— Compteur animé ——————————————————————————— */

export function CountUp({
  value,
  decimals = 0,
  duration = 900,
  prefix = "",
  suffix = "",
}: {
  value: number;
  decimals?: number;
  duration?: number;
  prefix?: string;
  suffix?: string;
}) {
  const [display, setDisplay] = useState(0);
  const fromRef = useRef(0);

  useEffect(() => {
    const from = fromRef.current;
    const delta = value - from;
    if (Math.abs(delta) < 0.0001) {
      fromRef.current = value;
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + delta * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
      else fromRef.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  const formatted = display.toLocaleString("fr-FR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return (
    <span className="tabular-nums">
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

/* ————————————————————————————————— Jauge ——————————————————————————————— */

export function Gauge({
  value,
  max,
  label,
  size = 76,
  tone = "#e8a33d",
  caption,
}: {
  value: number;
  max: number;
  label: string;
  size?: number;
  tone?: string;
  caption?: string;
}) {
  const pct = max > 0 ? Math.min(1, value / max) : 0;
  const radius = (size - 10) / 2;
  const circumference = 2 * Math.PI * radius;
  const danger = pct > 0.85;
  const warn = pct > 0.6;
  const color = danger ? "#ff6b57" : warn ? "#f2c14e" : tone;

  return (
    <div className="flex items-center gap-3">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.09)"
            strokeWidth={5}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={5}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - pct)}
            style={{ transition: "stroke-dashoffset 900ms cubic-bezier(0.22,1,0.36,1), stroke 300ms" }}
          />
        </svg>
        <div className="absolute inset-0 grid place-items-center">
          <span className="font-mono text-[13px] font-semibold" style={{ color }}>
            {Math.round(pct * 100)}%
          </span>
        </div>
      </div>
      <div className="min-w-0">
        <p className="text-[11px] uppercase tracking-[0.14em] text-mist-400">{label}</p>
        <p className="font-mono text-sm text-mist-100">
          {value.toLocaleString("fr-FR")} / {max.toLocaleString("fr-FR")}
        </p>
        {caption ? <p className="mt-0.5 text-[11px] text-mist-500">{caption}</p> : null}
      </div>
    </div>
  );
}

/* ———————————————————————————— Courbe temporelle ————————————————————————— */

export type SeriesPoint = { label: string; value: number; secondary?: number };

const CHART_PAD = { top: 12, right: 8, bottom: 20, left: 8 } as const;

export function AreaChart({
  data,
  height = 132,
  color = "#6fe3b1",
  valueFormat = (n: number) => `${n}`,
  emptyLabel = "Aucune donnée sur la période",
}: {
  data: SeriesPoint[];
  height?: number;
  color?: string;
  valueFormat?: (n: number) => string;
  emptyLabel?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const width = 640;
  const pad = CHART_PAD;

  const { linePath, areaPath, points, max } = useMemo(() => {
    const max = Math.max(1, ...data.map((d) => d.value));
    const innerW = width - CHART_PAD.left - CHART_PAD.right;
    const innerH = height - CHART_PAD.top - CHART_PAD.bottom;
    const pts = data.map((d, i) => ({
      x: CHART_PAD.left + (data.length === 1 ? innerW / 2 : (i / (data.length - 1)) * innerW),
      y: CHART_PAD.top + innerH - (d.value / max) * innerH,
      ...d,
    }));
    const line = pts
      .map((p, i) => {
        if (i === 0) return `M ${p.x} ${p.y}`;
        const prev = pts[i - 1]!;
        const cx = (prev.x + p.x) / 2;
        return `C ${cx} ${prev.y} ${cx} ${p.y} ${p.x} ${p.y}`;
      })
      .join(" ");
    const area = pts.length
      ? `${line} L ${pts[pts.length - 1]!.x} ${CHART_PAD.top + innerH} L ${pts[0]!.x} ${CHART_PAD.top + innerH} Z`
      : "";
    return { linePath: line, areaPath: area, points: pts, max };
  }, [data, height]);

  if (!data.length) {
    return (
      <div
        className="grid place-items-center rounded-xl border border-dashed border-white/10 text-xs text-mist-500"
        style={{ height }}
      >
        {emptyLabel}
      </div>
    );
  }

  const gid = `grad-${color.replace("#", "")}`;

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full"
        style={{ height }}
        preserveAspectRatio="none"
        onMouseLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.36" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((t) => (
          <line
            key={t}
            x1={pad.left}
            x2={width - pad.right}
            y1={pad.top + (height - pad.top - pad.bottom) * t}
            y2={pad.top + (height - pad.top - pad.bottom) * t}
            stroke="rgba(255,255,255,0.055)"
            strokeWidth={1}
          />
        ))}
        <path d={areaPath} fill={`url(#${gid})`} />
        <path
          d={linePath}
          fill="none"
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
          className="draw-path"
          style={{ ["--dash" as any]: 2400 }}
          vectorEffect="non-scaling-stroke"
        />
        {points.map((p, i) => (
          <g key={p.label + i}>
            <rect
              x={p.x - 8}
              y={0}
              width={16}
              height={height}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
            />
            <circle
              cx={p.x}
              cy={p.y}
              r={hover === i ? 4.5 : 2}
              fill={hover === i ? color : "rgba(255,255,255,0.35)"}
              style={{ transition: "r 140ms ease, fill 140ms ease" }}
            />
          </g>
        ))}
      </svg>
      {hover !== null && points[hover] ? (
        <div
          className="pointer-events-none absolute -translate-x-1/2 rounded-lg border border-white/12 bg-ink-850/95 px-2.5 py-1.5 text-[11px] shadow-xl"
          style={{
            left: `${(points[hover]!.x / width) * 100}%`,
            top: 0,
          }}
        >
          <p className="font-mono text-mist-400">{points[hover]!.label}</p>
          <p className="font-semibold" style={{ color }}>
            {valueFormat(points[hover]!.value)}
          </p>
        </div>
      ) : null}
      <div className="mt-1 flex justify-between font-mono text-[10px] text-mist-500">
        <span>max {valueFormat(max)}</span>
        <span>{data.length} points</span>
      </div>
    </div>
  );
}

/* ————————————————————————————————— Barres ——————————————————————————————— */

export function BarRow({
  label,
  sublabel,
  value,
  max,
  color = "#e8a33d",
  display,
}: {
  label: string;
  sublabel?: string;
  value: number;
  max: number;
  color?: string;
  display: string;
}) {
  const pct = max > 0 ? Math.max(2, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className="group">
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-medium text-mist-100">{label}</p>
          {sublabel ? <p className="truncate text-[11px] text-mist-500">{sublabel}</p> : null}
        </div>
        <p className="font-mono text-[12px] tabular-nums text-mist-300">{display}</p>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/6">
        <div
          className="h-full rounded-full transition-[width] duration-700 ease-out group-hover:brightness-125"
          style={{
            width: `${pct}%`,
            background: `linear-gradient(90deg, ${color}66, ${color})`,
          }}
        />
      </div>
    </div>
  );
}

/* ——————————————————————————————— Markdown ——————————————————————————————— */

export function Markdown({ text, streaming = false }: { text: string; streaming?: boolean }) {
  const html = useMemo(() => renderMarkdown(text), [text]);
  return (
    <div
      className={`prose-chat text-[14.5px] leading-[1.72] text-mist-200 ${streaming ? "anim-caret" : ""}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

/* ————————————————————————————— Bouton copier ————————————————————————————— */

export function CopyButton({
  value,
  label = "Copier",
  className = "",
}: {
  value: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
        } catch {
          const ta = document.createElement("textarea");
          ta.value = value;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        }
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      }}
      className={`btn-ghost inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium text-mist-300 hover:text-mist-100 ${className}`}
    >
      {copied ? <IconCheck className="h-3.5 w-3.5 text-mint" /> : <IconCopy className="h-3.5 w-3.5" />}
      {copied ? "Copié" : label}
    </button>
  );
}

/* —————————————————————————————— Bandeaux ———————————————————————————————— */

export function SectionHeading({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        {eyebrow ? (
          <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.22em] text-amber-brand">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="font-display text-[clamp(1.7rem,3.4vw,2.5rem)] font-bold leading-[1.05] tracking-[-0.02em] text-white">
          {title}
        </h1>
        {description ? (
          <p className="mt-2.5 text-[14.5px] leading-relaxed text-mist-400">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function Callout({
  tone = "info",
  title,
  children,
}: {
  tone?: "info" | "warn" | "danger" | "success";
  title: string;
  children?: ReactNode;
}) {
  const tones: Record<string, string> = {
    info: "border-sky-brand/25 bg-sky-brand/8 text-sky-brand",
    warn: "border-amber-brand/30 bg-amber-brand/8 text-amber-brand",
    danger: "border-rose-brand/30 bg-rose-brand/8 text-rose-brand",
    success: "border-mint/30 bg-mint/8 text-mint",
  };
  return (
    <div className={`flex gap-3 rounded-xl border px-4 py-3 ${tones[tone]}`}>
      <IconAlert className="mt-0.5 h-4 w-4" />
      <div className="min-w-0 text-[13px] leading-relaxed">
        <p className="font-semibold">{title}</p>
        {children ? <div className="mt-1 text-mist-300">{children}</div> : null}
      </div>
    </div>
  );
}

/* —————————————————————————————— Notifications ————————————————————————————— */

export function Toasts() {
  const { toasts, dismissToast } = useApp();
  if (!toasts.length) return null;
  const tones: Record<string, string> = {
    info: "border-white/12 bg-ink-800",
    success: "border-mint/35 bg-ink-800",
    error: "border-rose-brand/40 bg-ink-800",
  };
  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-[min(92vw,360px)] flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`anim-pop pointer-events-auto rounded-xl border px-4 py-3 shadow-2xl ${tones[t.kind]}`}
        >
          <div className="flex items-start gap-3">
            <span
              className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                t.kind === "error" ? "bg-rose-brand" : t.kind === "success" ? "bg-mint" : "bg-amber-brand"
              }`}
            />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-mist-100">{t.title}</p>
              {t.detail ? <p className="mt-0.5 text-[12px] leading-snug text-mist-400">{t.detail}</p> : null}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="text-mist-500 transition hover:text-mist-100"
              aria-label="Fermer"
            >
              <IconX className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ————————————————————————————— Divers UI ——————————————————————————————— */

export function StatusDot({ tone = "mint" }: { tone?: "mint" | "amber" | "rose" | "mist" }) {
  const colors: Record<string, string> = {
    mint: "bg-mint",
    amber: "bg-amber-brand",
    rose: "bg-rose-brand",
    mist: "bg-mist-500",
  };
  return <span className={`inline-block h-1.5 w-1.5 rounded-full ${colors[tone]}`} />;
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton rounded-md ${className}`} />;
}
