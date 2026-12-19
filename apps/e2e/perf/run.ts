import type { BrowserContext, Locator, Page } from "@playwright/test"
import { execFileSync } from "node:child_process"
import { createHash, randomBytes } from "node:crypto"
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs"
import { setTimeout as pause } from "node:timers/promises"
import { dir, launch, origin, project, seed, sql } from "./fixture.ts"
import { record, summary } from "./trace.ts"

type State = Awaited<ReturnType<BrowserContext["storageState"]>>
type Trial = {
  scenario: string
  round: number
  ok: boolean
  trace: Array<ReturnType<typeof record>>
  overflow: number
  nav?: number
  content?: number
  action?: number
  paint?: number | null
  assets?: { count: number; cached: number; transferred: number }
  outcome?: string
  delayed?: boolean
  failure?: string
  elapsed?: number
}

const [name, rounds = "30", ...requested] = process.argv.slice(2)
if (name === "seed" || name === "session") throw Error("Choose a run name other than seed or session.")
const cases = [
  "cold",
  "warm",
  "reload",
  "home",
  "warmhome",
  "dock",
  "console",
  "share",
  "expired",
  "signedout",
  "denied",
  "delayed",
  "intercepted",
  "mobile",
  "burst"
]
if (
  !name || !/^[a-z0-9-]+$/.test(name) || requested.length > cases.length ||
  new Set(requested).size !== requested.length ||
  !Number.isInteger(+rounds) || +rounds < 1 || +rounds > 100 || requested.some((x) => !cases.includes(x))
) throw Error("Expected run name, rounds (1-100) and optional scenarios")
const interval = Number(process.env.PERF_INTERVAL ?? 0)
if (!Number.isSafeInteger(interval) || interval < 0 || interval > 60000) throw Error("Interval must be 0–60000 ms")
const scenarios = requested.length ? requested : cases
const file = dir + "/" + name
const browser = await launch()
const read = (cmd: string, args: Array<string>) => execFileSync(cmd, args, { encoding: "utf8" }).trim()
const role = (p: Page, type: Parameters<Page["getByRole"]>[0], name: string) =>
  p.getByRole(type, { name, exact: true }).first()
const hash = (s: string | Buffer) => createHash("sha256").update(s).digest("base64url")
function session(state: State, expired: boolean) {
  const copy = structuredClone(state)
  const cookie = copy.cookies.find((c) => c.name === "__Host-installed")
  if (!cookie) throw Error("No Tide session")
  const original = hash(cookie.value)
  cookie.value = randomBytes(32).toString("base64url")
  const added = sql(
    "workspace",
    `with f as (insert into core.session_families(id,digest,kind,subject,verified,expires_at) select gen_random_uuid(),'${
      hash(randomBytes(32))
    }',kind,subject,verified,${
      expired ? 1 : "expires_at"
    } from core.session_families where id=(select family from core.app_sessions where digest='${original}') returning id)
 insert into core.app_sessions(family,digest,host,app) select f.id,'${
   hash(cookie.value)
 }',host,app from f,core.app_sessions where digest='${original}' returning 1`
  )
  if (added !== "1") throw Error("Missing seed session")
  return copy
}
async function trial(scenario: string, state: State, share: string, round: number) {
  const mobile = scenario === "mobile"
  const ctx = await browser.newContext({
    ignoreHTTPSErrors: true,
    ...(["share", "signedout", "denied"].includes(scenario) ? {} : { storageState: state }),
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    isMobile: mobile,
    hasTouch: mobile
  })
  const p = await ctx.newPage()
  const row: Trial = { scenario, round, ok: false, trace: [], overflow: 0 }
  let start = 0
  p.setDefaultTimeout(6000)
  p.on("response", (r) => {
    if (!start) return
    if (row.trace.length >= 256) {
      row.overflow++
      return
    }
    const entry = record(r, start)
    row.trace.push(entry)
    if (entry.release) {
      void r.request().sizes().then((size) => {
        entry.bodyBytes = Math.max(0, size.responseBodySize)
      }, () => {
        entry.bodyBytes = -1
      })
    }
  })
  try {
    const cdp = await ctx.newCDPSession(p)
    if (mobile) {
      await cdp.send("Network.enable")
      await cdp.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 70,
        downloadThroughput: 1250000,
        uploadThroughput: 250000
      })
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 })
    }
    const tide = origin("tide")
    const account = role(p, "heading", "@sample_tide")
    if (["warm", "reload"].includes(scenario)) {
      await p.goto(tide)
      await account.waitFor()
      if (scenario === "warm") await p.goto("about:blank")
      else await cdp.send("Network.setCacheDisabled", { cacheDisabled: true })
    }
    const dock = role(p, "link", "Tide")
    if (scenario === "warmhome") {
      await p.goto(origin("home"))
      await dock.waitFor()
      await p.goto("about:blank")
    }
    if (scenario === "dock") {
      await p.goto(origin("home"))
      await dock.waitFor()
    }
    if (scenario === "delayed" || scenario === "intercepted") {
      await p.route("**/system/telemetry/errors**", async (r) => {
        row.delayed = true
        if (scenario === "delayed") await pause(2000)
        if (!p.isClosed()) await r.continue()
      })
    }
    start = Date.now()
    const navigate = async (app: string) => p.goto(origin(app), { waitUntil: "commit" })
    const mark = (key: "nav" | "content" | "action") => {
      row[key] = Date.now() - start
    }
    const visible = async (locator: Locator, key: "nav" | "content") => {
      await locator.waitFor()
      mark(key)
    }
    if (scenario === "home" || scenario === "warmhome") {
      await navigate("home")
      const open = role(p, "button", "Applications")
      await visible(open, "nav")
      await visible(dock, "content")
      await open.click()
      await p.getByRole("dialog").getByRole("link", { name: "Tide" }).waitFor()
    } else if (["console", "delayed", "intercepted"].includes(scenario)) {
      const diagnostics = scenario === "delayed" || scenario === "intercepted"
        ? p.waitForRequest("**/system/telemetry/errors**")
        : undefined
      await navigate("console")
      const inbox = p.getByRole("link", { name: /^Inbox(?: \d+ unread messages?)?$/ })
      await visible(inbox, "nav")
      await visible(role(p, "region", "System health"), "content")
      if (diagnostics) await diagnostics
      await inbox.click()
      await role(p, "heading", "Inbox").waitFor()
    } else if (scenario === "share" || scenario === "denied") {
      await p.goto(
        origin("share") + "/#" +
          (scenario === "share" ? share : share.slice(0, -1) + (share.endsWith("x") ? "y" : "x")),
        { waitUntil: "commit" }
      )
      const open = role(p, "button", "Open shared item")
      await visible(open, "nav")
      await open.click()
      if (scenario === "share") await visible(p.getByText("Sample item", { exact: true }), "content")
      else {
        await visible(p.getByText(/Couldn’t open this link/), "content")
        if (!row.trace.some((r) => r.status === 401 || r.status === 403)) throw Error()
        row.outcome = "denied"
      }
    } else if (["expired", "signedout"].includes(scenario)) {
      await navigate("tide")
      await visible(role(p, "link", "Sign in with your account"), "content")
      if (!row.trace.some((r) => (r.route === "/auth/bootstrap" || r.route === "/auth/session") && r.status === 401)) {
        throw Error()
      }
      row.outcome = scenario === "expired" ? "expired" : "signed-out"
    } else {
      if (scenario === "dock") await dock.click()
      else if (scenario === "reload") await p.reload({ waitUntil: "commit" })
      else await navigate("tide")
      await visible(role(p, "heading", "Home"), "nav")
      await visible(account, "content")
      await role(p, "link", "0 waiting").click()
      await role(p, "heading", "People").waitFor()
    }
    if (scenario === "delayed" && !row.delayed) throw Error("Missing delay")
    mark("action")
    Object.assign(
      row,
      await p.evaluate((start) => {
        const paint = performance.getEntriesByName("first-contentful-paint")[0]
        const assets = (performance.getEntriesByType("resource") as Array<PerformanceResourceTiming>).filter((r) =>
          new URL(r.name).origin === location.origin && /\.(css|js)$/.test(new URL(r.name).pathname)
        )
        return {
          milestones: Object.fromEntries(["envoyos.frame", "envoyos.navigation", "envoyos.useful"].flatMap((name) => {
            const entry = performance.getEntriesByName(name, "mark")[0]
            return entry ? [[name, Math.round(entry.startTime)]] : []
          })),
          paint: paint ? Math.round(performance.timeOrigin + paint.startTime - start) : null,
          assets: {
            count: assets.length,
            cached: assets.filter((r) => r.transferSize === 0 && r.decodedBodySize > 0).length,
            transferred: assets.reduce((sum, r) => sum + r.transferSize, 0)
          }
        }
      }, start)
    )
    row.ok = true
  } catch (e) {
    row.failure = e instanceof Error && e.name === "TimeoutError" ? "timeout" : "interaction"
    row.elapsed = start ? Date.now() - start : 0
  } finally {
    await ctx.close()
  }
  appendFileSync(file + ".jsonl", JSON.stringify(row) + "\n")
  if (!row.ok) process.stderr.write(JSON.stringify({ scenario, round, failure: row.failure }) + "\n")
  return row
}
try {
  const images = Object.fromEntries(
    ["tide", "gateway-1", "server-1", "edge-1", "postgres-1", "seaweedfs-1"].map(
      (s) => [s, read("docker", ["inspect", "--format", "{{.Image}}", project + "-" + s])]
    )
  )
  writeFileSync(
    file + ".json",
    JSON.stringify(
      {
        images,
        browser: browser.version(),
        revision: read("git", ["rev-parse", "HEAD"]),
        docker: read("docker", ["info", "--format", "{{.NCPU}} {{.MemTotal}}"]),
        scenarios,
        rounds: +rounds,
        intervalMs: interval,
        profiles: {
          desktop: [1440, 900],
          mobile: [390, 844],
          mobileCpu: 4,
          mobileLatency: 70,
          mobileDownload: 1250000,
          mobileUpload: 250000
        },
        seed: "one-owner-one-account-v1",
        limits: { coreCpu: 2, coreMiB: 1024, tideCpu: 1, tideMiB: 512 },
        timing: read("docker", [
          "inspect",
          "--format",
          "{{range .Config.Env}}{{if eq . \"NODE_OPTIONS=--import=/timing.mjs\"}}on{{end}}{{end}}",
          project + "-tide"
        ]) === "on",
        outage: readFileSync(dir + "/env", "utf8").includes("TELEMETRY_PROVIDER=grafana"),
        restart: process.env.PERF_RESTART === "1",
        region: "local",
        date: new Date().toISOString()
      },
      null,
      2
    ),
    { flag: "wx" }
  )
  if (!existsSync(dir + "/seed.json")) await seed(browser)
  const { state, share }: { state: State; share: string } = JSON.parse(readFileSync(dir + "/seed.json", "utf8"))
  const expired = session(state, true)
  const begin = Date.now()
  const results: Array<Pick<Trial, "scenario" | "action" | "ok">> = []
  for (let n = 1; n <= +rounds; n++) {
    await pause(Math.max(0, begin + (n - 1) * interval - Date.now()))
    const owner = process.env.PERF_RESTART === "1" ? state : session(state, false)
    const sessions = scenarios.includes("burst")
      ? [owner, ...Array.from({ length: 3 }, () => session(state, false))]
      : []
    if (process.env.PERF_RESTART === "1") {
      read("docker", ["restart", "-t", "3", project + "-tide"])
      read("docker", ["exec", project + "-tide", "node", "/ready.mjs"])
    }
    for (const scenario of scenarios) {
      const batch = scenario === "burst" ? sessions : scenario === "expired" ? [expired] : [owner]
      for (const { ok, action } of await Promise.all(batch.map((s) => trial(scenario, s, share, n)))) {
        results.push({ scenario, ok, ...(action === undefined ? {} : { action }) })
      }
    }
  }
  for (const scenario of scenarios) {
    process.stdout.write(
      JSON.stringify({ scenario, ...summary(results.filter((r) => r.scenario === scenario)) }) + "\n"
    )
  }
  if (results.some((r) => !r.ok)) process.exitCode = 1
} finally {
  await browser.close()
}
