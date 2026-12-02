import { db } from "@/db";
import { requestLogs } from "@/db/schema";
import { costMicros } from "./metrics";
import type { ModelDef } from "./models";
import type { CompletionOutcome } from "./providers";

export type LogEntry = {
  ipHash: string;
  clientId: string | null;
  mode: "chat" | "compare";
  model: ModelDef;
  outcome: CompletionOutcome;
  status: "ok" | "error" | "rate_limited";
  prompt: string;
  temperature: number;
  maxTokens: number;
  errorText?: string | null;
};

/** Écriture du journal de métriques — jamais bloquante pour l'utilisateur. */
export async function logRequest(entry: LogEntry): Promise<number | null> {
  try {
    const cost = costMicros(
      entry.model,
      entry.outcome.promptTokens,
      entry.outcome.completionTokens,
    );
    const rows = await db
      .insert(requestLogs)
      .values({
        ipHash: entry.ipHash,
        clientId: entry.clientId,
        mode: entry.mode,
        modelId: entry.model.id,
        provider: entry.model.vendor,
        channel: entry.model.channel,
        status: entry.status,
        simulated: entry.outcome.simulated,
        byok: entry.outcome.byok,
        promptTokens: entry.outcome.promptTokens,
        completionTokens: entry.outcome.completionTokens,
        totalTokens: entry.outcome.promptTokens + entry.outcome.completionTokens,
        latencyMs: entry.outcome.latencyMs,
        ttftMs: entry.outcome.ttftMs,
        costMicros: cost,
        promptChars: entry.prompt.length,
        completionChars: entry.outcome.text.length,
        temperature: Math.round(entry.temperature * 100),
        maxTokens: entry.maxTokens,
        errorText: entry.errorText ?? null,
      })
      .returning({ id: requestLogs.id });
    return rows[0]?.id ?? null;
  } catch {
    return null;
  }
}

/** Trace d'un refus (rate limit / quota) sans métriques de génération. */
export async function logRejection(
  ipHash: string,
  clientId: string | null,
  model: ModelDef,
  mode: "chat" | "compare",
  reason: string,
): Promise<void> {
  try {
    await db.insert(requestLogs).values({
      ipHash,
      clientId,
      mode,
      modelId: model.id,
      provider: model.vendor,
      channel: model.channel,
      status: "rate_limited",
      errorText: reason.slice(0, 300),
    });
  } catch {
    /* non bloquant */
  }
}
