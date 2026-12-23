/**
 * Persist the exact signed candidates selected by the owner. Serialize upgrades across the shared cluster.
 * @stability unstable
 * @since 0.0.1
 */
import type { Release } from "@envoyos/applications/Release"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { type Agent, Review } from "@envoyos/protocol/Agent"
import { restoreActive } from "@envoyos/protocol/AppPoints"
import {
  type Candidate,
  updateAttempts,
  type UpdateHold,
  type UpdatePolicy,
  type UpdateRequest,
  Updates
} from "@envoyos/protocol/Updates"
import { platformVersion } from "@envoyos/protocol/Version"
import { canonical } from "@envoyos/sdk/Canonical"
import { Clock, Effect, FileSystem, Schema } from "effect"

import type { OperatorHost } from "./AppOperator.ts"
import { readSigned } from "./AppRelease.ts"
import { tidePublisher } from "./AppSettings.ts"
import { active } from "./AppState.ts"
import { compatible, inWindow, latest, permits } from "./Feed.ts"
import {
  HostBusy,
  HostPrecondition,
  HostStateInvalid,
  HostUsage,
  isHostError,
  RecoveryRefused,
  ReviewChanged
} from "./HostError.ts"
import { invalidateKit } from "./Kit.ts"
import { perform } from "./ManagedApps.ts"
import { readRestore } from "./RestoreState.ts"
import { write, writeText } from "./StateFile.ts"

type State = typeof Agent.Type
type Policy = typeof UpdatePolicy.Type
type Item = typeof Candidate.Type
type Hold = typeof UpdateHold.Type

/**
 * The grants an update adds and removes.
 * @internal
 */
export function permissionChanges(
  grants: ReadonlyArray<string>,
  { required, optional }: { required: ReadonlyArray<string>; optional: ReadonlyArray<string> }
) {
  return {
    added: required.filter((key) => !grants.includes(key)),
    removed: grants.filter((key) => !required.includes(key) && !optional.includes(key)),
    retained: optional.filter((key) => grants.includes(key))
  }
}

// What an update may change on its own: the app's version and how it presents itself.
const presentation = new Set(["version", "name", "description", "icon", "desktop", "dashboard"])

const withoutPresentation = (manifest: Release["manifest"]) =>
  canonical(
    Object.fromEntries(Object.entries(manifest).filter(([field]) => !presentation.has(field))) as Schema.Json
  )

/**
 * Why an automatic update waits for the owner, or `null` when it may apply on its own. It names the first specific
 * change it finds. Any other manifest change, including a field this host does not know, holds the update as well,
 * since only a release that changes nothing but the app's version and presentation applies unreviewed.
 * @internal
 */
export function holdReason(input: {
  readonly mode: Policy["mode"]
  readonly ready: boolean
  readonly grants: ReadonlyArray<string>
  readonly installed: Release
  readonly release: Release
}): Hold | null {
  const { mode, ready, grants, installed, release } = input
  const { added, removed } = permissionChanges(grants, release.manifest.capabilities)
  const changed = (field: "database" | "outbound" | "settings" | "uses") =>
    canonical((release.manifest[field] ?? null) as Schema.Json) !==
    canonical((installed.manifest[field] ?? null) as Schema.Json)

  if (mode === "pinned") return { code: "Pinned", message: "Pinned to the installed version." }
  if (!ready) return { code: "Unhealthy", message: "Start the app first." }
  if (!compatible(release)) return { code: "Platform", message: "Update EnvoyOS to a compatible version first." }
  if (release.schema.min > installed.schema.max || release.schema.max < installed.schema.min) {
    return { code: "SchemaIncompatible", message: "The database schema is incompatible." }
  }
  if (release.schema.min !== installed.schema.min || release.schema.max !== installed.schema.max) {
    return { code: "SchemaChanged", message: "Review database schema changes." }
  }
  if (changed("database")) return { code: "Database", message: "Review database connection limits." }
  if (changed("outbound")) return { code: "Network", message: "Review network access." }
  if (added.length || removed.length) return { code: "Permissions", message: "Review permission changes." }
  if (changed("settings")) return { code: "Settings", message: "Review settings." }
  if (changed("uses")) return { code: "Links", message: "Review app links." }
  if (withoutPresentation(release.manifest) !== withoutPresentation(installed.manifest)) {
    return { code: "Changes", message: "Review app changes." }
  }

  return null
}

/**
 * Why a reviewed update plan needs the owner after all, or `""`: the release stops serving a linked operation, or a
 * provider the app holds a grant to now comes from another publisher.
 * @internal
 */
export const linkHold = (plan: Pick<typeof Review.Type, "uses" | "warnings">) =>
  plan.warnings.length || plan.uses.some((use) => use.previousPublisher !== undefined)
    ? "App links changed. Review the release."
    : ""

const empty: typeof Updates.Type = {
  format: 1,
  at: 0,
  policy: { mode: "manual", frequency: 6, hour: 3, zone: "UTC", overrides: [] },
  platform: platformVersion,
  approval: "0".repeat(64),
  scheduled: false,
  items: [],
  errors: [],
  failures: []
}
const lock = Schema.Struct({ grants: Schema.Array(Schema.String), revision: Schema.Int, status: Schema.String })
const resolve = (policy: Policy, slug: string) => policy.overrides.find((entry) => entry.slug === slug)
const file = "updates.json"
const journal = "updating.json"
const batch = Schema.Struct({
  format: Schema.Literal(1),
  approval: Updates.fields.approval,
  items: Updates.fields.items,
  plan: Schema.NullOr(Review)
})
const cache = (item: Pick<Item, "digest">) => "updates/" + item.digest + ".json"

// Automatic updates stop retrying a release after its last allowed attempt. An owner approval still applies it.
const exhausted = (updates: typeof Updates.Type, item: Pick<Item, "digest">) =>
  updates.failures.some((failure) => failure.digest === item.digest && failure.attempts >= updateAttempts)

const describe = (failure: unknown) => isHostError(failure) ? failure.message : "The update stopped unexpectedly."

const unreadable = (name: string) =>
  new HostStateInvalid({ message: "Cannot read " + name + " in the installation directory.", file: name })

const unwritable = (name: string) =>
  new HostStateInvalid({ message: "Cannot update " + name + " in the installation directory.", file: name })

const present = (name: string) =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    return yield* fs.exists(name)
  }).pipe(Effect.mapError(() => unreadable(name)))

const removeJournal = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  yield* fs.remove(journal)
}).pipe(Effect.mapError(() => unwritable(journal)))

// The operator answers doctor with the app's lock row.
const doctor = (host: OperatorHost, slug: string) =>
  host.request({ action: "doctor", slug }).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(lock)),
    Effect.catchTag(
      "SchemaError",
      () => Effect.fail(new HostStateInvalid({ message: "Unexpected application operator response." }))
    )
  )

/**
 * The saved app update queue.
 * @internal
 */
export const readUpdates = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  if (!(yield* present(file))) return empty
  return yield* fs.readFileString(file).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(Updates))),
    Effect.mapError(() => new HostStateInvalid({ message: "Cannot read the application update plan.", file }))
  )
})

const scan = Effect.fnUntraced(function*(host: OperatorHost, state: State, previous: typeof Updates.Type) {
  const fs = yield* FileSystem.FileSystem
  yield* fs.makeDirectory("updates", { recursive: true, mode: 0o700 }).pipe(
    Effect.mapError(() => unwritable("updates"))
  )
  const { policy } = previous
  const items: Array<Item> = []
  const errors: Array<string> = []
  for (const app of state.managed) {
    if (app.status !== "active") continue
    const { slug, id, current, revision } = { ...app, current: app.version }
    const override = resolve(policy, slug)
    const mode = override?.mode ?? policy.mode
    const result = yield* Effect.gen(function*() {
      const installed = yield* active("state/applications/" + host.project + "/" + id)
      if (!installed?.app.managed || installed.app.project !== host.project) return
      const old = yield* readSigned(installed.dir + "/release.json")
      const repository = override?.repository ||
        (slug === "tide" && old.publisher === tidePublisher ? "envoyos/tide" : "")
      if (!repository) return
      const candidate = yield* latest(repository, slug, old.publisher, current, mode)
      if (!candidate) return
      const { release, digest, source } = candidate
      const row = yield* doctor(host, slug)
      if (row.revision !== revision) return yield* new ReviewChanged({ message: "App changed" })
      const { added, removed, retained } = permissionChanges(row.grants, release.manifest.capabilities)
      const blocked = holdReason({
        mode,
        ready: app.healthy && (app.running || !!app.sleeping),
        grants: row.grants,
        installed: old.release,
        release
      })
      yield* writeText(cache({ digest }), source)
      items.push({
        slug,
        id,
        current,
        revision,
        version: release.version,
        source: repository,
        digest,
        notes: release.notes ?? "",
        grants: retained,
        required: added,
        removed,
        blocked,
        automatic: !blocked && permits(mode, current, release.version),
        minimum: release.platform?.minimum ?? "",
        maximum: release.platform?.maximum ?? ""
      })
    }).pipe(Effect.result)
    if (result._tag === "Failure") {
      yield* Effect.logWarning("Application update check failed", { slug, failure: result.failure })
      errors.push("Couldn’t check updates for " + slug + ". " + describe(result.failure))
    }
  }
  const at = yield* Clock.currentTimeMillis
  const approval = sha256Hex(JSON.stringify({ items, at, policy, platformVersion }))
  yield* write(file, {
    format: 1,
    policy,
    items,
    errors,
    at,
    approval,
    scheduled: false,
    platform: platformVersion,
    failures: previous.failures.slice(-128)
  })
})

const nextPlan = Effect.fnUntraced(function*(host: OperatorHost, state: State, item: Item) {
  const fs = yield* FileSystem.FileSystem
  const { slug, id, revision } = item
  const app = state.managed.find((row) => row.id === id)
  const row = yield* doctor(host, slug)
  if (
    !app?.healthy || !(app.running || app.sleeping) || app.version !== item.current || row.status !== "active" ||
    revision !== row.revision || item.blocked
  ) {
    return yield* new ReviewChanged({ message: "Installation changed. Check updates again." })
  }
  const { release, digest } = yield* readSigned(cache(item))
  if (
    digest !== item.digest || release.version !== item.version || release.manifest.id !== slug || !compatible(release)
  ) return yield* new ReviewChanged({ message: "The verified release changed." })
  const plan = yield* perform(
    host,
    {
      action: "review",
      source: yield* fs.readFileString(cache(item)).pipe(Effect.mapError(() => unreadable(cache(item)))),
      label: new URL(app.origin).hostname.split(".")[0],
      grants: release.manifest.capabilities.optional.filter((key) => row.grants.includes(key))
    },
    state,
    false
  )
  if (
    !plan || plan.id !== id || plan.revision !== revision || plan.grants.length !== row.grants.length ||
    plan.grants.some((key) => !row.grants.includes(key))
  ) return yield* new ReviewChanged({ message: "Permissions changed. Review the release." })

  // Core keeps the owner's link choices when a review sends none, so only a change it reports needs the owner.
  const links = linkHold(plan)
  if (links) return yield* new ReviewChanged({ message: links })

  return plan
})

const applyBatch = Effect.fnUntraced(
  function*(host: OperatorHost, state: State, updates: typeof Updates.Type, automatic: boolean) {
    const fs = yield* FileSystem.FileSystem
    const { approval } = updates
    const pending = yield* present(journal)
    const selected = updates.items.filter((item) =>
      !item.blocked && (!automatic || item.automatic && !exhausted(updates, item))
    )
    if (!pending && !selected.length) {
      return yield* new HostPrecondition({
        message: "No eligible updates.",
        next: "Review permissions and compatibility."
      })
    }
    let work: typeof batch.Type = pending
      ? yield* fs.readFileString(journal).pipe(
        Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(batch))),
        Effect.mapError(() => new HostStateInvalid({ message: "Cannot read the update journal.", file: journal }))
      )
      : { format: 1 as const, approval, items: selected, plan: null }
    if (work.approval !== approval) {
      return yield* new HostPrecondition({
        message: "An interrupted update is pending.",
        next: "Finish the interrupted update first."
      })
    }
    yield* invalidateKit
    yield* write(journal, work)
    let failures = updates.failures
    while (work.items.length) {
      const item = work.items[0]
      const step = yield* Effect.gen(function*() {
        const restore = yield* readRestore("state/applications/" + host.project + "/" + item.id)
        if (restore && restoreActive(restore.receipt.stage)) {
          return yield* new RecoveryRefused({ message: "Finish recovery first.", reason: "InProgress" })
        }
        const plan = work.plan ?? (yield* nextPlan(host, state, item))
        yield* write(journal, { ...work, plan })
        yield* perform(
          host,
          { action: "apply", approval: plan.approval, publisher: plan.publisher, settings: {} },
          { ...state, review: plan },
          true
        )
      }).pipe(Effect.result)
      if (step._tag === "Failure") {
        yield* Effect.logError("Application update step failed", { slug: item.slug, failure: step.failure })

        const message = describe(step.failure)
        const attempts = (failures.find((failure) => failure.digest === item.digest)?.attempts ?? 0) + 1
        const next = attempts >= updateAttempts
          ? "Paused after " + attempts + " attempts. Check the app, then apply the update yourself."
          : "Automatic updates try again at the next window."
        yield* write(file, {
          ...updates,
          scheduled: false,
          items: work.items,
          failures: [
            ...failures.filter((failure) => failure.digest !== item.digest),
            { digest: item.digest, attempts, at: yield* Clock.currentTimeMillis, message }
          ].slice(-128),
          errors: ["Update of " + item.slug + " failed. " + message + " " + next]
        })
        yield* removeJournal
        return yield* new HostPrecondition({
          message: "Update stopped at " + item.slug + ". " + message,
          next: "Check the app's health and logs in Console before retrying."
        })
      }
      failures = failures.filter((failure) => failure.digest !== item.digest)
      work = { format: 1, approval, items: work.items.slice(1), plan: null }
      yield* write(journal, work)
    }
    yield* write(file, { ...updates, at: 0, items: [], scheduled: false, errors: [], failures })
    yield* removeJournal
  }
)

/**
 * Queue or apply an app update request.
 * @internal
 */
export const update = Effect.fnUntraced(
  function*(host: OperatorHost, state: State, request: typeof UpdateRequest.Type) {
    const updates = yield* readUpdates
    if (yield* present(journal)) {
      return yield* new HostBusy({ message: "An update is still running.", operation: "update" })
    }
    switch (request.action) {
      case "unschedule":
        return yield* write(file, { ...updates, scheduled: false })
      case "policy": {
        const policy = request.policy
        if (
          new Set(policy.overrides.map((item) => item.slug)).size !== policy.overrides.length ||
          !(yield* Effect.isSuccess(Effect.try(() => inWindow(policy, 0))))
        ) return yield* new HostUsage({ message: "Check the timezone and application overrides." })
        return yield* write(file, { ...empty, policy, failures: updates.failures })
      }
      case "scan":
        return yield* scan(host, state, updates)
      case "updates":
        if (
          request.approval !== updates.approval || updates.platform !== platformVersion ||
          !updates.items.some((item) => !item.blocked)
        ) return yield* new ReviewChanged({ message: "Review the latest update plan." })
        if (request.scheduled) return yield* write(file, { ...updates, scheduled: true })
        return yield* applyBatch(host, state, updates, false)
    }
  }
)

/**
 * Run due app updates in the maintenance window.
 * @internal
 */
export const maintenance = Effect.fnUntraced(function*(host: OperatorHost, state: State) {
  const now = yield* Clock.currentTimeMillis
  const updates = yield* readUpdates
  if (yield* present(journal)) {
    yield* applyBatch(host, state, updates, false)
    return true
  }
  if (
    updates.platform !== platformVersion ||
    (!updates.scheduled && now - updates.at >= updates.policy.frequency * 3600000)
  ) {
    yield* scan(host, state, updates)
    return
  }
  // updates.json is host state, so a zone the runtime does not know fails this tick instead of throwing.
  const due = yield* Effect.try({
    try: () => inWindow(updates.policy, now),
    catch: () => new HostStateInvalid({ message: "The update policy has an unknown time zone.", file })
  })
  if (
    due &&
    (updates.scheduled || updates.items.some((item) => item.automatic && !exhausted(updates, item)))
  ) {
    yield* applyBatch(host, state, updates, !updates.scheduled)
    return true
  }
})
