import { db } from "@/db";
import { usageCounters } from "@/db/schema";
import { sql } from "drizzle-orm";

/**
 * Rate limiting et quota global (§5.2 du cahier des charges).
 *
 * Redis/Upstash n'est pas disponible dans cet environnement : la même
 * sémantique (compteurs fenêtrés, incrément atomique) est implémentée sur
 * PostgreSQL avec un UPSERT `ON CONFLICT DO UPDATE`. Le contrat reste
 * inchangé, seul le backend de stockage diffère.
 */

export const LIMITS = {
  /** Requêtes par IP et par minute. */
  perIpMinute: Number(process.env.RATE_LIMIT_IP_MINUTE ?? 20),
  /** Requêtes par IP et par jour. */
  perIpDay: Number(process.env.RATE_LIMIT_IP_DAY ?? 240),
  /** Quota global journalier partagé sur les modèles gratuits. */
  globalFreeDay: Number(process.env.FREE_GLOBAL_DAILY_QUOTA ?? 600),
};

export type Verdict = {
  allowed: boolean;
  reason?: string;
  retryAfterSec?: number;
  remaining: number;
  limit: number;
  scope: "minute" | "day" | "global";
};

export function clientIp(headers: Headers): string {
  const fwd = headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  return (
    headers.get("x-real-ip") ??
    headers.get("cf-connecting-ip") ??
    headers.get("x-vercel-forwarded-for") ??
    "local"
  );
}

export async function hashIp(ip: string): Promise<string> {
  const { createHash } = await import("node:crypto");
  return createHash("sha256").update(`2ai:${ip}`).digest("hex").slice(0, 32);
}

function dayKey(d = new Date()) {
  return d.toISOString().slice(0, 10);
}

function minuteKey(d = new Date()) {
  return d.toISOString().slice(0, 16);
}

/** Incrément atomique (`INSERT … ON CONFLICT DO UPDATE`), équivalent d'un INCR Redis. */
async function bump(key: string, units = 1): Promise<number> {
  const result = await db
    .insert(usageCounters)
    .values({ key, count: units, windowStart: new Date() })
    .onConflictDoUpdate({
      target: usageCounters.key,
      set: {
        count: sql`${usageCounters.count} + ${units}`,
        updatedAt: new Date(),
      },
    })
    .returning({ count: usageCounters.count });
  return result[0]?.count ?? units;
}

async function peek(key: string): Promise<number> {
  const row = await db
    .select({ count: usageCounters.count })
    .from(usageCounters)
    .where(sql`${usageCounters.key} = ${key}`)
    .limit(1);
  return row[0]?.count ?? 0;
}

/** Vérifie (sans consommer) l'état des limites pour une IP. */
export async function inspectLimits(ipHash: string) {
  const minute = await peek(`rl:ip:${ipHash}:${minuteKey()}`);
  const day = await peek(`rl:ip:${ipHash}:${dayKey()}`);
  const globalFree = await peek(`quota:free:${dayKey()}`);
  return {
    minute: { used: minute, limit: LIMITS.perIpMinute },
    day: { used: day, limit: LIMITS.perIpDay },
    globalFree: { used: globalFree, limit: LIMITS.globalFreeDay },
  };
}

export type CheckParams = {
  ipHash: string;
  /** true si la requête cible un modèle gratuit (consomme le quota global). */
  freeModel: boolean;
  /** nombre de modèles appelés (le comparateur en consomme plusieurs). */
  units?: number;
};

/**
 * Contrôle d'admission « incrémenter puis comparer » : la valeur retournée par
 * l'UPSERT atomique est immédiatement comparée au plafond. Deux requêtes
 * parallèles ne peuvent donc pas toutes deux passer sous la limite (contrairement
 * à une lecture suivie d'une écriture). En cas d'incident PostgreSQL, on laisse
 * passer (dégradation douce) plutôt que de couper le service.
 */
export async function checkRateLimit({
  ipHash,
  freeModel,
  units = 1,
}: CheckParams): Promise<Verdict> {
  try {
    const minuteUsed = await bump(`rl:ip:${ipHash}:${minuteKey()}`, units);
    if (minuteUsed > LIMITS.perIpMinute) {
      return {
        allowed: false,
        reason: `Trop de requêtes : ${LIMITS.perIpMinute} par minute et par adresse IP. Patientez quelques secondes.`,
        retryAfterSec: 30,
        remaining: 0,
        limit: LIMITS.perIpMinute,
        scope: "minute",
      };
    }

    const dayUsed = await bump(`rl:ip:${ipHash}:${dayKey()}`, units);
    if (dayUsed > LIMITS.perIpDay) {
      return {
        allowed: false,
        reason: `Limite journalière atteinte pour votre adresse IP (${LIMITS.perIpDay} requêtes).`,
        retryAfterSec: secondsUntilMidnight(),
        remaining: 0,
        limit: LIMITS.perIpDay,
        scope: "day",
      };
    }

    if (freeModel) {
      const globalUsed = await bump(`quota:free:${dayKey()}`, units);
      if (globalUsed > LIMITS.globalFreeDay) {
        return {
          allowed: false,
          reason:
            "Quota global journalier des modèles gratuits atteint. Réessayez demain ou utilisez un modèle premium avec votre propre clé (BYOK).",
          retryAfterSec: secondsUntilMidnight(),
          remaining: 0,
          limit: LIMITS.globalFreeDay,
          scope: "global",
        };
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, LIMITS.perIpMinute - minuteUsed),
      limit: LIMITS.perIpMinute,
      scope: "minute",
    };
  } catch {
    return { allowed: true, remaining: -1, limit: -1, scope: "minute" };
  }
}

function secondsUntilMidnight(): number {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setUTCHours(24, 0, 0, 0);
  return Math.max(60, Math.round((midnight.getTime() - now.getTime()) / 1000));
}

/** Purge des compteurs expirés (housekeeping, appelé par /api/stats). */
export async function pruneCounters() {
  try {
    await db.delete(usageCounters).where(
      sql`${usageCounters.windowStart} < now() - interval '3 days'`,
    );
  } catch {
    /* non bloquant */
  }
}
