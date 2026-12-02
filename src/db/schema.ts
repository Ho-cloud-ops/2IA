import {
  bigint,
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * Journal des requêtes LLM.
 * Conformément au cahier des charges (§5.2) : aucune clé API n'est jamais
 * persistée. On ne stocke que des métriques d'usage et un hash d'IP.
 */
export const requestLogs = pgTable(
  "request_logs",
  {
    id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    ipHash: varchar("ip_hash", { length: 64 }).notNull().default("inconnu"),
    clientId: varchar("client_id", { length: 64 }),
    mode: varchar("mode", { length: 16 }).notNull().default("chat"),
    modelId: varchar("model_id", { length: 128 }).notNull(),
    provider: varchar("provider", { length: 32 }).notNull(),
    channel: varchar("channel", { length: 24 }).notNull(),
    status: varchar("status", { length: 24 }).notNull().default("ok"),
    simulated: boolean("simulated").notNull().default(false),
    byok: boolean("byok").notNull().default(false),
    promptTokens: integer("prompt_tokens").notNull().default(0),
    completionTokens: integer("completion_tokens").notNull().default(0),
    totalTokens: integer("total_tokens").notNull().default(0),
    latencyMs: integer("latency_ms").notNull().default(0),
    ttftMs: integer("ttft_ms"),
    /** Coût en micro-dollars (1 USD = 1 000 000 µ$) pour éviter les flottants. */
    costMicros: bigint("cost_micros", { mode: "number" }).notNull().default(0),
    promptChars: integer("prompt_chars").notNull().default(0),
    completionChars: integer("completion_chars").notNull().default(0),
    temperature: integer("temperature_x100"),
    maxTokens: integer("max_tokens"),
    errorText: text("error_text"),
  },
  (table) => [
    index("request_logs_created_at_idx").on(table.createdAt),
    index("request_logs_model_idx").on(table.modelId),
    index("request_logs_ip_idx").on(table.ipHash),
  ],
);

/**
 * Compteurs fenêtrés : rate limiting par IP (Redis-like) et compteur global
 * journalier des modèles gratuits (§5.2). Clé composite du type
 * `rl:ip:<hash>:<fenetre>` ou `quota:free:<YYYY-MM-DD>`.
 */
export const usageCounters = pgTable("usage_counters", {
  key: varchar("key", { length: 160 }).primaryKey(),
  count: integer("count").notNull().default(0),
  windowStart: timestamp("window_start", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** Bibliothèque de prompts réutilisables (§3.2 — V2), sans compte utilisateur. */
export const savedPrompts = pgTable(
  "saved_prompts",
  {
    id: bigint({ mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
    clientId: varchar("client_id", { length: 64 }).notNull(),
    title: varchar("title", { length: 140 }).notNull(),
    content: text("content").notNull(),
    category: varchar("category", { length: 40 }).notNull().default("autre"),
    modelId: varchar("model_id", { length: 128 }),
    uses: integer("uses").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("saved_prompts_client_idx").on(table.clientId)],
);

export type RequestLog = typeof requestLogs.$inferSelect;
export type SavedPrompt = typeof savedPrompts.$inferSelect;
