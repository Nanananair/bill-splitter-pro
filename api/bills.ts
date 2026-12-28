import { randomBytes } from "node:crypto"
import type { VercelRequest, VercelResponse } from "@vercel/node"
import { applyCors } from "./_lib/cors.js"
import { clientIp, rateLimit } from "./_lib/ratelimit.js"
import { getRedis } from "./_lib/redis.js"
import { isBillId, parseSharedBill } from "./_lib/sharedBill.js"

const TTL_SECONDS = 90 * 24 * 60 * 60
const MAX_JSON_CHARS = 500_000

const keyFor = (id: string) => `bill:${id}`

/** POST a bill to get a link id; GET ?id= to read it back. Bills never change. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method === "GET") await read(req, res)
    else await create(req, res)
  } catch (err) {
    console.error("[bills]", err instanceof Error ? err.message : err)
    res.status(503).json({ error: "Shared bills are unavailable right now." })
  }
}

async function create(req: VercelRequest, res: VercelResponse) {
  if (!applyCors(req, res)) return
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST")
    res.status(405).json({ error: "Method not allowed" })
    return
  }
  const redis = getRedis()
  if (!redis) {
    res.status(503).json({ error: "Shared bills are not configured." })
    return
  }
  const limit = await rateLimit(clientIp(req), "share-bill")
  if (!limit.ok) {
    res.setHeader("Retry-After", String(limit.retryAfterSec))
    res.status(429).json({ error: "Too many requests. Please try again later." })
    return
  }
  const bill = parseSharedBill(req.body)
  if (!bill) {
    res.status(400).json({ error: "That isn't a valid bill." })
    return
  }
  if (JSON.stringify(bill).length > MAX_JSON_CHARS) {
    res.status(413).json({ error: "This bill is too large to share as a link." })
    return
  }
  const id = randomBytes(16).toString("base64url")
  await redis.set(keyFor(id), bill, { ex: TTL_SECONDS })
  res.status(201).json({ id })
}

// No origin check or rate limit: the unguessable id is the key, and a whole
// table may open the link from one address. Other sites can't read the reply,
// as it carries no CORS headers.
async function read(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store")
  const notFound = () => res.status(404).json({ error: "This bill has expired or doesn't exist." })
  const id = req.query.id
  if (!isBillId(id)) {
    notFound()
    return
  }
  const redis = getRedis()
  if (!redis) {
    res.status(503).json({ error: "Shared bills are not configured." })
    return
  }
  const bill = parseSharedBill(await redis.get(keyFor(id)))
  if (!bill) {
    notFound()
    return
  }
  res.status(200).json(bill)
}
