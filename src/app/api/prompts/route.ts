import { db } from "@/db";
import { savedPrompts } from "@/db/schema";
import { and, desc, eq, sql } from "drizzle-orm";
import { cleanClientId, jsonError } from "@/lib/api";
import { getModel } from "@/lib/models";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Bibliothèque de prompts (§3.2) — rattachée à un identifiant anonyme local. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const clientId = cleanClientId(url.searchParams.get("clientId"));
  if (!clientId) return jsonError("Identifiant client anonyme manquant.", 400);

  const rows = await db
    .select()
    .from(savedPrompts)
    .where(eq(savedPrompts.clientId, clientId))
    .orderBy(desc(savedPrompts.createdAt))
    .limit(200);

  return Response.json({ prompts: rows });
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonError("Corps JSON invalide.", 400);
  }

  const clientId = cleanClientId(body.clientId);
  if (!clientId) return jsonError("Identifiant client anonyme manquant.", 400);

  const content = typeof body.content === "string" ? body.content.trim().slice(0, 8000) : "";
  if (content.length < 3) return jsonError("Le prompt doit contenir au moins 3 caractères.", 400);

  const title =
    typeof body.title === "string" && body.title.trim()
      ? body.title.trim().slice(0, 140)
      : content.slice(0, 60) + (content.length > 60 ? "…" : "");

  const category =
    typeof body.category === "string" && body.category.trim()
      ? body.category.trim().slice(0, 40)
      : "autre";

  const modelId =
    typeof body.modelId === "string" && getModel(body.modelId) ? body.modelId : null;

  const existing = await db
    .select({ id: savedPrompts.id })
    .from(savedPrompts)
    .where(and(eq(savedPrompts.clientId, clientId), eq(savedPrompts.content, content)))
    .limit(1);

  if (existing.length) {
    return Response.json({ prompt: existing[0], duplicate: true }, { status: 200 });
  }

  const [row] = await db
    .insert(savedPrompts)
    .values({ clientId, title, content, category, modelId })
    .returning();

  return Response.json({ prompt: row }, { status: 201 });
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const clientId = cleanClientId(url.searchParams.get("clientId"));
  const id = Number(url.searchParams.get("id"));
  if (!clientId) return jsonError("Identifiant client anonyme manquant.", 400);
  if (!Number.isFinite(id)) return jsonError("Identifiant de prompt invalide.", 400);

  await db
    .delete(savedPrompts)
    .where(and(eq(savedPrompts.id, id), eq(savedPrompts.clientId, clientId)));

  return Response.json({ deleted: id });
}

export async function PATCH(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonError("Corps JSON invalide.", 400);
  }
  const clientId = cleanClientId(body.clientId);
  const id = Number(body.id);
  if (!clientId || !Number.isFinite(id)) return jsonError("Requête invalide.", 400);

  await db
    .update(savedPrompts)
    .set({ uses: sql`${savedPrompts.uses} + 1` })
    .where(and(eq(savedPrompts.id, id), eq(savedPrompts.clientId, clientId)));

  return Response.json({ incremented: id });
}
