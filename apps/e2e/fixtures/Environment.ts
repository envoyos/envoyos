import { NodeServices } from "@effect/platform-node"
import { Config, ConfigProvider, Effect, type Option, type Redacted } from "effect"

const linkedApps = Config.Boolean("TEST_LINKED_APPS").pipe(Config.withDefault(false))

// Without HTTPS_PORT, browser tests target the local development edge, which listens three ports above PostgreSQL.
// `pnpm dev --app` runs another project, with its own settings file.
const port = Effect.gen(function*() {
  const override = yield* Config.Port("HTTPS_PORT").pipe(Config.withDefault(0))
  if (override) return override

  const path = (yield* linkedApps) ? "../../.env.dev.apps.local" : "../../.env.dev.local"
  const local = yield* ConfigProvider.fromDotEnv({ path })
  return (yield* Config.Port("PG_PORT").parse(local)) + 3
})

const settings = Effect.all({
  port,
  linkedApps,
  bootstrap: Config.option(Config.Redacted("TEST_BOOTSTRAP")),
  aiFixtures: Config.Boolean("TEST_AI_FIXTURES").pipe(Config.withDefault(false)),
  toolFixtures: Config.Boolean("TEST_TOOL_FIXTURES").pipe(Config.withDefault(false)),
  previewDev: Config.Boolean("TEST_PREVIEW_DEV").pipe(Config.withDefault(false)),
  ci: Config.Boolean("CI").pipe(Config.withDefault(false)),
  accessibilityPaths: Config.String("TEST_A11Y_PATHS").pipe(Config.withDefault(""))
})

interface Environment {
  readonly port: number
  readonly bootstrap: Option.Option<Redacted.Redacted>
  readonly aiFixtures: boolean
  readonly toolFixtures: boolean
  /** The stack runs `fixtures/linked` with `pnpm dev --app fixtures/linked/alpha --app fixtures/linked/beta --link-all`. */
  readonly linkedApps: boolean
  /** Point preview specs at the apps' Vite dev servers, so a fix shows without a rebuild. */
  readonly previewDev: boolean
  /** Set by CI runners: focused tests fail the run and every server starts fresh. */
  readonly ci: boolean
  /** Comma-separated Console paths for the accessibility scan to check alone; empty scans every page. */
  readonly accessibilityPaths: string
}

/** Browser test settings, read once when Playwright loads the specs. This module is the e2e runtime boundary. */
export const environment: Environment = Object.freeze(
  await settings.pipe(
    Effect.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromEnv())]),
    Effect.runPromise
  )
)
