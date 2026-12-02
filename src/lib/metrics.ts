import type { ModelDef } from "./models";

/** Estimation de tokens (≈ 3.8 caractères par token pour du texte latin). */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  const cjk = (text.match(/[\u4e00-\u9fff\u3040-\u30ff]/g) ?? []).length;
  const rest = text.length - cjk;
  return Math.max(1, Math.round(rest / 3.8 + cjk / 1.5));
}

/**
 * Coût en micro-dollars. Le prix du catalogue est exprimé en $ / million de
 * tokens, donc `tokens × prix` donne directement des micro-dollars.
 */
export function costMicros(
  model: ModelDef,
  promptTokens: number,
  completionTokens: number,
): number {
  if (model.free) return 0;
  return Math.round(
    promptTokens * model.promptPrice + completionTokens * model.completionPrice,
  );
}

export function microsToUsd(micros: number): number {
  return micros / 1_000_000;
}

export function formatUsd(micros: number): string {
  const usd = microsToUsd(micros);
  if (usd === 0) return "0,00 $";
  if (usd < 0.0001) return `${usd.toExponential(1).replace(".", ",")} $`;
  if (usd < 0.01) return `${usd.toFixed(5).replace(".", ",")} $`;
  return `${usd.toFixed(4).replace(".", ",")} $`;
}

export function formatMs(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2).replace(".", ",")} s`;
}

export function formatTokens(n: number): string {
  return n.toLocaleString("fr-FR");
}

export function tokensPerSecond(tokens: number, ms: number): number {
  if (ms <= 0 || tokens <= 0) return 0;
  return (tokens / ms) * 1000;
}

export function relativeTime(date: string | Date): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const diff = Date.now() - d.getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const j = Math.round(h / 24);
  return `il y a ${j} j`;
}
