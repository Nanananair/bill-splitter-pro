import type { VercelRequest, VercelResponse } from "@vercel/node"
import { configuredModel } from "./_lib/models.js"

export default function handler(_req: VercelRequest, res: VercelResponse) {
  res.json({
    ok: true,
    model: configuredModel(),
    configured: Boolean(process.env.OPENROUTER_API_KEY),
    rateLimitConfigured: Boolean(
      process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN,
    ),
  })
}
