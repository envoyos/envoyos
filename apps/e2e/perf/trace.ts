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
export function summary(rows: ReadonlyArray<{ ok: boolean; action?: number }>) {
  const times = rows.map((r) => r.ok ? r.action ?? Infinity : Infinity).sort((a, b) => a - b)
  const percentile = (q: number) => {
    const t = times[Math.ceil(times.length * q) - 1]
    return Number.isFinite(t) ? t : null
  }
  return { count: times.length, failed: rows.filter((r) => !r.ok).length, p50: percentile(.5), p95: percentile(.95) }
}
