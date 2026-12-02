import { db } from "@/db";
import { sql } from "drizzle-orm";
import { MODELS } from "@/lib/models";
import { serverKeyStatus } from "@/lib/providers";
import { LIMITS } from "@/lib/ratelimit";
import { requestLogs } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.execute(sql`select 1`);
    const [row] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(requestLogs);
    const channels = serverKeyStatus();
    return Response.json({
      ok: true,
      service: "2ai",
      version: "1.0.0",
      phase: "1 — local",
      database: "postgresql/drizzle",
      models: MODELS.length,
      freeModels: MODELS.filter((m) => m.free).length,
      premiumModels: MODELS.filter((m) => !m.free).length,
      serverKeys: channels,
      rateLimits: LIMITS,
      loggedRequests: row?.total ?? 0,
      time: new Date().toISOString(),
    });
  } catch {
    return Response.json({ ok: false, service: "2ai" }, { status: 500 });
  }
}
