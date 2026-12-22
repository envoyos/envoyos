/**
 * Who and what each Console scenario has, by stable id. Every world slice reads the same cast, so a run, a
 * notification and an activity row name the same app, and every page counts the same records.
 *
 * Each domain keeps its own part of `Cast` and its own table below. Add records to your domain's table only.
 * @stability unstable
 * @since 0.0.1
 */
import type { Provider } from "@envoyos/sdk/Intelligence"

import { previewId } from "./ids.ts"
import { type Scenario, scenarios } from "./scenarios.ts"

export { type Scenario, scenarios } from "./scenarios.ts"

/**
 * Every scenario, for the tests that run each one.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const scenarioIds = Object.keys(scenarios) as ReadonlyArray<Scenario>

/**
 * A person: the owner or a guest.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface CastPerson {
  readonly id: string
  readonly name: string
  readonly email: string
}

/**
 * An installed app. `id` is its installation id; `slug` its application id.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface CastApp {
  readonly id: string
  readonly slug: string
  readonly name: string
  readonly publisher: string
  readonly web: boolean
  readonly status: "active" | "disabled" | "provisioning" | "failed"
  readonly healthy: boolean
}

/**
 * A provider key the owner added.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface CastProvider {
  readonly id: string
  readonly provider: typeof Provider.Type
  readonly name: string
}

/**
 * An agent an app registered. `app` is the app's slug.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface CastAgent {
  readonly id: string
  readonly app: string
  readonly name: string
}

/**
 * A provider account the owner connected.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface CastAccount {
  readonly id: string
  readonly provider: string
  readonly label: string
}

/**
 * An app's access to one account. `app` is the app's slug and `account` the account's id.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface CastBinding {
  readonly id: string
  readonly app: string
  readonly account: string
  readonly slot: string
}

/**
 * One scenario's cast.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Cast {
  readonly scenario: Scenario
  readonly owner: CastPerson
  /** Platform, settings and overview (domain A). */
  readonly platform: {
    readonly setupComplete: boolean
    readonly apps: ReadonlyArray<CastApp>
  }
  /** Execution, activity, access and data (domain B). */
  readonly execution: {
    /** How many runs the history holds. The execution slice generates them. */
    readonly runs: number
    /** How many events the history holds. */
    readonly events: number
  }
  readonly access: {
    readonly guests: ReadonlyArray<CastPerson>
    /** How many paired devices, shares and audit records the owner has. */
    readonly devices: number
    readonly shares: number
    readonly audit: number
  }
  readonly activity: {
    /** How many notifications the inbox holds. */
    readonly notifications: number
  }
  readonly data: {
    /** Whether an external backup repository reports to the server. */
    readonly backups: boolean
    /** How many pending uploads and processing jobs the storage activity holds. */
    readonly uploads: number
  }
  /** Observability, intelligence and connections (domain C). */
  readonly intelligence: {
    readonly providers: ReadonlyArray<CastProvider>
    readonly agents: ReadonlyArray<CastAgent>
  }
  readonly connections: {
    readonly accounts: ReadonlyArray<CastAccount>
    readonly bindings: ReadonlyArray<CastBinding>
  }
}

const owner: CastPerson = { id: "7a1c2e40-5b3d-4f6a-8c9e-0d1f2a3b4c5d", name: "Alex Rivera", email: "alex@example.com" }

// --- Domain A: platform, settings and overview --------------------------------------------------------------------

const tide: CastApp = {
  id: "c1a7e0b2-3d4f-4a5b-8c6d-7e8f9a0b1c2d",
  slug: "tide",
  name: "Tide",
  publisher: "EnvoyOS",
  web: true,
  status: "active",
  healthy: true
}

const workers: ReadonlyArray<CastApp> = [
  ["drive", "Drive"],
  ["photos", "Photos"],
  ["journal", "Journal"],
  ["library", "Library"]
].map(([slug, name], index) => ({
  id: previewId("app", index + 1),
  slug: slug!,
  name: name!,
  publisher: "Studio North",
  // Library has no web interface, so Console names its host without linking it.
  web: slug !== "library",
  status: "active",
  healthy: true
}))

// Heavy: Tide, the four household apps, then generated ones up to 30.
const generatedApps = (count: number): ReadonlyArray<CastApp> =>
  Array.from({ length: count }, (_, index) => ({
    id: previewId("app", 100 + index),
    slug: "app-" + (index + 1),
    name: "App " + (index + 1),
    publisher: "Studio North",
    web: index % 4 !== 0,
    status: index % 9 === 0 ? "disabled" : "active",
    healthy: index % 7 !== 0
  }))

const platform: Record<Scenario, Cast["platform"]> = {
  fresh: { setupComplete: false, apps: [] },
  setup: { setupComplete: true, apps: [tide] },
  household: { setupComplete: true, apps: [tide, ...workers] },
  heavy: { setupComplete: true, apps: [tide, ...workers, ...generatedApps(25)] }
}

// --- Domain B: execution, activity, access and data ---------------------------------------------------------------

const guests: ReadonlyArray<CastPerson> = [
  { id: "3e5f7a9b-1c2d-4e6f-8a0b-2c4d6e8f0a1b", name: "Sam Rivera", email: "sam@example.com" },
  { id: "5b7d9f1a-3c5e-4a7b-9c1d-3e5f7a9b1c2d", name: "Jordan Lee", email: "jordan@example.com" }
]

const execution: Record<Scenario, Cast["execution"]> = {
  fresh: { runs: 0, events: 0 },
  setup: { runs: 3, events: 4 },
  household: { runs: 40, events: 60 },
  heavy: { runs: 10_000, events: 2_000 }
}

const access: Record<Scenario, Cast["access"]> = {
  fresh: { guests: [], devices: 0, shares: 0, audit: 0 },
  setup: { guests: [], devices: 1, shares: 0, audit: 2 },
  household: { guests, devices: 3, shares: 3, audit: 12 },
  heavy: {
    guests: [
      ...guests,
      ...Array.from({ length: 40 }, (_, index) => ({
        id: previewId("guest", index),
        name: "Guest " + (index + 1),
        email: "guest" + (index + 1) + "@example.com"
      }))
    ],
    devices: 120,
    shares: 120,
    audit: 1_000
  }
}

const activity: Record<Scenario, Cast["activity"]> = {
  fresh: { notifications: 0 },
  setup: { notifications: 2 },
  household: { notifications: 12 },
  heavy: { notifications: 600 }
}

const data: Record<Scenario, Cast["data"]> = {
  fresh: { backups: false, uploads: 0 },
  setup: { backups: false, uploads: 1 },
  household: { backups: true, uploads: 6 },
  heavy: { backups: true, uploads: 300 }
}

// --- Domain C: observability, intelligence and connections --------------------------------------------------------

const anthropic: CastProvider = { id: "9d1e3f5a-7b9c-4d1e-8f3a-5b7c9d1e3f5a", provider: "anthropic", name: "Anthropic" }
const openai: CastProvider = { id: "2b4d6f8a-0c2e-4f4a-9b6c-8d0e2f4a6b8c", provider: "openai", name: "OpenAI" }

const researcher: CastAgent = { id: previewId("agent", 1), app: "tide", name: "Research assistant" }
const curator: CastAgent = { id: previewId("agent", 2), app: "drive", name: "Document curator" }

// Heavy: the household's two agents, then one per generated app that has a web surface.
const generatedAgents = (apps: ReadonlyArray<CastApp>): ReadonlyArray<CastAgent> =>
  apps.filter((app) => app.web).slice(0, 10).map((app, index) => ({
    id: previewId("agent", 100 + index),
    app: app.slug,
    name: app.name + " assistant"
  }))

const intelligence: Record<Scenario, Cast["intelligence"]> = {
  fresh: { providers: [], agents: [] },
  setup: { providers: [anthropic], agents: [] },
  household: { providers: [anthropic, openai], agents: [researcher, curator] },
  heavy: { providers: [anthropic, openai], agents: [researcher, curator, ...generatedAgents(platform.heavy.apps)] }
}

const google: CastAccount = { id: previewId("account", 1), provider: "google", label: "Personal" }
const github: CastAccount = { id: previewId("account", 2), provider: "github", label: "GitHub" }
const posthog: CastAccount = { id: previewId("account", 3), provider: "posthog", label: "PostHog" }

const inbox: CastBinding = { id: previewId("binding", 1), app: "tide", account: google.id, slot: "inbox" }
const issues: CastBinding = { id: previewId("binding", 2), app: "drive", account: github.id, slot: "issues" }

// Heavy: 30 accounts across the providers, and one binding per generated app.
const heavyAccounts: ReadonlyArray<CastAccount> = [
  google,
  github,
  posthog,
  ...Array.from({ length: 27 }, (_, index) => ({
    id: previewId("account", 100 + index),
    provider: ["google", "github", "posthog", "cloudflare", "vercel"][index % 5]!,
    label: "Account " + (index + 4)
  }))
]

const heavyBindings: ReadonlyArray<CastBinding> = [
  inbox,
  issues,
  ...platform.heavy.apps.slice(5).map((app, index) => ({
    id: previewId("binding", 100 + index),
    app: app.slug,
    account: heavyAccounts[index % heavyAccounts.length]!.id,
    slot: "account"
  }))
]

const connections: Record<Scenario, Cast["connections"]> = {
  fresh: { accounts: [], bindings: [] },
  setup: { accounts: [google], bindings: [inbox] },
  household: { accounts: [google, github, posthog], bindings: [inbox, issues] },
  heavy: { accounts: heavyAccounts, bindings: heavyBindings }
}

// ------------------------------------------------------------------------------------------------------------------

/**
 * The cast of `scenario`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const castOf = (scenario: Scenario): Cast => ({
  scenario,
  owner,
  platform: platform[scenario],
  execution: execution[scenario],
  access: access[scenario],
  activity: activity[scenario],
  data: data[scenario],
  intelligence: intelligence[scenario],
  connections: connections[scenario]
})
