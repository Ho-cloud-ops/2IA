import { MODELS, CHANNEL_LABEL } from "@/lib/models";
import { serverKeyStatus } from "@/lib/providers";
import { clientIp, hashIp, inspectLimits, LIMITS } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const ip = clientIp(req.headers);
  const ipHash = await hashIp(ip);
  const channels = serverKeyStatus();
  const limits = await inspectLimits(ipHash).catch(() => null);

  const models = MODELS.map((m) => ({
    ...m,
    channelLabel: CHANNEL_LABEL[m.channel],
    serverKey: channels[m.channel],
    /** Disponible immédiatement : modèle gratuit ou clé serveur présente. */
    ready: m.free || channels[m.channel],
    requiresByok: !m.free && !channels[m.channel],
  }));

  return Response.json({
    models,
    channels,
    limits,
    config: {
      perIpMinute: LIMITS.perIpMinute,
      perIpDay: LIMITS.perIpDay,
      globalFreeDay: LIMITS.globalFreeDay,
      maxParallelCompare: 4,
    },
  });
}
