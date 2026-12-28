import { beforeEach, describe, expect, it, vi } from "vitest"
import type { VercelRequest, VercelResponse } from "@vercel/node"

const { limitMock, redisMock, store } = vi.hoisted(() => {
  const store = new Map<string, unknown>()
  return {
    store,
    limitMock: vi.fn(),
    redisMock: {
      current: null as null | { set: ReturnType<typeof vi.fn>; get: ReturnType<typeof vi.fn> },
    },
  }
})

vi.mock("../../api/_lib/ratelimit", () => ({ rateLimit: limitMock, clientIp: () => "203.0.113.1" }))
vi.mock("../../api/_lib/redis", () => ({ getRedis: () => redisMock.current }))

import handler from "../../api/bills"

const bill = {
  v: 1,
  currency: "INR",
  people: ["Priya", "Rahul"],
  items: [{ name: "Beer", unitPriceMinor: 100000, isShared: true, quantitiesMilli: [0, 1000] }],
}

async function call(method: string, opts: { body?: unknown; query?: object; origin?: string } = {}) {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    headers: {} as Record<string, string>,
    status(n: number) { this.statusCode = n; return this },
    json(v: unknown) { this.body = v; return this },
    setHeader(k: string, v: string) { this.headers[k.toLowerCase()] = v },
    end() { return this },
  }
  await handler(
    {
      method,
      headers: { origin: opts.origin ?? "https://app.example" },
      body: opts.body,
      query: opts.query ?? {},
    } as unknown as VercelRequest,
    res as unknown as VercelResponse,
  )
  return res
}

beforeEach(() => {
  process.env.ALLOWED_ORIGINS = "https://app.example"
  store.clear()
  limitMock.mockReset().mockResolvedValue({ ok: true, remaining: 5, reset: 0, retryAfterSec: 0 })
  redisMock.current = {
    set: vi.fn(async (k: string, v: unknown) => void store.set(k, v)),
    get: vi.fn(async (k: string) => store.get(k) ?? null),
  }
})

describe("/api/bills", () => {
  it("stores a bill for 90 days and reads it back", async () => {
    const created = await call("POST", { body: { ...bill, extra: "dropped" } })
    expect(created.statusCode).toBe(201)
    const { id } = created.body as { id: string }
    expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(redisMock.current!.set).toHaveBeenCalledWith(`bill:${id}`, bill, { ex: 90 * 24 * 60 * 60 })
    expect(limitMock).toHaveBeenCalledWith("203.0.113.1", "share-bill")

    limitMock.mockClear()
    const read = await call("GET", { query: { id } })
    expect(read.statusCode).toBe(200)
    expect(read.body).toEqual(bill)
    expect(read.headers["cache-control"]).toBe("no-store")
    // A whole table can open the link from one Wi-Fi.
    expect(limitMock).not.toHaveBeenCalled()
  })

  it("gives every bill a different id", async () => {
    const ids = await Promise.all([1, 2, 3].map(async () => ((await call("POST", { body: bill })).body as { id: string }).id))
    expect(new Set(ids).size).toBe(3)
  })

  it.each([
    ["nothing", undefined],
    ["nobody", { ...bill, people: [], items: [] }],
    ["a blank name", { ...bill, people: ["Priya", " "] }],
    ["a long name", { ...bill, people: ["Priya", "x".repeat(121)] }],
    ["a bad currency", { ...bill, currency: "rupees" }],
    ["a fractional price", { ...bill, items: [{ ...bill.items[0], unitPriceMinor: 1.5 }] }],
    ["a missing quantity", { ...bill, items: [{ ...bill.items[0], quantitiesMilli: [1000] }] }],
    ["a negative quantity", { ...bill, items: [{ ...bill.items[0], quantitiesMilli: [-1, 1000] }] }],
    ["too many people", { ...bill, people: Array(201).fill("A"), items: [] }],
  ])("rejects a bill with %s", async (_, body) => {
    expect((await call("POST", { body })).statusCode).toBe(400)
    expect(redisMock.current!.set).not.toHaveBeenCalled()
  })

  it("rejects other origins and rate-limited callers", async () => {
    expect((await call("POST", { body: bill, origin: "https://evil.example" })).statusCode).toBe(403)
    limitMock.mockResolvedValue({ ok: false, remaining: 0, reset: 0, retryAfterSec: 60 })
    const res = await call("POST", { body: bill })
    expect(res.statusCode).toBe(429)
    expect(res.headers["retry-after"]).toBe("60")
  })

  it("answers 404 for unknown, malformed and corrupt bills", async () => {
    expect((await call("GET", { query: { id: "a".repeat(22) } })).statusCode).toBe(404)
    redisMock.current!.get.mockClear()
    expect((await call("GET", { query: { id: "../x" } })).statusCode).toBe(404)
    expect(redisMock.current!.get).not.toHaveBeenCalled()
    store.set(`bill:${"b".repeat(22)}`, { nope: true })
    expect((await call("GET", { query: { id: "b".repeat(22) } })).statusCode).toBe(404)
  })

  it("answers 503 when storage is missing or down", async () => {
    redisMock.current!.set.mockRejectedValue(new Error("down"))
    vi.spyOn(console, "error").mockImplementation(() => {})
    expect((await call("POST", { body: bill })).statusCode).toBe(503)
    redisMock.current = null
    expect((await call("POST", { body: bill })).statusCode).toBe(503)
    expect((await call("GET", { query: { id: "a".repeat(22) } })).statusCode).toBe(503)
  })

  it("rejects other methods", async () => {
    expect((await call("DELETE")).statusCode).toBe(405)
  })
})
