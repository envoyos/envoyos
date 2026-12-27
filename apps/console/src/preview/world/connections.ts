/**
 * The connections slice: provider accounts, app bindings, OAuth registrations, setup requests, tool packages, tool
 * requests and flows, syncs, and webhooks with their deliveries. Built from the cast's accounts and bindings and the
 * built-in operation catalogue in `operations.snap`.
 * @stability unstable
 * @since 0.0.1
 */
import type { OAuthProvider } from "@envoyos/protocol/Integrations"
import type { Route } from "@envoyos/protocol/OpenApi"
import type { Setup } from "@envoyos/sdk/Connections"
import { BindingId, ReceiptId } from "@envoyos/sdk/Identifiers"
import type { Schema } from "effect"

import type { Cast, CastAccount, CastBinding } from "../cast.ts"
import { previewId, previewTraceId } from "../ids.ts"
import type { Served } from "../served.ts"
import { localId } from "./localIds.ts"
import { builtIn } from "./operations.ts"
import { installationIdOf } from "./spend.ts"
import { type Webhook, type WebhookHistory, webhooks } from "./webhooks.ts"

/**
 * A connected account as the accounts list serves it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Account = Served<"integrations", "connections">[number]

/**
 * An app binding as the bindings list serves it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Binding = Served<"integrations", "bindings">[number]

/**
 * A tool request receipt, with the input it was sent with so review and flow input can answer it.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Execution = Served<"integrations", "history">[number] & {
  readonly input: { readonly [key: string]: Schema.Json }
  readonly key: string
}

/**
 * An operation the owner imported from an OpenAPI document.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ImportedOperation = Served<"integrations", "operations">[number]

/**
 * A document route as actions record it. Actions take JSON, which an interface does not satisfy, so the fields are
 * mapped into an object type.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ImportedRoute = { readonly [K in keyof Route]: Route[K] }

/**
 * The operations the server compiles from the routes an owner selected: named, described and risk-rated by the
 * document, with every change waiting for approval.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const importedOperations = (
  routes: ReadonlyArray<Pick<Route, "id" | "description" | "method" | "auth" | "oauth">>
): ReadonlyArray<ImportedOperation> =>
  routes.map((route) => {
    const risk = route.method === "GET" ? "read" : route.method === "DELETE" ? "delete" : "write"

    return {
      name: route.id,
      description: route.description,
      provider: "openapi",
      target: "server",
      risk,
      scopes: route.oauth?.required ?? (route.auth ? [route.auth] : []),
      paged: false,
      approval: risk !== "read"
    }
  })

/**
 * The connections slice. `sequence` grows with every record an action creates, so new ids never repeat.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ConnectionsSlice {
  readonly sequence: number
  readonly accounts: ReadonlyArray<Account>
  readonly bindings: ReadonlyArray<Binding>
  readonly registrations: Served<"integrations", "registrations">
  readonly setups: ReadonlyArray<typeof Setup.Type & { readonly app: string }>
  readonly imported: ReadonlyArray<ImportedOperation>
  /** The document routes behind `imported`, by operation name, so reads and checks follow the document. */
  readonly routes: ReadonlyArray<ImportedRoute>
  readonly packages: Served<"integrations", "toolPackages">
  readonly flows: Served<"integrations", "flows">
  /** Each saved flow's step inputs, by flow id. The server keeps them sealed with the flow; the history omits them. */
  readonly flowInputs: Readonly<Record<string, ReadonlyArray<Execution["input"]>>>
  readonly executions: ReadonlyArray<Execution>
  readonly syncs: Served<"integrations", "syncs">
  readonly webhooks: ReadonlyArray<Webhook>
  readonly histories: ReadonlyArray<WebhookHistory>
}

const minute = 60_000
const hour = 60 * minute
const day = 24 * hour

const callbackOrigin = "https://api.envoyos.example"

const oauthProviders: ReadonlyArray<typeof OAuthProvider.Type> = [
  "google",
  "github",
  "vercel",
  "resend",
  "cloudflare",
  "posthog"
]

// The operations each provider's bindings grant, and the target kind they reach.
const grants: Record<
  string,
  { readonly kind: string; readonly target: string; readonly operations: ReadonlyArray<string> }
> = {
  google: { kind: "account", target: "me", operations: ["google.gmail.messages.list", "google.gmail.messages.get"] },
  github: { kind: "repository", target: "12345678", operations: ["github.issues.list", "github.issues.create"] },
  posthog: { kind: "project", target: "4242", operations: ["posthog.insights.list", "posthog.events.list"] },
  cloudflare: {
    kind: "cloudflareAccount",
    target: "acct-1",
    operations: ["cloudflare.workers.list", "cloudflare.r2.list"]
  },
  vercel: { kind: "vercelProject", target: "prj-1", operations: ["vercel.deployments.list"] }
}

/**
 * What a binding to an account of `provider` reaches and grants by default.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const grantOf = (provider: string) => grants[provider] ?? { kind: "account", target: "me", operations: [] }

/**
 * How the owner reads a target of `account`: the account's own address, a repository, or a project name.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const targetLabelOf = (account: Account, kind: string, index = 0) =>
  kind === "server"
    ? account.origin
    : kind === "account"
    ? account.subject
    : (account.provider === "github" ? "alex/" : account.label + " ") + ["notes", "site", "tools"][index]

const googleScopes = ["gmail.readonly", "calendar.readonly"].map((name) => "https://www.googleapis.com/auth/" + name)

const accountOf = (cast: CastAccount, index: number, now: number, household: boolean): Account => {
  // The household's Google account needs consent again and its GitHub account is backing off; the rest are healthy.
  const reauthorize = household && index === 0
  const degraded = household && index === 1

  return {
    id: cast.id,
    provider: cast.provider,
    subject: cast.provider === "google" ? "alex@example.com" : cast.label.toLowerCase().replaceAll(" ", "-"),
    oauth: cast.provider !== "posthog",
    origin: cast.provider === "posthog" ? "https://eu.posthog.com" : "",
    label: cast.label,
    description: "",
    revision: 1 + (index % 3),
    scopes: cast.provider === "google" ? googleScopes : ["read"],
    state: reauthorize ? "reauthorize" : "active",
    health: reauthorize ? "consent" : degraded ? "degraded" : "healthy",
    expires: null,
    checked: now - 20 * minute,
    lastUsed: now - (30 + index) * minute,
    createdAt: now - (40 + index) * day,
    rotatedAt: now - (index + 2) * day,
    credentialUsedAt: now - 30 * minute,
    revocation: null,
    failures: degraded ? 3 : 0,
    cooldown: degraded ? now + 4 * minute : null,
    environment: "production"
  }
}

const bindingOf = (
  cast: CastBinding,
  installation: string,
  accounts: ReadonlyArray<Account>,
  index: number
): Binding => {
  const account = accounts.find((item) => item.id === cast.account)
  const provider = account?.provider ?? "google"
  const grant = grantOf(provider)

  return {
    id: BindingId.make(cast.id),
    // The server names the bound app by its installation id; the cast names it by slug.
    app: installation,
    slot: cast.slot,
    environment: "production",
    connection: cast.account,
    connectionRevision: account?.revision ?? 1,
    kind: grant.kind,
    target: grant.target,
    targetLabel: account ? targetLabelOf(account, grant.kind) : null,
    revision: 1 + (index % 2),
    ...provider === "github"
      ? { policy: { dailyCalls: 25, outputFields: ["id", "title"] } }
      : { policy: { dailyCalls: 50 } },
    active: true,
    provider,
    operations: grant.operations
  }
}

/**
 * A receipt for `operation` through `binding`, in `state`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const receiptOf = (options: {
  readonly id: string
  readonly binding: Binding
  readonly operation: string
  readonly state: string
  readonly source: string
  readonly at: number
  readonly trace: number
  readonly reason?: string | null
  readonly input: Execution["input"]
  readonly key: string
}): Execution => ({
  id: ReceiptId.make(options.id),
  state: options.state,
  reason: options.reason ?? null,
  app: options.binding.app,
  binding: BindingId.make(options.binding.id),
  connection: options.binding.connection,
  revision: options.binding.revision,
  operation: options.operation,
  target: options.binding.target,
  source: options.source,
  digest: "sha256:" + options.id.replaceAll("-", "").slice(0, 16),
  started: options.at,
  updated: options.state === "pending" ? options.at : options.at + 1_200,
  trace: previewTraceId(options.trace),
  attempts: options.state === "failed" ? 2 : 1,
  approvedBy: null,
  input: options.input,
  key: options.key
})

/**
 * The input a request for `operation` is sent with in preview.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const sampleInput = (operation: string): Execution["input"] =>
  operation === "github.issues.create"
    ? { title: "Fix upload progress", body: "Show pending uploads while offline." }
    : operation.startsWith("google.gmail")
    ? { q: "is:unread" }
    : {}

const executionsOf = (bindings: ReadonlyArray<Binding>, count: number, now: number): ReadonlyArray<Execution> => {
  if (bindings.length === 0) return []

  const [inbox, issues] = bindings
  const seeded: Array<Execution> = [
    receiptOf({
      id: previewId("execution", 1),
      binding: inbox,
      operation: inbox.operations[0],
      state: "completed",
      source: "owner",
      at: now - 2 * minute,
      trace: 0,
      input: sampleInput(inbox.operations[0]),
      key: "owner-1"
    })
  ]
  if (count > 1) {
    seeded.push(receiptOf({
      id: previewId("execution", 2),
      binding: inbox,
      operation: inbox.operations[0],
      state: "failed",
      source: "app",
      at: now - 6 * minute,
      trace: 1,
      reason: "Consent required",
      input: sampleInput(inbox.operations[0]),
      key: "app-2"
    }))
  }
  if (count > 2 && issues) {
    seeded.push(receiptOf({
      id: previewId("execution", 3),
      binding: issues,
      operation: "github.issues.create",
      state: "pending",
      source: "owner",
      at: now - 3 * minute,
      trace: 2,
      input: sampleInput("github.issues.create"),
      key: "owner-3"
    }))
  }

  // Heavy: a long history of reads across every binding, oldest last.
  const generated = Array.from({ length: Math.max(0, count - seeded.length) }, (_, index) => {
    const binding = bindings[index % bindings.length]
    const operation = binding.operations[0] ?? "google.gmail.messages.list"

    return receiptOf({
      id: previewId("execution", 100 + index),
      binding,
      operation,
      state: index % 17 === 0 ? "failed" : "completed",
      source: index % 3 === 0 ? "owner" : "app",
      at: now - (10 + index * 7) * minute,
      trace: 3 + (index % 17),
      reason: index % 17 === 0 ? "Rate limited" : null,
      input: sampleInput(operation),
      key: "app-" + (100 + index)
    })
  })

  return [...seeded, ...generated]
}

/**
 * A tool package release of the built-in GitHub issues tool.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const packageOf = (
  id: string,
  slug: string,
  version: number,
  state: "draft" | "active" | "retired"
): Served<"integrations", "toolPackages">[number] => {
  const item = builtIn("github.issues.list")
  // `operations.snap` is generated from the registered providers, which include GitHub.
  if (!item) throw new Error("The operation catalogue has no github.issues.list")

  return {
    id,
    slug,
    version,
    state,
    publisher: "Example publisher",
    digest: "example-" + slug + "-" + version,
    format: "openapi",
    host: item.host,
    tools: [{
      name: "issues",
      from: "listIssues",
      operation: item.name,
      schema: JSON.stringify(item.input.schema),
      risk: item.risk,
      target: item.target,
      scopes: [...item.scopes]
    }]
  }
}

/**
 * Build the connections slice from the cast and the tab's `now`. A fresh install has connected nothing.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const connections = (cast: Cast, now: number): ConnectionsSlice => {
  const household = cast.scenario === "household" || cast.scenario === "heavy"
  const accounts = cast.connections.accounts.map((account, index) => accountOf(account, index, now, household))
  const bindings = cast.connections.bindings.map((binding, index) =>
    bindingOf(binding, installationIdOf(cast, binding.app), accounts, index)
  )
  const runs = { fresh: 0, setup: 1, household: 3, heavy: 400 }[cast.scenario]
  const executions = executionsOf(bindings, runs, now)
  const configured = cast.scenario === "fresh" ? [] : ["google", "github"]
  const inbox = bindings[0]

  return {
    sequence: 0,
    accounts,
    bindings,
    registrations: oauthProviders.map((provider) => ({
      provider,
      callback: callbackOrigin + "/integrations/" + provider + "/callback",
      missing: configured.includes(provider) ? [] : ["client_id", "client_secret"]
    })),
    setups: household
      ? [{
        id: localId("setup", 1),
        app: "journal",
        slot: "inbox",
        url: "/bindings?setup=" + localId("setup", 1),
        expires: now + 50 * minute,
        state: "pending"
      }]
      : [],
    imported: [],
    routes: [],
    packages: household
      ? [
        packageOf(localId("package", 2), "triage", 2, "draft"),
        packageOf(localId("package", 1), "triage", 1, "active")
      ]
      : [],
    flows: household && executions[0]
      ? [{
        id: previewId("flow", 1),
        name: "Morning inbox digest",
        enabled: true,
        trigger: { kind: "cron", expression: "0 7 * * *", timezone: "Europe/London" },
        onFailure: "pause",
        nextAt: now + 22 * hour,
        steps: [{ app: executions[0].app, operation: executions[0].operation, target: "me", account: "Personal" }],
        runs: [{
          id: localId("flowRun", 1),
          status: "completed",
          updated: now - 2 * hour,
          receipts: [executions[0].id],
          reason: null
        }]
      }]
      : [],
    flowInputs: household && executions[0] ? { [previewId("flow", 1)]: [executions[0].input] } : {},
    executions,
    syncs: inbox
      ? bindings.slice(0, cast.scenario === "heavy" ? 30 : 1).map((binding, index) => ({
        id: localId("sync", index + 1),
        binding: BindingId.make(binding.id),
        revision: binding.revision,
        operation: binding.operations[0] ?? "google.gmail.messages.list",
        interval: 15 * minute,
        due: now + (5 + index) * minute,
        generation: 12 + index,
        pages: 3,
        state: "active",
        lastSuccess: now - 10 * minute,
        reason: null,
        failures: 0
      }))
      : [],
    ...webhooks(cast, now)
  }
}
