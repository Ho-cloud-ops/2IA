import type { Channel } from "./models";

export type ChatMetrics = {
  latencyMs: number;
  ttftMs: number | null;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costMicros: number;
  simulated: boolean;
  byok: boolean;
};

export type StreamHandlers = {
  onMeta?: (meta: { modelId: string; modelName: string; keySource: string; willSimulate: boolean }) => void;
  onDelta: (text: string) => void;
  onDone: (payload: { logId: number | null; metrics: ChatMetrics }) => void;
  onError: (message: string) => void;
};

export type ChatPayload = {
  modelId: string;
  messages: { role: string; content: string }[];
  temperature: number;
  maxTokens: number;
  apiKeys: Partial<Record<Channel, string>>;
  clientId: string | null;
};

/** Appel streamé du chat : lit le SSE produit par `/api/chat`. */
export async function streamChat(
  payload: ChatPayload,
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify({ ...payload, stream: true }),
    signal,
  });

  if (!response.ok) {
    const text = await safeErrorText(response);
    handlers.onError(text);
    return;
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/event-stream")) {
    const text = await safeErrorText(response);
    handlers.onError(text);
    return;
  }

  const reader = response.body?.getReader();
  if (!reader) {
    handlers.onError("Flux de réponse indisponible.");
    return;
  }

  const decoder = new TextDecoder();
  let buffer = "";

  const handleBlock = (block: string) => {
    let event = "message";
    const dataLines: string[] = [];
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
    }
    if (!dataLines.length) return;
    let data: any;
    try {
      data = JSON.parse(dataLines.join("\n"));
    } catch {
      return;
    }
    if (event === "meta") handlers.onMeta?.(data);
    else if (event === "delta") handlers.onDelta(data.text ?? "");
    else if (event === "done") handlers.onDone(data);
    else if (event === "error") handlers.onError(data.message ?? "Erreur inconnue du fournisseur.");
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";
      for (const block of blocks) if (block.trim()) handleBlock(block);
    }
    if (buffer.trim()) handleBlock(buffer);
  } catch (err) {
    if ((err as Error)?.name === "AbortError") return;
    handlers.onError(String(err));
  }
}

async function safeErrorText(response: Response): Promise<string> {
  try {
    const body = await response.json();
    return body?.error ?? `Erreur ${response.status}`;
  } catch {
    return `Erreur ${response.status}`;
  }
}

export async function apiGet<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`GET ${url} → ${res.status}`);
  return (await res.json()) as T;
}

export async function apiPost<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error ?? `POST ${url} → ${res.status}`);
  return json as T;
}
