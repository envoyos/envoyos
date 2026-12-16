import { type Browser, chromium } from "@playwright/test"
import { execFileSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
process.umask(0o077)
export const project = process.env.PERF_PROJECT ?? ""
if (!/^eosperf[0-9]+$/.test(project)) throw Error("Invalid PERF_PROJECT")
execFileSync("bash", ["scripts/perf/local.sh"])
export const dir = "research/scratchpad/115/" + project
const port = readFileSync(dir + "/env", "utf8").match(/^BENCH_PORT=(\d+)$/m)?.[1]
if (!port) throw Error("Create the fixture first")
export const launch = () =>
  chromium.launch({ args: ["--no-proxy-server", "--host-resolver-rules=MAP *.example.test 127.0.0.1:" + port] })
export const origin = (app: string) => "https://" + app + ".example.test"
export const sql = (db: string, q: string) =>
  execFileSync("docker", [
    "exec",
    "-i",
    project + "-postgres-1",
    "psql",
    "-U",
    "postgres",
    "-d",
    db,
    "-XqAt",
    "-v",
    "ON_ERROR_STOP=1"
  ], { input: q, encoding: "utf8" }).trim()
export async function seed(browser: Browser) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, storageState: dir + "/session.json" })
  try {
    const page = await ctx.newPage()
    await page.goto(origin("tide") + "/auth/login")
    await page.getByRole("heading", { name: "Home", exact: true }).waitFor({ timeout: 12000 })
    const db = sql("workspace", "select datname from pg_database where datname like 'app_%'")
    if (!/^app_[a-f0-9]{32}$/.test(db)) throw Error("Expected one disposable Tide database")
    sql(
      db,
      "insert into accounts(user_id,id,handle,colour,created_at) select id,gen_random_uuid(),'sample_tide','#6461e8',now() from users on conflict do nothing"
    )
    const resourceId = sql(
      "workspace",
      "insert into alpha.items(id,message) values(gen_random_uuid(),'Sample item') returning id"
    )
    await page.goto(origin("home"))
    const share = await page.evaluate(async (resourceId) => {
      const r = await fetch("/identity/share-create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          app: "alpha",
          resourceId,
          audience: "link",
          actions: ["preview"],
          expiresAt: Date.now() + 3600000
        })
      })
      if (!r.ok) throw Error("Share " + r.status)
      return (await r.json()).fragment
    }, resourceId)
    const state = await ctx.storageState()
    writeFileSync(dir + "/seed.json", JSON.stringify({ state, share }))
  } finally {
    await ctx.close()
  }
}
