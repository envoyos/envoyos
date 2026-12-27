/**
 * What the host does with each owner request, rehearsed in memory: deployment reviews and app controls, update scans,
 * provider configuration and domain moves. The domain steps follow `nextDomainStage`, the same rules the host runs.
 * A request the live host would refuse leaves a failed receipt, as it does there.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import type { DeploymentRequest, Request, Review } from "@envoyos/protocol/Agent"
import {
  type Address,
  type DomainRequest,
  type DomainStage,
  type DomainStatus,
  hostsFor,
  nextDomainStage,
  pendingDomain,
  problem,
  recordsFor
} from "@envoyos/protocol/Domains"
import {
  configurationPlan,
  type ConfigurationRequest,
  type HostProviders,
  type InstallationProvider,
  providerLabels,
  runtimeDefaults,
  serviceDefaults
} from "@envoyos/protocol/HostProviders"
import type { UpdateRequest } from "@envoyos/protocol/Updates"
import { Conflict, type Missing } from "@envoyos/sdk/Errors"
import { InstallationId, OwnerId } from "@envoyos/sdk/Identifiers"
import { Result } from "effect"

import { previewId } from "../ids.ts"
import { withLimits } from "../world/diagnostics.ts"
import { catalogApps, catalogCapabilities, digestOf, homeAddress, type Host, publisherDigest } from "../world/host.ts"
import { reviewedUses } from "../world/links.ts"
import { withProviderStep } from "../world/setup.ts"
import type { World } from "../world/World.ts"
import {
  change,
  install,
  remove,
  rollback,
  update,
  withHost,
  withManaged,
  withPlatform,
  withReceipt,
  withReviewedLinks
} from "./installations.ts"

type Outcome = Result.Result<Store.Change<World>, Missing | Conflict>

const hour = 3_600_000

const done = (world: World, action: string, message: string, id?: string): Outcome =>
  Store.change(withReceipt(world, action, message, "complete", id))

const failed = (world: World, action: string, message: string, id?: string): Outcome =>
  Store.change(withReceipt(world, action, message, "failed", id))

const reviewOf = (
  world: World,
  request: Extract<typeof DeploymentRequest.Type, { action: "review" }>
): typeof Review.Type | undefined => {
  const { host } = world.platform
  // A second review of the same plan, with other choices, names it by its approval.
  const current = host?.review && request.source === "review:" + host.review.approval ? host.review : undefined
  const release = host?.updates?.items.find((item) => request.source === "update:" + item.digest)
  const earlier = host?.managed.find((app) => app.rollback && request.source === "review:" + app.rollback.digest)
  const slug = current?.slug ?? release?.slug ?? earlier?.slug ?? request.source
  const label = request.label
  const requests = world.platform.links.filter((link) => link.provider.slug === slug && link.status === "pending")
  const installed = world.platform.installed.find((app) => app.slug === slug)
  const candidate = host?.updates?.items.find((item) => item.slug === slug)
  const kept = host?.managed.find((app) => app.slug === slug && app.status === "removed")
  const index = catalogApps.findIndex((app) => app.slug === slug)
  const entry = catalogApps[index]

  const version = current?.version ?? earlier?.rollback?.version ?? candidate?.version ??
    (installed ? undefined : "1.0.0")
  const name = installed?.name ?? entry?.name

  if (!version || !name) return

  const chosen = catalogCapabilities.optional.filter((grant) => request.grants.includes(grant))
  // As Core's `Uses.carry`: an update that names no links keeps the links and modes the owner holds now.
  const held = world.platform.links.flatMap((link) =>
    link.caller.slug === slug && link.status !== "revoked"
      ? [{ provider: link.provider.slug, kind: link.kind, name: link.name, version: link.version, mode: link.mode }]
      : []
  )

  return {
    // A new app gets the id `install` gives it.
    id: installed?.id ?? kept?.id ?? InstallationId.make(previewId("app", 200 + index)),
    slug,
    revision: installed?.revision ?? 0,
    approval: digestOf("review:" + slug + "@" + version),
    publisher: publisherDigest,
    origin: "https://" + slug + "." + (world.platform.host?.domain ?? homeAddress.domain),
    version,
    image: "ghcr.io/studio-north/" + slug + ":" + version,
    ...catalogCapabilities,
    grants: [...catalogCapabilities.required, ...chosen],
    previous: installed?.grants ?? [],
    digest: digestOf(slug + "@" + version),
    cpu: 0.5,
    memoryMiB: 256,
    schema: { min: 1, max: 3 },
    route: "managed",
    requiredDiskMiB: 512,
    freeDiskMiB: 48_000,
    minimumPool: 2,
    recommendedPool: 3,
    resources: [],
    reinstall: !!kept,
    fields: [],
    official: true,
    description: entry?.description ?? "",
    name: label && label !== slug ? label : name,
    expires: world.now + hour,
    update: !!installed,
    uses: reviewedUses(slug, world.platform.installed, request.links ?? (installed ? held : [])),
    requests: requests.map((link) => ({
      id: link.id,
      caller: link.caller.slug,
      callerName: link.caller.name,
      callerPublisher: publisherDigest,
      kind: link.kind,
      name: link.name,
      version: link.version,
      purpose: link.purpose,
      confirmable: true,
      ...link.title && { title: link.title },
      ...link.risk && { risk: link.risk },
      ...link.approval && { approval: link.approval }
    })),
    confirm: (request.confirm ?? []).filter((id) => requests.some((link) => link.id === id)),
    warnings: []
  }
}

// A paused app answers no health check, so Core lists it as not healthy.
const withHealth = (world: World, id: string, healthy: boolean): World =>
  withPlatform(world, {
    installed: world.platform.installed.map((app) => app.id === id ? { ...app, healthy } : app)
  })

const deployment = (world: World, request: typeof DeploymentRequest.Type, id: string): Outcome => {
  const { faults, host } = world.platform
  const managed = "id" in request ? host?.managed.find((app) => app.id === request.id) : undefined

  switch (request.action) {
    case "review": {
      if (faults.install) {
        return failed(world, "review", "The image failed its checks. Its signature does not match the publisher.", id)
      }
      const review = reviewOf(world, request)
      if (!review) {
        return failed(world, "review", "Preview installs the catalog's apps. Choose one from the catalog.", id)
      }

      return done(withHost(world, (host) => ({ ...host, review })), "review", "Review ready.", id)
    }
    case "decline":
      return done(withHost(world, (host) => ({ ...host, review: null })), "decline", "Review declined.", id)
    case "apply": {
      const review = world.platform.host?.review
      if (!review || review.approval !== request.approval) {
        return failed(world, "apply", "This review has changed. Review the app again.", id)
      }
      if (faults.install) {
        return failed(world, "apply", "Install of " + review.name + " failed. The app did not start.", id)
      }
      const answered = withHost(world, (host) => ({ ...host, review: null }))
      const managedBefore = host?.managed.find((app) => app.id === review.id)
      const applied = review.update
        ? review.version === managedBefore?.rollback?.version
          ? rollback(answered, review.id)
          : update(answered, review.id, review.grants)
        : install(world, review.slug, "apply", review.grants)

      return Result.map(applied, (change) => ({ ...change, world: withReviewedLinks(change.world, review) }))
    }
    case "install": {
      const action = "install " + request.slug
      const offer = world.platform.host?.catalog.find((app) => app.slug === request.slug)?.install
      const review = offer?.digest === request.digest
        ? reviewOf(world, { action: "review", source: request.slug, grants: offer.optional, label: request.label })
        : undefined
      if (!review) {
        return failed(world, action, "The offered release changed. Refresh and check it again.", id)
      }
      if (faults.install) {
        return failed(world, action, "Install of " + review.name + " failed. The app did not start.", id)
      }
      // As the host: another app waiting for this one is a decision the click did not cover.
      if (review.requests.length > 0) {
        return done(
          withHost(world, (host) => ({ ...host, review })),
          action,
          "This install needs your approval. Check the review below.",
          id
        )
      }

      return install(world, request.slug, action, review.grants)
    }
    case "remove":
      if (managed?.status !== "disabled") return failed(world, "remove", "Turn off the app first.", id)

      return remove(world, request.id)
    case "purge": {
      if (managed?.status !== "removed" || request.confirm !== request.slug) {
        return failed(world, "purge", "Uninstall the app first.", id)
      }
      const erased = withHost(world, (host) => ({
        ...host,
        managed: host.managed.filter((app) => app.id !== request.id)
      }))

      return done(erased, "purge", "Deleted " + request.slug + ".", id)
    }
    case "export":
      return done(
        withManaged(world, request.id, (app) => ({ ...app, exportUntil: world.now + hour })),
        "export",
        "Export ready for an hour.",
        id
      )
    case "configure":
      return done(
        withManaged(world, request.id, (app) => ({ ...app, configured: Object.keys(request.settings) })),
        "configure",
        "Settings saved.",
        id
      )
    case "stop":
      return done(
        withHealth(
          withManaged(world, request.id, (app) => ({ ...app, running: false, paused: true })),
          request.id,
          false
        ),
        "stop",
        "Stopped " + request.slug + ".",
        id
      )
    case "disable":
    case "enable": {
      const { action } = request
      const installed = world.platform.installed.find((app) => app.id === request.id)
      if (!installed) return failed(world, action, "This app is not installed.", id)

      return Result.map(change(world, request.id, { action, revision: installed.revision }), (next) => ({
        ...next,
        world: withReceipt(
          next.world,
          action,
          (action === "disable" ? "Turned off " : "Turned on ") + request.slug + ".",
          "complete",
          id
        )
      }))
    }
    case "start":
    case "restart":
    case "repair":
      return done(
        withHealth(
          withManaged(world, request.id, (app) => ({
            ...app,
            running: true,
            healthy: true,
            paused: false,
            sleeping: false
          })),
          request.id,
          true
        ),
        request.action,
        (request.action === "repair" ? "Repaired " : "Started ") + request.slug + ".",
        id
      )
  }
}

const updates = (world: World, request: typeof UpdateRequest.Type, id: string): Outcome => {
  const current = world.platform.host?.updates
  if (!current) return failed(world, request.action, "This host does not manage app updates.", id)

  const set = (patch: Partial<typeof current>) =>
    withHost(world, (host) => ({ ...host, updates: { ...current, ...patch } }))

  switch (request.action) {
    case "policy":
      return done(set({ policy: request.policy }), "policy", "Update policy saved.", id)
    case "scan":
      return done(set({ at: world.now }), "scan", "Checked for app updates.", id)
    case "unschedule":
      return done(set({ scheduled: false }), "unschedule", "Scheduled updates cancelled.", id)
    case "updates": {
      if (request.approval !== current.approval) {
        return failed(world, "updates", "The update set changed. Review it again.", id)
      }
      if (request.scheduled) return done(set({ scheduled: true }), "updates", "Updates scheduled.", id)

      return current.items.reduce<Outcome>(
        (outcome, item) =>
          Result.flatMap(outcome, (step) =>
            Result.map(update(step.world, item.id), (next) => ({
              world: next.world,
              events: [...step.events, ...next.events]
            }))),
        Store.change(world)
      )
    }
  }
}

const withProvider = (
  providers: typeof HostProviders.Type,
  provider: typeof InstallationProvider.Type,
  mode: "managed" | "disabled" | "environment",
  at: number
): typeof HostProviders.Type => {
  const credentials = providers.credentials ?? {
    r2: { configured: false, changedAt: 0 },
    telegram: { configured: false, changedAt: 0 },
    axiom: { configured: false, changedAt: 0 }
  }

  return {
    ...providers,
    [provider]: mode,
    credentials: { ...credentials, [provider]: { configured: mode === "managed", changedAt: at } }
  }
}

const providersAfter = (
  providers: typeof HostProviders.Type,
  request: typeof ConfigurationRequest.Type,
  revision: number,
  at: number
): typeof HostProviders.Type => {
  const { edit } = request
  const next = { ...providers, revision, drift: false }

  switch (edit.action) {
    case "services":
      return { ...next, services: edit.settings }
    case "runtime":
      return { ...next, runtime: edit.settings }
    case "reconcile":
    case "rollback":
      return next
    case "batch":
      return edit.changes.reduce<typeof HostProviders.Type>(
        (current, change) => withProvider(current, change.provider, "managed", at),
        next
      )
    case "provider": {
      if (edit.mode === "test") return providers

      return withProvider(
        next,
        edit.provider,
        edit.mode === "apply" ? "managed" : edit.mode === "disable" ? "disabled" : "environment",
        at
      )
    }
  }
}

const configuration = (world: World, request: typeof ConfigurationRequest.Type): Outcome => {
  const providers = world.platform.host?.providers
  const plan = providers && configurationPlan(providers, request.edit)

  if (!providers || !plan || (plan.restart && !request.approveRestart)) return Result.fail(new Conflict({}))

  const { settings } = world.platform
  const applied = {
    revision: providers.revision,
    runtime: providers.runtime ?? runtimeDefaults,
    services: providers.services ?? serviceDefaults
  }
  // A rollback brings back what the revision before the current one applied.
  const restored = request.edit.action === "rollback"
    ? settings.find((item) => item.revision === providers.revision - 1)
    : undefined
  const after = providersAfter(providers, request, plan.revision, world.now)
  const next = withHost(
    withPlatform(world, { settings: [applied, ...settings] }),
    (host) => ({
      ...host,
      providers: {
        ...after,
        ...restored && { runtime: restored.runtime, services: restored.services },
        history: [{ ...plan, operation: request.operation, at: world.now }, ...providers.history ?? []]
      }
    })
  )

  // The host names the receipt after the edit, as Console matches it to clear the draft.
  const edit = request.edit.action === "provider"
    ? request.edit.provider + " " + request.edit.mode
    : request.edit.action

  const results = request.edit.action === "batch"
    ? request.edit.changes.map(({ provider }) => ({
      provider,
      status: "applied" as const,
      message: providerLabels[provider] + " is ready."
    }))
    : undefined
  const message = results ? "Completed" : plan.changes.join(". ") + "."

  const synced = request.edit.action === "provider" && request.edit.mode !== "test"
    ? withProviderStep(next, request.edit.provider, request.edit.mode === "apply")
    : next

  return Store.change(withReceipt(synced, "configuration " + edit, message, "complete", request.operation, results))
}

const stageMessages: Record<DomainStage, string> = {
  requested: "Preparing the requested addresses.",
  dns: "Add the DNS records below, then check them.",
  tls: "Waiting for trusted HTTPS on every address.",
  ready: "All addresses reached this workspace over HTTPS.",
  switching: "Switching addresses.",
  verify: "Sign in again on the new Console and confirm within 15 minutes.",
  confirmed: "New address confirmed. Save a new recovery kit and update external callbacks.",
  rolledBack: "Original addresses restored."
}

/**
 * The host report with its domain move at `stage`. A confirmed move becomes the workspace's address.
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const withDomainStage = (host: Host, status: DomainStatus, stage: DomainStage, now: number): Host => {
  const next: DomainStatus = {
    ...status,
    stage,
    message: stageMessages[stage],
    revision: status.revision + 1,
    checked: stage === "ready" || stage === "verify" ? now : status.checked,
    ...stage === "dns" && status.automatic && !status.approved
      ? { message: "Approve these DNS changes before continuing." }
      : {},
    ...stage === "ready" ? { approved: status.approved || status.changes.length > 0 } : {},
    ...stage === "switching" ? { switched: now } : {},
    ...stage === "verify" ? { switched: status.switched || now, expires: now + 900_000 } : {}
  }
  if (stage !== "confirmed") return { ...host, domainChange: next }

  const labels = host.managed.map((app) => app.slug)
  const domain = status.address.domain

  return {
    ...host,
    domain,
    domainChange: next,
    ...host.setup && { setup: { ...host.setup, hosts: hostsFor(status.address, labels) } },
    managed: host.managed.map((app) => ({ ...app, origin: "https://" + app.slug + "." + domain }))
  }
}

/**
 * The address the workspace serves now: the last confirmed move's, or the original.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const currentAddress = (host: Host): Address =>
  host.domainChange?.stage === "confirmed" ? host.domainChange.address : homeAddress

const domain = (world: World, request: DomainRequest): Outcome => {
  const host = world.platform.host
  if (!host) return Result.fail(new Conflict({}))

  if (request.step === "stage") {
    if (pendingDomain(host.domainChange) || host.domainChange?.operation === request.operation) {
      return failed(world, "domain", "Refresh the domain plan first.", request.operation)
    }
    const before = currentAddress(host)
    const labels = host.managed.map((app) => app.slug)
    const issue = problem(before, request.address, labels)

    if (issue) return failed(world, "domain", issue, request.operation)

    const automatic = !!request.cloudflare
    const status: DomainStatus = {
      operation: request.operation,
      revision: 0,
      address: request.address,
      before,
      labels,
      owner: OwnerId.make(world.cast.owner.id),
      stage: "requested",
      expires: world.now + 24 * hour,
      message: stageMessages.requested,
      changes: automatic
        ? recordsFor(request.address, labels).map((record) =>
          "Set " + record.type + " for " + record.name + " to " + record.content
        )
        : [],
      checked: 0,
      automatic,
      approved: false,
      switched: 0
    }

    // The first check runs at once. Manual DNS is not in place yet, so the move waits in `dns`.
    return done(
      withHost(world, (current) => withDomainStage(current, status, "dns", world.now)),
      "domain",
      "Domain move staged.",
      request.operation
    )
  }

  const status = pendingDomain(host.domainChange)
  if (!status || status.operation !== request.operation || status.revision !== request.revision) {
    return failed(world, "domain", "This domain review has changed. Refresh Settings.")
  }
  const stage = nextDomainStage(status, request.step, world.now)
  if (!stage) return failed(world, "domain", "This step is unavailable. Refresh Settings.")

  return done(
    withHost(world, (current) => withDomainStage(current, status, stage, world.now)),
    "domain",
    stageMessages[stage]
  )
}

/**
 * Run one owner request on the host. `id` is the receipt id `installations.submit` answers. `Conflict` when the host
 * is offline or the request is stale, as the live server answers.
 * @stability unstable
 * @category transitions
 * @since 0.0.1
 */
export const hostRequest = (world: World, id: string, request: typeof Request.Type): Outcome => {
  const host = world.platform.host
  if (!host || host.offline) return Result.fail(new Conflict({}))

  switch (request.action) {
    case "review":
    case "decline":
    case "apply":
    case "install":
    case "configure":
    case "purge":
    case "start":
    case "stop":
    case "restart":
    case "repair":
    case "disable":
    case "enable":
    case "remove":
    case "export":
      return deployment(world, request, id)
    case "policy":
    case "scan":
    case "updates":
    case "unschedule":
      return updates(world, request, id)
    case "configuration":
      return configuration(world, request)
    case "domain":
      return domain(world, request)
    case "resources": {
      const { cpu, memoryMiB, connections } = request

      return done(
        withHost(world, (host) => withLimits(host, request.id, { cpu, memoryMiB, connections })),
        "resources",
        "Resource limits saved.",
        id
      )
    }
    default:
      // Recovery kits, archives and restore points belong to the data domain's world. The host records them.
      return done(world, request.action, "Request complete.", id)
  }
}
