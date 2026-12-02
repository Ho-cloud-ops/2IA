import { getModel, type Channel } from "@/lib/models";
import { completeOnce, completeStream, ProviderError, resolveKey } from "@/lib/providers";
import { checkRateLimit, clientIp, hashIp, inspectLimits } from "@/lib/ratelimit";
import { logRejection, logRequest } from "@/lib/logging";
import { clampNumber, cleanClientId, jsonError, sanitizeMessages } from "@/lib/api";
import { costMicros } from "@/lib/metrics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

function sse(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

type Body = Record<string, unknown>;

export async function POST(req: Request) {
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return jsonError("Corps de requête JSON invalide.", 400);
  }

  const modelId = typeof body.modelId === "string" ? body.modelId : "";
  const model = getModel(modelId);
  if (!model) return jsonError(`Modèle inconnu : « ${modelId} »`, 404);

  const messages = sanitizeMessages(body.messages);
  if (!messages.length) return jsonError("Aucun message utilisateur à traiter.", 400);

  const temperature = clampNumber(body.temperature, 0, 2, 0.7);
  const maxTokens = clampNumber(body.maxTokens, 64, model.maxOutput, 1024);
  const clientId = cleanClientId(body.clientId);
  const keys = (body.apiKeys ?? {}) as Partial<Record<Channel, string>>;
  const byokKey = keys[model.channel] ?? (typeof body.apiKey === "string" ? body.apiKey : null);

  const ip = clientIp(req.headers);
  const ipHash = await hashIp(ip);
  const verdict = await checkRateLimit({ ipHash, freeModel: model.free, units: 1 });

  if (!verdict.allowed) {
    await logRejection(ipHash, clientId, model, "chat", verdict.reason ?? "limité");
    const limits = await inspectLimits(ipHash).catch(() => null);
    return jsonError(verdict.reason ?? "Requête refusée.", 429, {
      retryAfterSec: verdict.retryAfterSec,
      scope: verdict.scope,
      limits,
    });
  }

  const prompt = messages.filter((m) => m.role === "user").map((m) => m.content).join("\n");
  const { source } = resolveKey(model, byokKey);
  const wantStream = body.stream !== false;

  if (!wantStream) {
    try {
      const outcome = await completeOnce({ model, messages, temperature, maxTokens, byokKey });
      const logId = await logRequest({
        ipHash,
        clientId,
        mode: "chat",
        model,
        outcome,
        status: "ok",
        prompt,
        temperature,
        maxTokens,
      });
      return Response.json({
        modelId: model.id,
        text: outcome.text,
        logId,
        keySource: source,
        metrics: {
          latencyMs: outcome.latencyMs,
          ttftMs: outcome.ttftMs,
          promptTokens: outcome.promptTokens,
          completionTokens: outcome.completionTokens,
          totalTokens: outcome.promptTokens + outcome.completionTokens,
          costMicros: costMicros(model, outcome.promptTokens, outcome.completionTokens),
          simulated: outcome.simulated,
          byok: outcome.byok,
        },
      });
    } catch (err) {
      const message = err instanceof ProviderError ? err.message : String(err);
      const status = err instanceof ProviderError ? err.status : 502;
      await logRequest({
        ipHash,
        clientId,
        mode: "chat",
        model,
        outcome: {
          text: "",
          promptTokens: 0,
          completionTokens: 0,
          latencyMs: 0,
          ttftMs: null,
          simulated: false,
          byok: source === "byok",
        },
        status: "error",
        prompt,
        temperature,
        maxTokens,
        errorText: message,
      });
      return jsonError(message, status >= 500 ? 502 : status);
    }
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(encoder.encode(sse(event, data)));
        } catch {
          /* flux fermé */
        }
      };
      send("meta", {
        modelId: model.id,
        modelName: model.name,
        keySource: source,
        willSimulate: source === "none",
      });

      try {
        const outcome = await completeStream(
          {
            model,
            messages,
            temperature,
            maxTokens,
            byokKey,
            signal: req.signal,
          },
          (delta) => send("delta", { text: delta }),
        );
        const logId = await logRequest({
          ipHash,
          clientId,
          mode: "chat",
          model,
          outcome,
          status: "ok",
          prompt,
          temperature,
          maxTokens,
        });
        send("done", {
          logId,
          metrics: {
            latencyMs: outcome.latencyMs,
            ttftMs: outcome.ttftMs,
            promptTokens: outcome.promptTokens,
            completionTokens: outcome.completionTokens,
            totalTokens: outcome.promptTokens + outcome.completionTokens,
            costMicros: costMicros(model, outcome.promptTokens, outcome.completionTokens),
            simulated: outcome.simulated,
            byok: outcome.byok,
          },
        });
      } catch (err) {
        const message = err instanceof ProviderError ? err.message : String(err);
        await logRequest({
          ipHash,
          clientId,
          mode: "chat",
          model,
          outcome: {
            text: "",
            promptTokens: 0,
            completionTokens: 0,
            latencyMs: 0,
            ttftMs: null,
            simulated: false,
            byok: source === "byok",
          },
          status: "error",
          prompt,
          temperature,
          maxTokens,
          errorText: message,
        });
        send("error", { message });
      } finally {
        try {
          controller.close();
        } catch {
          /* déjà fermé */
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
