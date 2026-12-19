type Response = {
  url(): string
  status(): number
  headers(): Record<string, string>
  request(): { resourceType(): string; timing(): { startTime: number; responseStart: number } }
}
// Positive lists only. Never store request URLs, bodies, headers or exception strings.
const routes = new Set([
  "/",
  "/system/bootstrap/home",
  "/system/bootstrap/console",
  "/system/home",
  "/system/session",
  "/system/settings/ui.home",
  "/system/settings/ui.console",
  "/system/telemetry/health",
  "/system/telemetry/errors",
  "/system/telemetry/infrastructure",
  "/system/telemetry/database",
  "/system/telemetry/storage",
  "/auth/session",
  "/auth/bootstrap",
  "/auth/login",
  "/auth/authorize",
  "/auth/callback",
  "/tide/settings",
  "/tide/me/preferences",
  "/tide/auth/session",
  "/tide/accounts",
  "/tide/accounts/overview"
])
export function record(response: Response, start: number) {
  const req = response.request()
  const { pathname } = new URL(response.url())
  const h = response.headers()
  const time = req.timing()
  const row: Record<string, number | string> & { status: number; route: string } = {
    kind: req.resourceType(),
    route: routes.has(pathname) ? pathname : "other",
    status: response.status(),
    at: Math.round(time.startTime - start),
    ttfb: Math.round(time.responseStart)
  }
  const release = h["x-asset-release"]
  if (release && /^[a-f0-9]{24}$/.test(release)) {
    row.release = release
    row.encoding = h["content-encoding"] === "gzip" ? "gzip" : "identity"
    row.cache = h["cache-control"]?.includes("immutable") ?
      "immutable" :
      h["cache-control"]?.includes("no-store")
      ? "private"
      : "validate"
  }
  const edge = Number(h["x-edge-ms"])
  if (Number.isFinite(edge)) row.edge = edge
  for (const [, key, ms] of (h["server-timing"] ?? "").matchAll(
    /(?:^|, )(admit|grant|pool|sql|encode|server);dur=(\d+(?:\.\d+)?)/g
  )) row[key] = Number(ms)
  const id = h["x-bench"]
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)) row.id = id
  return row
}
/** Deterministic PRNG (mulberry32) so a recorded seed reproduces scenario order and bootstrap intervals. */
export function generator(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffle<A>(items: ReadonlyArray<A>, random: () => number) {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const swap = copy[i]
    copy[i] = copy[j]
    copy[j] = swap
  }
  return copy
}

// Nearest rank over sorted values. Failures are Infinity, so a rank that lands on one has no bound.
const rank = (sorted: ReadonlyArray<number>, q: number) => sorted[Math.ceil(sorted.length * q) - 1]
const bounded = (t: number) => Number.isFinite(t) ? t : null

const resamples = 1000

// Percentile bootstrap: resample with replacement and take the 2.5% and 97.5% ranks of the resampled percentile.
function interval(times: ReadonlyArray<number>, q: number, random: () => number) {
  const estimates = Array.from({ length: resamples }, () => {
    const sample = Array.from({ length: times.length }, () => times[Math.floor(random() * times.length)])
    return rank(sample.sort((a, b) => a - b), q)
  }).sort((a, b) => a - b)
  return [bounded(rank(estimates, .025)), bounded(rank(estimates, .975))]
}

/**
 * Nearest-rank p50 and p90 with bootstrap 95% intervals. p95 is reported only from 100 samples, because below that it
 * is one of the few worst values.
 */
export function summary(rows: ReadonlyArray<{ ok: boolean; action?: number }>, seed: number) {
  const times = rows.map((r) => r.ok ? r.action ?? Infinity : Infinity).sort((a, b) => a - b)
  const random = generator(seed)
  return {
    count: times.length,
    failed: rows.filter((r) => !r.ok).length,
    p50: bounded(rank(times, .5)),
    p90: bounded(rank(times, .9)),
    p95: times.length >= 100 ? bounded(rank(times, .95)) : null,
    ci: { p50: interval(times, .5, random), p90: interval(times, .9, random) }
  }
}
