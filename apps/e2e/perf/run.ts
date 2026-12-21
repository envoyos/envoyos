import { NodeServices } from "@effect/platform-node"
import type { BrowserContext, Locator, Page } from "@playwright/test"
import { Effect } from "effect"
import { execFileSync } from "node:child_process"
import { createHash, randomBytes } from "node:crypto"
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { availableParallelism, loadavg } from "node:os"
import { setTimeout as pause } from "node:timers/promises"

import { launch, origin, requireFixture, seed, sql as query } from "./fixture.ts"
import { loadSettings } from "./Settings.ts"
import { generator, record, shuffle, summary } from "./trace.ts"

type State = Awaited<ReturnType<BrowserContext["storageState"]>>
type Trial = {
  scenario: string
  round: number
  /** Position of this scenario in the round's shuffled order. */
  order: number
  server: "restarted" | "warm"
  /** One-minute load average per logical CPU when the trial started. */
  hostLoad: number
  /** CPU time of every browser process during the trial. Concurrent burst trials share it. */
  browserCpuMs?: number
  /** Response size reads that failed. Their entries carry no `bodyBytes`. */
  sizeFailures: number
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

const [name, rounds = "100", ...requested] = process.argv.slice(2)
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
  "homemobile",
  "burst"
]
if (
  !name || !/^[a-z0-9-]+$/.test(name) || requested.length > cases.length ||
  new Set(requested).size !== requested.length ||
  !Number.isInteger(+rounds) || +rounds < 1 || +rounds > 500 || requested.some((x) => !cases.includes(x))
) throw Error("Expected run name, rounds (1-500) and optional scenarios")
const { settings, fixture } = await loadSettings.pipe(
  Effect.flatMap((settings) => Effect.map(requireFixture(settings), (fixture) => ({ settings, fixture }))),
  Effect.provide(NodeServices.layer),
  Effect.runPromise
)
const { dir, project } = fixture
const sql = (db: string, q: string) => query(fixture, db, q)
const scenarios = requested.length ? requested : cases
const read = (cmd: string, args: Array<string>) => execFileSync(cmd, args, { encoding: "utf8" }).trim()
const revision = read("git", ["rev-parse", "HEAD"])
// Each run gets a new directory. mkdir without recursion refuses an existing one.
const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z")
const run = dir + "/runs/" + stamp + "-" + revision.slice(0, 8) + "-" + name
mkdirSync(dir + "/runs", { recursive: true })
mkdirSync(run)
const trials = run + "/trials.jsonl"
const browser = await launch(fixture)
const cpu = await browser.newBrowserCDPSession()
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
const browserCpu = async () => {
  const { processInfo } = await cpu.send("SystemInfo.getProcessInfo")
  return processInfo.reduce((sum, process) => sum + process.cpuTime, 0) * 1000
}
type Placement = Pick<Trial, "round" | "order" | "server">
async function trial(scenario: string, state: State, share: string, placement: Placement) {
  const mobile = scenario === "mobile" || scenario === "homemobile"
  const ctx = await browser.newContext({
    ignoreHTTPSErrors: true,
    ...(["share", "signedout", "denied"].includes(scenario) ? {} : { storageState: state }),
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    isMobile: mobile,
    hasTouch: mobile
  })
  const p = await ctx.newPage()
  const row: Trial = {
    scenario,
    ...placement,
    hostLoad: Math.round(loadavg()[0] / availableParallelism() * 100) / 100,
    sizeFailures: 0,
    ok: false,
    trace: [],
    overflow: 0
  }
  const pending: Array<Promise<void>> = []
  const cpuStart = await browserCpu()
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
      pending.push(
        r.request().sizes().then((size) => {
          entry.bodyBytes = Math.max(0, size.responseBodySize)
        }, () => {
          row.sizeFailures++
        })
      )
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
    if (scenario === "home" || scenario === "warmhome" || scenario === "homemobile") {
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
    await Promise.allSettled(pending)
    // Read before closing: a closed context's renderer leaves the process list with its CPU time.
    row.browserCpuMs = Math.round(await browserCpu() - cpuStart)
    await ctx.close()
  }
  appendFileSync(trials, JSON.stringify(row) + "\n")
  if (!row.ok) process.stderr.write(JSON.stringify({ scenario, round: row.round, failure: row.failure }) + "\n")
  return row
}
try {
  const images = Object.fromEntries(
    ["tide", "gateway-1", "server-1", "edge-1", "postgres-1", "seaweedfs-1"].map(
      (s) => [s, read("docker", ["inspect", "--format", "{{.Image}}", project + "-" + s])]
    )
  )
  writeFileSync(
    run + "/run.json",
    JSON.stringify(
      {
        images,
        browser: browser.version(),
        revision,
        docker: read("docker", ["info", "--format", "{{.NCPU}} {{.MemTotal}}"]),
        scenarios,
        rounds: +rounds,
        intervalMs: settings.interval,
        seed: settings.seed,
        profiles: {
          desktop: [1440, 900],
          mobile: [390, 844],
          cpuThrottleRelativeToHost: 4,
          mobileLatency: 70,
          mobileDownload: 1250000,
          mobileUpload: 250000
        },
        fixture: "one-owner-one-account-v1",
        limits: { coreCpu: 2, coreMiB: 1024, tideCpu: 1, tideMiB: 512 },
        timing: read("docker", [
          "inspect",
          "--format",
          "{{range .Config.Env}}{{if eq . \"NODE_OPTIONS=--import=/timing.mjs\"}}on{{end}}{{end}}",
          project + "-tide"
        ]) === "on",
        outage: readFileSync(dir + "/env", "utf8").includes("TELEMETRY_ENDPOINT=http://127.0.0.1:1"),
        restart: settings.restart,
        region: "local",
        date: new Date().toISOString()
      },
      null,
      2
    ),
    { flag: "wx" }
  )
  if (!existsSync(dir + "/seed.json")) await seed(fixture, browser)
  const { state, share }: { state: State; share: string } = JSON.parse(readFileSync(dir + "/seed.json", "utf8"))
  const expired = session(state, true)
  const begin = Date.now()
  const results: Array<Pick<Trial, "scenario" | "action" | "ok" | "hostLoad">> = []
  const random = generator(settings.seed)
  for (let n = 1; n <= +rounds; n++) {
    await pause(Math.max(0, begin + (n - 1) * settings.interval - Date.now()))
    const owner = settings.restart ? state : session(state, false)
    const sessions = scenarios.includes("burst")
      ? [owner, ...Array.from({ length: 3 }, () => session(state, false))]
      : []
    if (settings.restart) {
      read("docker", ["restart", "-t", "3", project + "-tide"])
      read("docker", ["exec", project + "-tide", "node", "/ready.mjs"])
    } else {
      // Unmeasured, so cold trials measure a cold browser against a warm server.
      const ctx = await browser.newContext({ ignoreHTTPSErrors: true, storageState: owner })
      await (await ctx.newPage()).goto(origin("tide")).finally(() => ctx.close())
    }
    for (const [order, scenario] of shuffle(scenarios, random).entries()) {
      const batch = scenario === "burst" ? sessions : scenario === "expired" ? [expired] : [owner]
      const placement = { round: n, order, server: settings.restart && order === 0 ? "restarted" : "warm" } as const
      for (
        const { ok, action, hostLoad } of await Promise.all(batch.map((s) => trial(scenario, s, share, placement)))
      ) {
        results.push({ scenario, ok, hostLoad, ...(action === undefined ? {} : { action }) })
      }
    }
  }
  for (const scenario of scenarios) {
    const rows = results.filter((r) => r.scenario === scenario)
    const loaded = rows.filter((r) => r.hostLoad > 0.7).length
    process.stdout.write(JSON.stringify({ scenario, ...summary(rows, settings.seed), loaded }) + "\n")
  }
  if (results.some((r) => !r.ok)) process.exitCode = 1
} finally {
  await browser.close()
  if (existsSync(trials)) {
    writeFileSync(
      run + "/trials.sha256",
      createHash("sha256").update(readFileSync(trials)).digest("hex") + "  trials.jsonl\n",
      { flag: "wx" }
    )
  }
  process.stderr.write(run + "\n")
}
