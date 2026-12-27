/**
 * The setup slice of Console's world, and how it stays one story with the host report: a service the setup saved is
 * managed by the host, and a service turned off on the Services page is open in the setup again.
 * @stability unstable
 * @since 0.0.1
 */
import type { HostProviders } from "@envoyos/protocol/HostProviders"
import { type SetupApp, type SetupState, StagedStep, stepProviders } from "@envoyos/protocol/Setup"
import { installOf } from "@envoyos/react-host/setup/preview/Handlers"
import { type Setup, setupIn, setupWith, summaries, untouched } from "@envoyos/react-host/setup/preview/World"

import type { Cast } from "../cast.ts"
import { hostOf } from "./host.ts"
import type { World } from "./World.ts"

type Providers = typeof HostProviders.Type
type Staged = typeof StagedStep.Type

/**
 * The setup of `cast`. A workspace that was just set up left Axiom for later.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const setup = (cast: Cast, now: number): Setup => {
  if (cast.scenario === "fresh") return untouched
  if (cast.scenario === "setup") {
    return setupWith({ files: "done", backups: "done", ai: "done", telegram: "done", axiom: "skipped" })
  }

  return setupIn("complete", now)
}

/**
 * What `setup.state` answers. The host and the installed apps come from the platform slice, which the panel and the
 * Apps page change too.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const setupState = ({ platform, setup: { state } }: World): typeof SetupState.Type => {
  const names = platform.installed.map((app) => app.name)

  return {
    ...state,
    host: !platform.host ? "absent" : platform.host.offline ? "offline" : "online",
    steps: state.steps.map((item) => {
      if (item.step !== "app") return item
      if (names.length === 0) return { step: item.step, status: item.status === "skipped" ? "skipped" : "notStarted" }

      return { step: item.step, status: "done", summary: names.length > 2 ? names.length + " apps" : names.join(", ") }
    })
  }
}

/**
 * What `setup.apps` answers: the installed apps, then the catalog.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const setupApps = ({ platform, setup }: World): ReadonlyArray<typeof SetupApp.Type> => [
  ...platform.installed.map((app) => ({
    slug: app.slug,
    name: app.name,
    description: "",
    origin: app.origin,
    permissions: [],
    install: installOf(setup, app.slug)
  })),
  ...(platform.host?.catalog ?? []).map(({ slug, name, description = "", install }) => ({
    slug,
    name,
    description,
    origin: null,
    permissions: install ? [...install.required, ...install.optional] : [],
    ...install && { digest: install.digest },
    install: installOf(setup, slug)
  }))
]

const withService = (providers: Providers, step: Staged, managed: boolean, now: number): Providers => {
  const provider = stepProviders[step]
  if (managed === (providers[provider] === "managed")) return providers

  const { [step === "files" ? "files" : "archive"]: _bucket, ...rest } = providers
  const bucket = { bucket: summaries[step], endpoint: "", region: "auto" }
  const credentials = {
    r2: { configured: false, changedAt: 0 },
    telegram: { configured: false, changedAt: 0 },
    axiom: { configured: false, changedAt: 0 },
    ...providers.credentials
  }

  return {
    ...step === "files" || step === "backups" ? rest : providers,
    [provider]: managed ? "managed" : "environment",
    credentials: { ...credentials, [provider]: { configured: managed, changedAt: now } },
    ...managed && step === "files" && { files: { ...bucket, prefix: "primary/" } },
    ...managed && step === "backups" && { archive: { ...bucket, prefix: "recovery/", retentionDays: 30 } }
  }
}

/**
 * Bring the host report in line with the setup, after an apply or a jump to a situation. A step that still waits
 * keeps what the host has.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const syncHost = (world: World): World => {
  const { state } = world.setup
  if (state.host === "absent") return { ...world, platform: { ...world.platform, host: null } }

  const host = world.platform.host ?? hostOf(world.cast, world.now)
  const { providers } = host
  if (!providers) return world

  const next = state.steps.reduce(
    (current, { step, status }) =>
      step === "ai" || step === "app" || status === "staged"
        ? current
        : withService(current, step, status === "done", world.now),
    providers
  )

  return {
    ...world,
    platform: {
      ...world.platform,
      host: {
        ...host,
        offline: state.host === "offline",
        providers: next === providers ? providers : { ...next, revision: providers.revision + 1 }
      }
    }
  }
}

/**
 * The setup after the Services page changed `provider`.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const withProviderStep = (world: World, provider: string, managed: boolean): World => {
  const step = StagedStep.literals.find((item) => stepProviders[item] === provider)
  if (!step) return world

  const { state } = world.setup

  return {
    ...world,
    setup: {
      ...world.setup,
      state: {
        ...state,
        steps: state.steps.map((item) =>
          item.step !== step ? item : managed
            ? { step, status: "done", summary: summaries[step] }
            : { step, status: "notStarted" }
        ),
        telegram: step === "telegram" && !managed
          ? { configured: false, username: null, linked: false }
          : state.telegram
      }
    }
  }
}
