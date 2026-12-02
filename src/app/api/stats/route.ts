import { db } from "@/db";
import { requestLogs } from "@/db/schema";
import { pruneCounters } from "@/lib/ratelimit";
import { gte } from "drizzle-orm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Row = typeof requestLogs.$inferSelect;

const RANGES: Record<string, number> = {
  "24h": 24 * 3600 * 1000,
  "7d": 7 * 24 * 3600 * 1000,
  "30d": 30 * 24 * 3600 * 1000,
};

function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  const next = sorted[base + 1];
  return next !== undefined ? sorted[base]! + rest * (next - sorted[base]!) : sorted[base]!;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const range = (url.searchParams.get("range") ?? "24h") as keyof typeof RANGES;
  const ms = RANGES[range] ?? RANGES["24h"];
  const since = new Date(Date.now() - ms);

  pruneCounters().catch(() => undefined);

  const rows: Row[] = await db
    .select()
    .from(requestLogs)
    .where(gte(requestLogs.createdAt, since))
    .limit(8000);

  const okRows = rows.filter((r) => r.status === "ok");
  const latencies = okRows.map((r) => r.latencyMs).sort((a, b) => a - b);

  const totals = {
    requests: rows.length,
    succeeded: okRows.length,
    failed: rows.filter((r) => r.status === "error").length,
    rejected: rows.filter((r) => r.status === "rate_limited").length,
    simulated: rows.filter((r) => r.simulated).length,
    byok: rows.filter((r) => r.byok).length,
    promptTokens: okRows.reduce((s, r) => s + r.promptTokens, 0),
    completionTokens: okRows.reduce((s, r) => s + r.completionTokens, 0),
    totalTokens: okRows.reduce((s, r) => s + r.totalTokens, 0),
    costMicros: okRows.reduce((s, r) => s + r.costMicros, 0),
    avgLatencyMs: latencies.length
      ? Math.round(latencies.reduce((s, v) => s + v, 0) / latencies.length)
      : 0,
    p50LatencyMs: Math.round(quantile(latencies, 0.5)),
    p95LatencyMs: Math.round(quantile(latencies, 0.95)),
    compareRuns: rows.filter((r) => r.mode === "compare").length,
  };

  const perModel = new Map<
    string,
    {
      modelId: string;
      provider: string;
      requests: number;
      errors: number;
      avgLatencyMs: number;
      tokens: number;
      costMicros: number;
      simulated: number;
      completionTokens: number;
      latencySumMs: number;
      latencies: number[];
    }
  >();

  for (const r of rows) {
    const entry =
      perModel.get(r.modelId) ??
      {
        modelId: r.modelId,
        provider: r.provider,
        requests: 0,
        errors: 0,
        avgLatencyMs: 0,
        tokens: 0,
        costMicros: 0,
        simulated: 0,
        completionTokens: 0,
        latencySumMs: 0,
        latencies: [] as number[],
      };
    entry.requests += 1;
    if (r.status !== "ok") entry.errors += 1;
    if (r.simulated) entry.simulated += 1;
    entry.tokens += r.totalTokens;
    entry.costMicros += r.costMicros;
    if (r.status === "ok") {
      entry.latencies.push(r.latencyMs);
      entry.completionTokens += r.completionTokens;
      entry.latencySumMs += r.latencyMs;
    }
    perModel.set(r.modelId, entry);
  }

  const models = Array.from(perModel.values())
    .map((e) => ({
      modelId: e.modelId,
      provider: e.provider,
      requests: e.requests,
      errors: e.errors,
      simulated: e.simulated,
      tokens: e.tokens,
      costMicros: e.costMicros,
      avgLatencyMs: e.latencies.length
        ? Math.round(e.latencies.reduce((s, v) => s + v, 0) / e.latencies.length)
        : 0,
      p95LatencyMs: Math.round(quantile([...e.latencies].sort((a, b) => a - b), 0.95)),
      tokensPerSecond:
        e.latencySumMs > 0 && e.completionTokens > 0
          ? Math.round((e.completionTokens / e.latencySumMs) * 1000 * 100) / 100
          : 0,
    }))
    .sort((a, b) => b.requests - a.requests);

  // Séries temporelles : pas d'une heure sur 24 h, d'un jour au-delà.
  const hourly = ms <= RANGES["24h"];
  const buckets = new Map<string, { label: string; requests: number; tokens: number; latency: number[]; costMicros: number }>();
  for (const r of rows) {
    const d = new Date(r.createdAt);
    const key = hourly
      ? `${d.toISOString().slice(0, 13)}:00`
      : d.toISOString().slice(0, 10);
    const bucket = buckets.get(key) ?? { label: key, requests: 0, tokens: 0, latency: [] as number[], costMicros: 0 };
    bucket.requests += 1;
    bucket.tokens += r.totalTokens;
    bucket.costMicros += r.costMicros;
    if (r.status === "ok") bucket.latency.push(r.latencyMs);
    buckets.set(key, bucket);
  }

  const series = Array.from(buckets.values())
    .sort((a, b) => a.label.localeCompare(b.label))
    .map((b) => ({
      label: b.label,
      requests: b.requests,
      tokens: b.tokens,
      costMicros: b.costMicros,
      avgLatencyMs: b.latency.length
        ? Math.round(b.latency.reduce((s, v) => s + v, 0) / b.latency.length)
        : 0,
    }));

  const byProvider = Array.from(
    rows.reduce((acc, r) => {
      acc.set(r.provider, (acc.get(r.provider) ?? 0) + 1);
      return acc;
    }, new Map<string, number>()),
  )
    .map(([provider, count]) => ({ provider, count }))
    .sort((a, b) => b.count - a.count);

  const byStatus = {
    ok: rows.filter((r) => r.status === "ok").length,
    error: rows.filter((r) => r.status === "error").length,
    rate_limited: rows.filter((r) => r.status === "rate_limited").length,
  };

  return Response.json({
    range,
    generatedAt: new Date().toISOString(),
    totals,
    models,
    series,
    byProvider,
    byStatus,
  });
}
