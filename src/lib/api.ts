import type { ChatMessage } from "./providers";

export type ChatRequestBody = {
  modelId: string;
  messages: ChatMessage[];
  temperature: number;
  maxTokens: number;
  apiKey?: string | null;
  clientId?: string | null;
  mode?: "chat" | "compare";
};

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function sanitizeMessages(raw: unknown, maxMessages = 40): ChatMessage[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(-maxMessages)
    .filter((m): m is Record<string, unknown> => Boolean(m) && typeof m === "object")
    .map((m) => ({
      role: (["system", "user", "assistant"] as const).includes(m.role as any)
        ? (m.role as ChatMessage["role"])
        : "user",
      content: typeof m.content === "string" ? m.content.slice(0, 32_000) : "",
    }))
    .filter((m) => m.content.length > 0);
}

export function cleanClientId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  return v.length >= 8 ? v : null;
}

export function jsonError(message: string, status: number, extra?: Record<string, unknown>) {
  return Response.json({ error: message, ...extra }, { status });
}

export function readHeaderList(req: Request, name: string): string | null {
  return req.headers.get(name);
}
