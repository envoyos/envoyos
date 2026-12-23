/**
 * Locate the disposable perf fixture and drive it from Playwright scripts. Importing this module has no side effects.
 * @stability unstable
 * @since 0.0.1
 */
import { type Browser, chromium } from "@playwright/test"
import { Effect, FileSystem, Schema, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { execFileSync } from "node:child_process"
import { writeFileSync } from "node:fs"

import type { Settings } from "./Settings.ts"

/**
 * A running perf fixture: its Compose project, data directory and loopback gateway port.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Fixture {
  readonly project: string
  readonly dir: string
  readonly port: number
}

/**
 * The fixture is missing, belongs to another Docker context or has no gateway port.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class FixtureError extends Schema.TaggedError<FixtureError>()("FixtureError", {
  message: Schema.String
}) {}

/**
 * Checks that the project's fixture exists on the local Docker socket and reads its gateway port. Sets the process
 * umask so browser state and run files stay private.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const requireFixture = Effect.fnUntraced(function*(settings: Pick<Settings, "project" | "dir">) {
  const fs = yield* FileSystem.FileSystem
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  yield* Effect.sync(() => process.umask(0o077))

  const child = yield* spawner.spawn(ChildProcess.make("bash", ["scripts/perf/local.sh"], {
    env: { PERF_PROJECT: settings.project, PERF_DIR: settings.dir },
    extendEnv: true,
    stdin: "ignore",
    stdout: "ignore"
  }))
  const [stderr, exitCode] = yield* Effect.all([
    child.stderr.pipe(Stream.decodeText(), Stream.mkString),
    child.exitCode
  ], { concurrency: "unbounded" })
  if (exitCode !== 0) {
    return yield* new FixtureError({ message: "No fixture for " + settings.project + ". " + stderr.trim() })
  }

  const env = yield* fs.readFileString(settings.dir + "/env").pipe(
    Effect.mapError(() => new FixtureError({ message: "Create the fixture first" }))
  )
  const port = env.match(/^BENCH_PORT=(\d+)$/m)?.[1]
  if (!port) return yield* new FixtureError({ message: "The fixture env has no BENCH_PORT" })

  return { project: settings.project, dir: settings.dir, port: Number(port) } satisfies Fixture
}, Effect.scoped)

/**
 * Starts Chromium with every `*.example.test` host resolved to the fixture gateway.
 * @stability unstable
 * @category browser
 * @since 0.0.1
 */
export const launch = (fixture: Fixture) =>
  chromium.launch({ args: ["--no-proxy-server", "--host-resolver-rules=MAP *.example.test 127.0.0.1:" + fixture.port] })

/**
 * The HTTPS origin of a fixture app.
 * @stability unstable
 * @category browser
 * @since 0.0.1
 */
export const origin = (app: string) => "https://" + app + ".example.test"

/**
 * Runs a query as the fixture's PostgreSQL superuser and returns unaligned output.
 * @stability unstable
 * @category database
 * @since 0.0.1
 */
export const sql = (fixture: Fixture, db: string, q: string) =>
  execFileSync("docker", [
    "exec",
    "-i",
    fixture.project + "-postgres-1",
    "psql",
    "-U",
    "postgres",
    "-d",
    db,
    "-XqAt",
    "-v",
    "ON_ERROR_STOP=1"
  ], { input: q, encoding: "utf8" }).trim()

/**
 * Signs in to Tide, seeds one account and one shared item, and stores the browser state in `seed.json`.
 * @stability unstable
 * @category browser
 * @since 0.0.1
 */
export async function seed(fixture: Fixture, browser: Browser) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, storageState: fixture.dir + "/session.json" })
  try {
    const page = await ctx.newPage()
    await page.goto(origin("tide") + "/auth/login")
    await page.getByRole("heading", { name: "Home", exact: true }).waitFor({ timeout: 12000 })
    const db = sql(fixture, "workspace", "select datname from pg_database where datname like 'app_%'")
    if (!/^app_[a-f0-9]{32}$/.test(db)) throw Error("Expected one disposable Tide database")
    sql(
      fixture,
      db,
      "insert into accounts(user_id,id,handle,colour,created_at) select id,gen_random_uuid(),'sample_tide','#6461e8',now() from users on conflict do nothing"
    )
    const resourceId = sql(
      fixture,
      "workspace",
      "insert into alpha.items(id,message) values(gen_random_uuid(),'Sample item') returning id"
    )
    // Console's sign-in leaves the system session that owner access changes need.
    await page.goto(origin("console"))
    const session = await page.request.get(origin("api") + "/system/session")
    if (!session.ok()) throw Error("System session " + session.status())
    const r = await page.request.post(origin("api") + "/system/access/shares", {
      headers: { origin: origin("api"), "x-csrf": (await session.json()).csrf },
      data: { app: "alpha", resourceId, audience: "link", actions: ["preview"], expiresAt: Date.now() + 3600000 }
    })
    if (!r.ok()) throw Error("Share " + r.status())
    const share = (await r.json()).fragment
    const state = await ctx.storageState()
    writeFileSync(fixture.dir + "/seed.json", JSON.stringify({ state, share }))
  } finally {
    await ctx.close()
  }
}
