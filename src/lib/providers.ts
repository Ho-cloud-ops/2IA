import { CHANNEL_ENV_KEY, type Channel, type ModelDef } from "./models";
import { estimateTokens } from "./metrics";
export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type RunParams = {
  model: ModelDef;
  messages: ChatMessage[];
  temperature: number;
  maxTokens: number;
  /** Clé saisie par l'utilisateur (BYOK) — jamais journalisée ni stockée. */
  byokKey?: string | null;
  signal?: AbortSignal;
};

export type CompletionOutcome = {
  text: string;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
  ttftMs: number | null;
  simulated: boolean;
  byok: boolean;
};

export class ProviderError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = "ProviderError";
    this.status = status;
  }
}

const ENDPOINTS: Record<Channel, string> = {
  openrouter: "https://openrouter.ai/api/v1/chat/completions",
};

const APP_URL = "https://2ai.local";
const APP_TITLE = "2AI - Comparateur de modeles";

/** Résolution de la clé : BYOK d'abord, puis clé serveur partagée, sinon rien. */
export function resolveKey(
  model: ModelDef,
  byokKey?: string | null,
): { key: string | null; source: "byok" | "server" | "none"; byok: boolean } {
  const trimmed = (byokKey ?? "").trim();
  if (trimmed.length > 8) return { key: trimmed, source: "byok", byok: true };
  const serverKey = (process.env[CHANNEL_ENV_KEY[model.channel]] ?? "").trim();
  if (serverKey) return { key: serverKey, source: "server", byok: false };
  return { key: null, source: "none", byok: false };
}

export function serverKeyStatus(): Record<Channel, boolean> {
  const out = {} as Record<Channel, boolean>;
  (Object.keys(CHANNEL_ENV_KEY) as Channel[]).forEach((c) => {
    out[c] = Boolean((process.env[CHANNEL_ENV_KEY[c]] ?? "").trim());
  });
  return out;
}

function timeoutSignal(ms: number, outer?: AbortSignal): AbortSignal {
  const timer = AbortSignal.timeout(ms);
  return outer ? AbortSignal.any([timer, outer]) : timer;
}

/** Découpe un flux SSE en objets `data:` typés. */
async function* sseEvents(
  response: Response,
): AsyncGenerator<{ event?: string; data: string }> {
  const reader = response.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";
      for (const block of blocks) {
        if (!block.trim()) continue;
        let event: string | undefined;
        const dataLines: string[] = [];
        for (const line of block.split(/\r?\n/)) {
          if (line.startsWith("event:")) event = line.slice(6).trim();
          else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
        }
        if (dataLines.length) yield { event, data: dataLines.join("\n") };
      }
    }
  } finally {
    reader.releaseLock();
  }
}

function parseJson(raw: string): any {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function readError(response: Response, channel: Channel): Promise<never> {
  const raw = await response.text().catch(() => "");
  const body = parseJson(raw);
  const message =
    body?.error?.message ??
    body?.message ??
    body?.error ??
    raw.slice(0, 280) ??
    "Erreur inconnue";
  const hint =
    response.status === 401
      ? "Clé API refusée (401). Vérifiez la clé saisie ou la variable d'environnement."
      : response.status === 429
        ? "Quota ou rate limit atteint chez le fournisseur (429)."
        : response.status === 402
          ? "Crédit insuffisant sur le compte fournisseur (402)."
          : "";
  throw new ProviderError(
    `OpenRouter ${response.status} — ${String(message).slice(0, 220)}${hint ? ` ${hint}` : ""}`,
    response.status,
  );
}

function openAiCompatRequest(params: RunParams, stream: boolean) {
  const { model, messages, temperature, maxTokens } = params;
  return {
    url: ENDPOINTS[model.channel],
    headers: {
      "Content-Type": "application/json",
      "HTTP-Referer": APP_URL,
      "X-Title": APP_TITLE,
    },
    body: {
      model: model.id,
      messages,
      temperature,
      max_tokens: maxTokens,
      stream,
      ...(stream ? { stream_options: { include_usage: true } } : {}),
    },
  };
}

function authHeader(model: ModelDef, key: string): Record<string, string> {
  return { Authorization: `Bearer ${key}` };
}

export async function completeOnce(params: RunParams): Promise<CompletionOutcome> {
  const started = performance.now();
  const { key, byok } = resolveKey(params.model, params.byokKey);

  if (!key) {
    throw new ProviderError("Clé API manquante. Veuillez configurer une clé dans les réglages.", 401);
  }

  const req = openAiCompatRequest(params, false);

  const response = await fetch(req.url, {
    method: "POST",
    headers: { ...req.headers, ...authHeader(params.model, key) },
    body: JSON.stringify(req.body),
    signal: timeoutSignal(75_000, params.signal),
    cache: "no-store",
  });

  if (!response.ok) await readError(response, params.model.channel);
  const json: any = await response.json();
  const latencyMs = Math.round(performance.now() - started);

  const text = json.choices?.[0]?.message?.content ?? "";
  return {
    text,
    promptTokens: json.usage?.prompt_tokens ?? estimateTokens(lastUserPrompt(params.messages)),
    completionTokens: json.usage?.completion_tokens ?? estimateTokens(text),
    latencyMs,
    ttftMs: null,
    simulated: false,
    byok,
  };
}

export async function completeStream(
  params: RunParams,
  emit: (delta: string) => void,
): Promise<CompletionOutcome> {
  const started = performance.now();
  let ttft: number | null = null;
  let full = "";
  const { key, byok } = resolveKey(params.model, params.byokKey);
  const prompt = lastUserPrompt(params.messages);

  if (!key) {
    throw new ProviderError("Clé API manquante. Veuillez configurer une clé dans les réglages.", 401);
  }

  const req = openAiCompatRequest(params, true);

  const response = await fetch(req.url, {
    method: "POST",
    headers: {
      ...req.headers,
      ...authHeader(params.model, key),
      Accept: "text/event-stream",
    },
    body: JSON.stringify(req.body),
    signal: timeoutSignal(120_000, params.signal),
    cache: "no-store",
  });

  if (!response.ok) await readError(response, params.model.channel);

  let promptTokens = 0;
  let completionTokens = 0;

  for await (const evt of sseEvents(response)) {
    if (params.signal?.aborted) break;
    if (evt.data === "[DONE]") break;
    const payload = parseJson(evt.data);
    if (!payload) continue;

    if (payload.usage) {
      promptTokens = payload.usage.prompt_tokens ?? promptTokens;
      completionTokens = payload.usage.completion_tokens ?? completionTokens;
    }
    const delta = payload.choices?.[0]?.delta?.content;
    if (typeof delta === "string" && delta.length) {
      if (ttft === null) ttft = Math.round(performance.now() - started);
      full += delta;
      emit(delta);
    }
  }

  return {
    text: full,
    promptTokens: promptTokens || estimateTokens(prompt),
    completionTokens: completionTokens || estimateTokens(full),
    latencyMs: Math.round(performance.now() - started),
    ttftMs: ttft,
    simulated: false,
    byok,
  };
}

export function lastUserPrompt(messages: ChatMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === "user") return messages[i].content;
  }
  return messages.map((m) => m.content).join("\n");
}
