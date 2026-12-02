import { db } from "@/db";
import { requestLogs } from "@/db/schema";
import { and, desc, eq, gte } from "drizzle-orm";
import { getModel } from "@/lib/models";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RANGES: Record<string, number> = {
  "24h": 24 * 3600 * 1000,
  "7d": 7 * 24 * 3600 * 1000,
  "30d": 30 * 24 * 3600 * 1000,
  all: 10 * 365 * 24 * 3600 * 1000,
};

/** Journal détaillé des requêtes (sans contenu de prompt : métriques seules). */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const range = url.searchParams.get("range") ?? "24h";
  const limit = Math.min(200, Math.max(10, Number(url.searchParams.get("limit") ?? 40) || 40));
  const ms = RANGES[range] ?? RANGES["24h"];
  const since = new Date(Date.now() - ms);
  const modelFilter = url.searchParams.get("model");

  const conditions = [gte(requestLogs.createdAt, since)];
  if (modelFilter && getModel(modelFilter)) conditions.push(eq(requestLogs.modelId, modelFilter));

  const rows = await db
    .select()
    .from(requestLogs)
    .where(and(...conditions))
    .orderBy(desc(requestLogs.createdAt))
    .limit(limit);

  const filtered = rows;

  return Response.json({
    range,
    count: filtered.length,
    logs: filtered.map((r) => ({
      id: r.id,
      createdAt: r.createdAt,
      mode: r.mode,
      modelId: r.modelId,
      modelName: getModel(r.modelId)?.name ?? r.modelId,
      vendor: getModel(r.modelId)?.vendor ?? r.provider,
      provider: r.provider,
      channel: r.channel,
      status: r.status,
      simulated: r.simulated,
      byok: r.byok,
      latencyMs: r.latencyMs,
      ttftMs: r.ttftMs,
      promptTokens: r.promptTokens,
      completionTokens: r.completionTokens,
      totalTokens: r.totalTokens,
      costMicros: r.costMicros,
      temperature: r.temperature === null ? null : r.temperature / 100,
      maxTokens: r.maxTokens,
      promptChars: r.promptChars,
      completionChars: r.completionChars,
      error: r.errorText,
    })),
  });
}
