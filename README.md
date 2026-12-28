# Bill Splitter Pro

A small React + TypeScript SPA for splitting restaurant bills fairly, in four steps: snap the receipt, say who was there, mark who skipped what, and share the result with the group. Per-person totals always reconcile to the bill exactly — no floating-point drift.

Deployed as a single Vercel project: a Vite SPA served as static files, plus serverless functions in `api/` on the same origin.

## Features

- **Four steps, one question each.** *Snap the receipt → Who was there? → Anyone skip something? → Share.* Progress dots at the top jump to any step; the current step is saved, so reopening the app lands where you left off. Phones and laptops get the same single column.
- **Everyone by default.** Every scanned or typed item starts split evenly among everyone, including people added later. You only mark exceptions: open an item and tap anyone who didn't have it. Items nobody is on are flagged `Unassigned` so their money can't quietly go missing.
- **Uneven amounts.** *Not equal amounts?* on an item gives each person a number of shares of its price — "Kingfisher ×4, ₹1,000" with Rahul on 2 and two others on 1 splits ₹500 / ₹250 / ₹250. The line's price never changes. *Split equally again* resets it.
- **Share the whole bill in one go.** *Share with group* sends one message with the total and everyone's amount. Tap a person to see their items, or share their own PNG card / copy their text.
- **Links to see your own bill.** Shared messages end with a link to a view-only copy of the bill: tap your name to see what you had. Nothing to install, and links expire after 90 days.
- **Receipt scanning.** Take or choose a photo; line items + currency are extracted via [OpenRouter](https://openrouter.ai) (default model: `google/gemini-3.5-flash-lite`) and go straight onto the bill. Fix names and prices, remove lines or add items (negative price = discount) on the items step. You don't need to add people first.
- **Multi-currency.** Detected from the receipt and changeable on the items step. Amounts are formatted with `Intl.NumberFormat` and stored as integer minor units (paise/cents) — per-person sums always equal the displayed grand total.
- **Installable (PWA).** Web manifest, icons, and a Workbox service worker: install to the home screen and keep splitting with no connection. Only receipt scanning and shared links need the network.
- **Persistence.** People, items, currency and the current step are saved to `localStorage`. *New bill*, theme and install live in the menu.

## Tech stack

- **Frontend:** React 18, Vite, TypeScript (strict), Tailwind CSS, shadcn-style components on Radix primitives, Zustand (with `persist` middleware) for state.
- **API:** Vercel serverless functions in `api/`. `parse-receipt` calls OpenRouter via the `openai` SDK, gated by an Origin allowlist, per-IP rate limiting (Upstash Redis), and a server-side payload-size cap.
- **Tests:** Vitest + React Testing Library. Lint via ESLint flat config.

## Project layout

```
api/
  parse-receipt.ts      POST: hardened receipt OCR
  bills.ts              POST: save a shared bill; GET: read it back
  health.ts             GET:  reports model + configured-flags
  _lib/cors.ts          Origin allowlist + preflight
  _lib/ratelimit.ts     Upstash sliding-window limiter
  _lib/redis.ts         the one Upstash client
  _lib/sharedBill.ts    stored bill format + validation (also used by the client)
src/
  components/flow/      the four steps, step navigation, app menu
  components/shared/    the view-only page behind a shared link
  components/ui/        shadcn-style primitives
  store/                Zustand store + selectors (totals, per-person breakdown)
  lib/                  money math, currency, quantities, share text + card, fetch helpers
  main.tsx, App.tsx
public/                 PWA icons (generated — see `npm run icons`)
scripts/
  generate-icons.mjs    draws the app icon; no image dependencies
test/                   Vitest specs (money, store, flow store, each step, share, XSS, API)
index.html              Vite entry
vercel.json             framework=vite, SPA rewrite to index.html
```

## Running locally

The receipt-scan feature needs the API functions, which `vercel dev` runs alongside the Vite dev server.

```bash
npm install
npm install -g vercel             # one-time
vercel link                        # link this folder to your Vercel project
vercel env pull .env.local         # pulls OPENROUTER_API_KEY etc. from Vercel
npm run dev                        # vercel dev on http://localhost:3000
```

For frontend-only iteration with no scan endpoint:

```bash
npm run dev:vite
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | `vercel dev` — full stack, including `/api/*` |
| `npm run dev:vite` | Vite alone, no serverless functions |
| `npm run build` | TypeScript project build + Vite production build to `dist/` (emits the manifest and service worker) |
| `npm run icons` | Regenerate `public/` icons from `scripts/generate-icons.mjs` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | ESLint on `src/`, `api/`, `test/` |
| `npm run typecheck` | `tsc --noEmit` across all references |
| `npm test` | Run the Vitest suite once |
| `npm run test:watch` | Vitest in watch mode |

## Environment variables

Copy `.env.local.example` to `.env.local` and fill in:

| Var | Required | Purpose |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | yes (production) | Auth for the OpenRouter chat completions API |
| `OPENROUTER_MODEL` | no | Defaults to `google/gemini-3.5-flash-lite` |
| `PUBLIC_APP_URL` | no | Used in OpenRouter attribution headers |
| `ALLOWED_ORIGINS` | yes (production) | Comma-separated list of origins allowed to call `/api/parse-receipt` and create shared bills |
| `UPSTASH_REDIS_REST_URL` | yes (production) | Upstash REST URL for rate limiting and shared bills |
| `UPSTASH_REDIS_REST_TOKEN` | yes (production) | Upstash REST token |

Without the Upstash vars, shared messages go out without a link. The rate limiter is **fail-open** when the Upstash vars are absent (it logs a warning) — fine for local dev, **not** for production. Set them on Vercel before going live.

## Deploying to Vercel

1. Push to GitHub and import as a project on Vercel.
2. Vercel auto-detects `framework: "vite"` (also pinned in `vercel.json`).
3. In **Project → Settings → Environment Variables**, set the variables in the table above.
4. Deploy. Future `git push`es auto-deploy.

Health check after deploy: `https://<your-deploy>.vercel.app/api/health` → `{ ok: true, configured: true, rateLimitConfigured: true, model: "..." }`.

## How splits stay exact

- Every amount is stored as an integer in the currency's minor units (e.g. paise for INR, cents for USD, yen for JPY).
- Even splits use the **largest-remainder** method: e.g. ₹100.01 split three ways becomes `[₹33.34, ₹33.34, ₹33.33]`. Sum = total, by construction.
- Per-item allocations across people use the same method weighted by quantity (or by shares, for shared items), so the sum of per-person allocations always equals the line total — and therefore the sum of per-person totals always equals the grand total. There is no floating-point drift.

## Sharing

**The whole bill:** *Share with group* builds one message (`buildGroupText` in `src/lib/share.ts`) — the bill total, then one line per person — and opens the share sheet with it, or copies it where there is none.

**One person:** `selectBreakdown` (`src/store/selectors.ts`) derives each person's lines — item, quantity, and their share — from the same `selectTotals` the UI renders, so the shared summary can never disagree with the screen.

`src/lib/shareCard.ts` draws that into a PNG with the canvas 2D API (no DOM-rasterising dependency); the card is always dark so it looks the same in everyone's chat. `src/lib/share.ts` then degrades through three levels, so no browser is a dead end:

1. `navigator.share({ files: [png] })` — the OS share sheet, with WhatsApp in it. Needs a secure context and a user gesture.
2. `navigator.share({ text })` — text only, where file sharing isn't supported.
3. `navigator.clipboard.writeText(text)` (then a hidden-textarea `execCommand` fallback) with a toast.

**Links:** tapping a share button saves a snapshot of the bill (names, items, who had what) through `POST /api/bills` and adds `/b/<id>` to the message; `?p=2` opens it on the second person. Nothing is saved before that tap. `src/lib/billLink.ts` reuses the link while the bill is unchanged, waits at most 4 seconds, and shares without a link if saving fails. Browsers only allow sharing shortly after a tap, so a slow save may ask for one more. The shared page runs the same selectors as the Share step, so the amounts match.

Snapshots live in Upstash Redis for 90 days under a random 128-bit id. Anyone with the link can read the whole bill. Creating is origin-checked, validated and limited to 20 per hour per IP; reading is not rate-limited, because a whole table may share one address.

A dismissed share sheet raises `AbortError` and is treated as a no-op, not an error.

## PWA

`vite-plugin-pwa` (`generateSW`) emits `manifest.webmanifest` and a Workbox service worker that precaches the built shell. `navigateFallbackDenylist` excludes `/api/`, so an offline receipt scan fails honestly instead of being answered with `index.html`. The menu's install button uses `beforeinstallprompt` where it exists and points iOS Safari users at Share → *Add to Home Screen*.

Icons are generated by `scripts/generate-icons.mjs`, which rasterises the mark and encodes PNGs using only Node's `zlib` — no ImageMagick, sharp, or canvas dependency. Edit the constants at the top of that file and run `npm run icons` to change the icon.

## Security model for `/api/parse-receipt`

Three guards in order, each early-returns:

1. **Origin allowlist.** Requests with an `Origin` not in `ALLOWED_ORIGINS` get `403`. Same-origin POSTs (no `Origin` header) are allowed only when `NODE_ENV !== "production"` or the request host matches an allowed origin's host.
2. **Per-IP rate limit.** Upstash sliding window (20 req/hr by default). Returns `429` with `Retry-After` and `X-RateLimit-Remaining` headers when the budget is exhausted.
3. **Body-size cap.** Outer Vercel `bodyParser` limits the request to 5 MB. Inside the handler we additionally require a `data:image/{jpeg,png,webp};base64,...` prefix and reject base64 strings longer than ~3.4 MB binary equivalent with `413`.

## Migrations

Saved bills are upgraded by the Zustand `persist` migration (now `version: 3`), and every per-person total stays the same:

- **v0/v1 → v2** (legacy single-file build): rupee floats become integer minor units, decimal quantities become milli-fixed-point, and people stored as plain strings get fresh ids.
- **v2 → v3:** shared items' 0/1 flags become share weights in milli (1 share = 1000), so uneven splits can live on the same item. Not-shared quantity items from older bills keep working as before.

## License

MIT.
