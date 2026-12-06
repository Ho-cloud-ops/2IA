import { CHANNEL_ENV_KEY, CHANNEL_LABEL, type Channel, type ModelDef } from "./models";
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

function freellmapiEndpoint(): string {
  const base = (process.env.FREELLMAPI_BASE_URL ?? "http://127.0.0.1:31415/v1").trim().replace(/\/+$/, "");
  return base.endsWith("/chat/completions") ? base : `${base}/chat/completions`;
}

function endpointFor(channel: Channel): string {
  if (channel === "freellmapi") return freellmapiEndpoint();
  return "https://openrouter.ai/api/v1/chat/completions";
}

/** Correspondance optionnelle si une clé `freellmapi-…` est utilisée avec un ID OpenRouter. */
const FREELLMAPI_ALIASES: Record<string, string> = {
  "meta-llama/llama-3.3-70b-instruct": "llama-3.3-70b",
  "google/gemini-2.0-flash-exp:free": "gemini-flash",
  "google/gemini-2.5-flash-lite:free": "gemini-3.5-flash-lite",
  "mistralai/mistral-small-3.2-24b-instruct:free": "mistral-small-3.2-24b",
  "mistralai/mistral-large": "mistral-large-4",
  "anthropic/claude-3.5-sonnet": "claude-sonnet-4-5",
  "anthropic/claude-3.5-haiku": "claude-haiku-4-5",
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
  const label = CHANNEL_LABEL[channel];
  throw new ProviderError(
    `${label} ${response.status} — ${String(message).slice(0, 220)}${hint ? ` ${hint}` : ""}`,
    response.status,
  );
}

function openAiCompatRequest(params: RunParams, stream: boolean, key: string) {
  const { model, messages, temperature, maxTokens } = params;
  const useFreellmapi = model.channel === "freellmapi" || key.startsWith("freellmapi-");
  const effectiveChannel: Channel = useFreellmapi ? "freellmapi" : model.channel;
  const effectiveModelId =
    useFreellmapi && model.channel !== "freellmapi"
      ? (FREELLMAPI_ALIASES[model.id] ?? "auto")
      : model.id;

  return {
    channel: effectiveChannel,
    url: endpointFor(effectiveChannel),
    headers: {
      "Content-Type": "application/json",
      ...(effectiveChannel === "openrouter"
        ? { "HTTP-Referer": APP_URL, "X-Title": APP_TITLE }
        : {}),
    },
    body: {
      model: effectiveModelId,
      messages,
      temperature,
      max_tokens: maxTokens,
      stream,
      ...(stream ? { stream_options: { include_usage: true } } : {}),
    },
  };
}

function wrapFetchError(err: unknown, channel: Channel): never {
  if (err instanceof ProviderError) throw err;
  const msg = err instanceof Error ? err.message : String(err);
  if (channel === "freellmapi") {
    throw new ProviderError(
      `Impossible de joindre FreeLLMAPI (${freellmapiEndpoint()}). Vérifiez que l'application FreeLLMAPI est démarrée (${msg}).`,
      502,
    );
  }
  throw new ProviderError(`${CHANNEL_LABEL[channel]} inaccessible : ${msg}`, 502);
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

  const req = openAiCompatRequest(params, false, key);

  let response: Response;
  try {
    response = await fetch(req.url, {
      method: "POST",
      headers: { ...req.headers, ...authHeader(params.model, key) },
      body: JSON.stringify(req.body),
      signal: timeoutSignal(75_000, params.signal),
      cache: "no-store",
    });
  } catch (err) {
    wrapFetchError(err, req.channel);
  }

  if (!response.ok) await readError(response, req.channel);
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

  const req = openAiCompatRequest(params, true, key);

  let response: Response;
  try {
    response = await fetch(req.url, {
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
  } catch (err) {
    wrapFetchError(err, req.channel);
  }

  if (!response.ok) await readError(response, req.channel);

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
