import { Redis } from "@upstash/redis"

let cached: Redis | null | undefined

/** The app's one Upstash client, or null when it isn't configured. */
export function getRedis(): Redis | null {
  if (cached !== undefined) return cached
  const url = process.env.UPSTASH_REDIS_REST_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN
  cached = url && token ? new Redis({ url, token }) : null
  return cached
}
