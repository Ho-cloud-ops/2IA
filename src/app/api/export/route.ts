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

function csvCell(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value);
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const format = (url.searchParams.get("format") ?? "json").toLowerCase();
  const range = url.searchParams.get("range") ?? "7d";
  const ms = RANGES[range] ?? RANGES["7d"];
  const since = new Date(Date.now() - ms);
  const modelFilter = url.searchParams.get("model");

  const conditions = [gte(requestLogs.createdAt, since)];
  if (modelFilter && getModel(modelFilter)) {
    conditions.push(eq(requestLogs.modelId, modelFilter));
  }

  const rows = await db
    .select()
    .from(requestLogs)
    .where(and(...conditions))
    .orderBy(desc(requestLogs.createdAt))
    .limit(2000);

  if (format === "csv") {
    const header = [
      "horodatage",
      "mode",
      "modele",
      "fournisseur",
      "canal",
      "statut",
      "simule",
      "byok",
      "latence_ms",
      "ttft_ms",
      "tokens_entree",
      "tokens_sortie",
      "tokens_total",
      "cout_usd",
      "temperature",
      "max_tokens",
      "caracteres_prompt",
      "caracteres_reponse",
      "erreur",
    ];
    const lines = rows.map((r) =>
      [
        new Date(r.createdAt).toISOString(),
        r.mode,
        r.modelId,
        r.provider,
        r.channel,
        r.status,
        r.simulated ? "oui" : "non",
        r.byok ? "oui" : "non",
        r.latencyMs,
        r.ttftMs ?? "",
        r.promptTokens,
        r.completionTokens,
        r.totalTokens,
        (r.costMicros / 1_000_000).toFixed(6),
        r.temperature === null ? "" : (r.temperature / 100).toFixed(2),
        r.maxTokens ?? "",
        r.promptChars,
        r.completionChars,
        r.errorText ?? "",
      ]
        .map(csvCell)
        .join(";"),
    );
    const csv = `\uFEFF${header.join(";")}\n${lines.join("\n")}\n`;
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="2ai-resultats-${range}.csv"`,
      },
    });
  }

  const payload = rows.map((r) => ({
    id: r.id,
    createdAt: r.createdAt,
    mode: r.mode,
    modelId: r.modelId,
    modelName: getModel(r.modelId)?.name ?? r.modelId,
    provider: r.provider,
    channel: r.channel,
    status: r.status,
    simulated: r.simulated,
    byok: r.byok,
    metrics: {
      latencyMs: r.latencyMs,
      ttftMs: r.ttftMs,
      promptTokens: r.promptTokens,
      completionTokens: r.completionTokens,
      totalTokens: r.totalTokens,
      costMicros: r.costMicros,
    },
    settings: {
      temperature: r.temperature === null ? null : r.temperature / 100,
      maxTokens: r.maxTokens,
    },
    promptChars: r.promptChars,
    completionChars: r.completionChars,
    error: r.errorText,
  }));

  if (format === "json-download") {
    return new Response(JSON.stringify(payload, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="2ai-resultats-${range}.json"`,
      },
    });
  }

  return Response.json({ range, count: payload.length, logs: payload });
}
