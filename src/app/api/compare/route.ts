import { getModel, MODELS, type Channel } from "@/lib/models";
import { completeOnce, ProviderError } from "@/lib/providers";
import { checkRateLimit, clientIp, hashIp } from "@/lib/ratelimit";
import { logRejection, logRequest } from "@/lib/logging";
import { clampNumber, cleanClientId, jsonError, sanitizeMessages } from "@/lib/api";
import { costMicros } from "@/lib/metrics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const MAX_PARALLEL = 4;

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonError("Corps de requête JSON invalide.", 400);
  }

  const requested = Array.isArray(body.modelIds) ? (body.modelIds as unknown[]) : [];
  const modelIds = Array.from(
    new Set(
      requested
        .filter((v): v is string => typeof v === "string")
        .map((v) => v.trim())
        .filter(Boolean),
    ),
  ).slice(0, MAX_PARALLEL);

  if (modelIds.length < 2) {
    return jsonError("Le comparateur nécessite au moins 2 modèles.", 400);
  }

  const models = modelIds
    .map((id) => getModel(id))
    .filter((m): m is NonNullable<typeof m> => Boolean(m));

  if (models.length < 2) {
    return jsonError("Au moins 2 modèles valides sont requis pour comparer.", 400);
  }

  const messages = sanitizeMessages(body.messages);
  if (!messages.length) return jsonError("Aucun prompt à comparer.", 400);

  const temperature = clampNumber(body.temperature, 0, 2, 0.7);
  const clientId = cleanClientId(body.clientId);
  const keys = (body.apiKeys ?? {}) as Partial<Record<Channel, string>>;
  const prompt = messages.filter((m) => m.role === "user").map((m) => m.content).join("\n");

  const ip = clientIp(req.headers);
  const ipHash = await hashIp(ip);
  const usesFree = models.some((m) => m.free);

  const verdict = await checkRateLimit({
    ipHash,
    freeModel: usesFree,
    units: models.length,
  });

  if (!verdict.allowed) {
    for (const m of models) {
      await logRejection(ipHash, clientId, m, "compare", verdict.reason ?? "limité");
    }
    return jsonError(verdict.reason ?? "Requête refusée.", 429, {
      retryAfterSec: verdict.retryAfterSec,
      scope: verdict.scope,
    });
  }

  const started = performance.now();
  const settled = await Promise.allSettled(
    models.map(async (model) => {
      const maxTokens = clampNumber(
        (body.maxTokens as Record<string, unknown>)?.[model.id] ?? body.maxTokens,
        64,
        model.maxOutput,
        1024,
      );
      const byokKey = keys[model.channel] ?? null;
      try {
        const outcome = await completeOnce({ model, messages, temperature, maxTokens, byokKey });
        const logId = await logRequest({
          ipHash,
          clientId,
          mode: "compare",
          model,
          outcome,
          status: "ok",
          prompt,
          temperature,
          maxTokens,
        });
        return {
          modelId: model.id,
          modelName: model.name,
          vendor: model.vendor,
          ok: true as const,
          logId,
          text: outcome.text,
          metrics: {
            latencyMs: outcome.latencyMs,
            promptTokens: outcome.promptTokens,
            completionTokens: outcome.completionTokens,
            totalTokens: outcome.promptTokens + outcome.completionTokens,
            costMicros: costMicros(model, outcome.promptTokens, outcome.completionTokens),
            simulated: outcome.simulated,
            byok: outcome.byok,
            charsPerSecond:
              outcome.latencyMs > 0 ? (outcome.text.length / outcome.latencyMs) * 1000 : 0,
          },
        };
      } catch (err) {
        const message = err instanceof ProviderError ? err.message : String(err);
        await logRequest({
          ipHash,
          clientId,
          mode: "compare",
          model,
          outcome: {
            text: "",
            promptTokens: 0,
            completionTokens: 0,
            latencyMs: 0,
            ttftMs: null,
            simulated: false,
            byok: false,
          },
          status: "error",
          prompt,
          temperature,
          maxTokens,
          errorText: message,
        });
        return { modelId: model.id, modelName: model.name, vendor: model.vendor, ok: false as const, error: message };
      }
    }),
  );

  const results = settled.map((s) =>
    s.status === "fulfilled"
      ? s.value
      : { modelId: "inconnu", modelName: "inconnu", vendor: "-", ok: false as const, error: String(s.reason) },
  );

  const ok = results.filter((r) => r.ok && "metrics" in r) as Array<{
    modelId: string;
    metrics: { latencyMs: number; costMicros: number; totalTokens: number };
  }>;

  const ranking = {
    fastest: ok.slice().sort((a, b) => a.metrics.latencyMs - b.metrics.latencyMs)[0]?.modelId ?? null,
    cheapest: ok.slice().sort((a, b) => a.metrics.costMicros - b.metrics.costMicros)[0]?.modelId ?? null,
    longest: ok.slice().sort((a, b) => b.metrics.totalTokens - a.metrics.totalTokens)[0]?.modelId ?? null,
  };

  return Response.json({
    elapsedMs: Math.round(performance.now() - started),
    promptChars: prompt.length,
    temperature,
    results,
    ranking,
    availableModels: MODELS.length,
  });
}
