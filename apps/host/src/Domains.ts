/**
 * A durable domain operation. The old route set stays authoritative until the staged Console calls back.
 * @stability unstable
 * @since 0.0.1
 */
import { secretHex } from "@envoyos/crypto/Random"
import {
  DomainName,
  type DomainRequest,
  DomainStatus,
  hostsFor,
  nextDomainStage,
  pendingDomain,
  problem
} from "@envoyos/protocol/Domains"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { Clock, Effect, FileSystem, Redacted, Schema } from "effect"
import { isIP } from "node:net"

import type { OperatorHost } from "./AppOperator.ts"
import { composeService, docker } from "./Docker.ts"
import { checkDns, cloudflare, DnsEdit, reconcileDns, reviewDns } from "./DomainDns.ts"
import { certificates, renderRoutes, startConnector, stopConnector } from "./DomainProxy.ts"
import { AppRoute, discardTrial, inventory, oldKeys, projectDomain, retire, switchRoutes } from "./DomainSwitch.ts"
import { HostStateInvalid, HostUsage, isHostError, RemoteUnavailable, ReviewChanged } from "./HostError.ts"
import { proveRoutes } from "./RouteProof.ts"
import { currentAddress } from "./Setup.ts"
import { write } from "./StateFile.ts"

// The journal holds provider tokens. File mode is the protection; the recovery kit is encrypted.
const pending = "domain.pending"
const latest = "domain.latest"
const journal = Schema.Struct({
  status: DomainStatus,
  apps: Schema.Array(AppRoute),
  keys: Schema.Array(Schema.String),
  changes: Schema.Array(DnsEdit),
  credentials: Schema.optionalKey(Schema.Struct({ zone: Schema.String, token: Schema.String })),
  connector: Schema.optionalKey(Schema.String),
  decision: Schema.Literals(["open", "rollback", "commit"])
})
type Journal = typeof journal.Type

const read = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  if (!(yield* fs.exists(pending))) return
  return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(journal))(yield* fs.readFileString(pending))
}).pipe(Effect.mapError(() => new HostStateInvalid({ message: "Cannot read the domain journal.", file: pending })))

/**
 * The current domain change status, if any.
 * @internal
 */
export const domainStatus = Effect.gen(function*() {
  const active = yield* read
  if (active) return active.status
  return yield* Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    if (!(yield* fs.exists(latest))) return
    return yield* Schema.decodeUnknownEffect(Schema.fromJsonString(DomainStatus))(yield* fs.readFileString(latest))
  }).pipe(Effect.mapError(() => new HostStateInvalid({ message: "Cannot read the last domain change.", file: latest })))
})

const save = Effect.fnUntraced(function*(entry: Journal, update: Partial<DomainStatus> = {}) {
  const next = { ...entry, status: { ...entry.status, ...update, revision: entry.status.revision + 1 } }
  yield* write(pending, next, 0o600)
  return next
})

const stage = Effect.fnUntraced(
  function*(host: OperatorHost, owner: OwnerId, input: Extract<DomainRequest, { step: "stage" }>) {
    const before = yield* currentAddress
    const apps = yield* inventory(host)
    const labels = apps.map((item) => item.label)
    const address = input.address
    const issue = problem(before, address, labels)
    if (issue) return yield* new HostUsage({ message: issue })
    if (!isIP(address.target) && !Schema.is(DomainName)(address.target)) {
      return yield* new HostUsage({ message: "Supply a valid IP address or DNS name." })
    }
    if (
      input.current !== hostsFor(before)[0] ||
      labels.join() !== [...input.labels].sort((a, b) => a.localeCompare(b)).join()
    ) {
      return yield* new ReviewChanged({ message: "The installation changed. Refresh the plan." })
    }
    const reuse = before.transport === "tunnel" && before.target === address.target
    if (input.connector && address.transport !== "tunnel") {
      return yield* new HostUsage({ message: "Choose a tunnel first." })
    }
    if (address.transport === "tunnel" && !reuse && !input.connector) {
      return yield* new HostUsage({ message: "Supply the connector token for this tunnel." })
    }
    if (address.domain === before.domain && input.cloudflare) {
      return yield* new HostUsage({ message: "Use manual DNS when keeping the existing base domain." })
    }
    const now = yield* Clock.currentTimeMillis
    return yield* save({
      status: {
        operation: input.operation,
        owner,
        labels,
        address,
        before,
        revision: 0,
        stage: "requested",
        automatic: !!input.cloudflare,
        approved: false,
        checked: 0,
        switched: 0,
        changes: [],
        expires: now + 86400000,
        message: "Preparing the requested addresses."
      },
      apps,
      keys: [],
      changes: [],
      decision: "open",
      ...(input.cloudflare ? { credentials: input.cloudflare } : {}),
      ...(input.connector && !reuse ? { connector: input.connector } : {})
    })
  }
)

const prove = Effect.fnUntraced(function*(host: OperatorHost, status: DomainStatus) {
  const { address, labels } = status
  const names = yield* checkDns(address, labels, "check-" + secretHex().slice(0, 16))
  yield* proveRoutes({ ...host, domain: address.domain }, names)
})

const finish = Effect.fnUntraced(function*(host: OperatorHost, entry: Journal) {
  const fs = yield* FileSystem.FileSystem
  const { status } = entry
  const { before, address, labels } = status
  const commit = entry.decision === "commit"
  const kept = commit ? address : before
  const removed = commit ? before : address
  let message = commit
    ? "New address confirmed. Save a new recovery kit and update external callbacks."
    : "Original addresses restored."

  if (!commit && status.switched) {
    yield* discardTrial(host, status.switched, entry.keys)
    yield* switchRoutes(host, status, entry.apps, true)
    // A later retry of DNS cleanup must leave sessions on the restored Home alone.
    yield* save(entry, { switched: 0 })
  }

  yield* renderRoutes(host)
  yield* certificates(host, labels, kept)
  if (removed.transport === "tunnel" && removed.target !== kept.target) yield* stopConnector(host, removed)

  if (commit) {
    yield* retire(host, status, entry.keys)
  } else if (entry.credentials && status.approved) {
    const result = yield* Effect.result(
      Effect.flatMap(
        cloudflare(Redacted.make(entry.credentials)),
        (client) => reconcileDns(client, status.operation, entry.changes, true)
      )
    )
    if (result._tag === "Failure" || result.success.length) {
      message += " Review Cloudflare records manually. Cleanup was incomplete."
    }
  }
  if (!commit && !entry.credentials) message += " Remove any new manual DNS and proxy routes."

  yield* write(latest, {
    ...status,
    stage: commit ? "confirmed" : "rolledBack",
    message,
    revision: status.revision + 1
  })
  yield* fs.remove(pending).pipe(
    Effect.mapError(() => new HostStateInvalid({ message: "Cannot close the domain journal.", file: pending }))
  )
})

const rollback = Effect.fnUntraced(function*(host: OperatorHost, entry: Journal) {
  yield* finish(host, yield* save({ ...entry, decision: "rollback" }, { message: "Restoring the previous addresses." }))
})

const check = Effect.fnUntraced(function*(host: OperatorHost, original: Journal, approve: boolean) {
  let entry = original
  const { address, labels } = entry.status
  const result = yield* Effect.gen(function*() {
    if (entry.credentials && !entry.status.approved) {
      const client = yield* cloudflare(Redacted.make(entry.credentials))
      if (!approve) {
        const changes = yield* reviewDns(client, address, labels)
        if (changes.length) {
          yield* save(
            { ...entry, changes },
            {
              stage: "dns",
              changes: changes.map((row) =>
                (row.before
                  ? "Change " + row.name + " from " + row.before.content + " to "
                  : "Set " + row.type + " for " + row.name + " to ") +
                row.content
              ),
              message: "Approve these DNS changes before continuing."
            }
          )
          return
        }
      }
      entry = yield* save(entry, { approved: true })
    }
    if (entry.connector) yield* startConnector(host, address, Redacted.make(entry.connector))
    if (entry.credentials && entry.changes.length) {
      const client = yield* cloudflare(Redacted.make(entry.credentials))
      yield* reconcileDns(client, entry.status.operation, entry.changes, false)
    }
    entry = yield* save(entry, { stage: "dns", message: "Checking DNS." })
    const names = yield* checkDns(address, labels, "check-" + secretHex().slice(0, 16))
    entry = yield* save(entry, { stage: "tls", message: "Waiting for trusted HTTPS on every address." })
    yield* renderRoutes(host, address)
    yield* certificates(host, labels, entry.status.before, address)
    yield* proveRoutes({ ...host, domain: address.domain }, names)
    yield* save(entry, {
      stage: "ready",
      message: "All addresses reached this workspace over HTTPS.",
      checked: yield* Clock.currentTimeMillis
    })
  }).pipe(Effect.result)
  if (result._tag === "Failure") {
    const failure = result.failure
    if (!isHostError(failure)) yield* Effect.logError("Domain check failed.", failure)
    yield* save(entry, {
      message: isHostError(failure) ? failure.message : "Check the DNS provider, certificates and route configuration."
    })
    return yield* Effect.fail(failure)
  }
})

/**
 * Run one step of a domain change.
 * @internal
 */
export const runDomain = Effect.fnUntraced(function*(host: OperatorHost, owner: OwnerId, input: DomainRequest) {
  const entry = yield* read
  if (input.step === "stage") {
    if (entry || (yield* domainStatus)?.operation === input.operation) {
      return yield* new ReviewChanged({ message: "Refresh the domain plan first." })
    }
    return yield* check(host, yield* stage(host, owner, input), false)
  }
  const now = yield* Clock.currentTimeMillis
  if (
    !entry || entry.status.owner !== owner || entry.status.operation !== input.operation ||
    entry.status.revision !== input.revision || entry.decision !== "open"
  ) return yield* new ReviewChanged({ message: "This domain review has changed. Refresh Settings." })
  const { status } = entry
  const next = nextDomainStage(status, input.step, now)
  if (next === "rolledBack") return yield* rollback(host, entry)
  if (next === "confirmed") {
    yield* prove(host, status)
    yield* finish(host, yield* save({ ...entry, decision: "commit" }, { message: "Completing the move." }))
    return
  }
  if (next === "verify") {
    yield* prove(host, status)
    if (!Schema.toEquivalence(Schema.Array(AppRoute))(yield* inventory(host), entry.apps)) {
      return yield* new ReviewChanged({ message: "Installed applications changed. Cancel and start again." })
    }
    const moving = yield* save(
      { ...entry, keys: yield* oldKeys(host) },
      { stage: "switching", switched: yield* Clock.currentTimeMillis, message: "Switching addresses." }
    )
    const result = yield* Effect.gen(function*() {
      const next = yield* switchRoutes(host, status, entry.apps, false)
      yield* prove(next, status)
    }).pipe(Effect.result)
    if (result._tag === "Failure") {
      yield* Effect.logError("Address switch failed.", result.failure)
      yield* rollback(host, moving)
      return yield* new RemoteUnavailable({
        message: "The new server or an installed app failed its checks. Original addresses restored.",
        url: "https://" + hostsFor(status.address)[0]
      })
    }
    const switched = yield* Clock.currentTimeMillis
    yield* save(moving, {
      stage: "verify",
      checked: switched,
      expires: switched + 900000,
      message: "Sign in again on the new Console and confirm within 15 minutes."
    })
    return
  }
  if (next === "ready") return yield* check(host, entry, input.step === "approve")
  return yield* new ReviewChanged({ message: "This step is unavailable. Refresh Settings." })
})

/**
 * Continue or expire a domain change in progress.
 * @internal
 */
export const resumeDomain = Effect.fnUntraced(function*(host: OperatorHost) {
  const entry = yield* read
  const now = yield* Clock.currentTimeMillis
  if (entry) {
    if (entry.decision !== "open") return yield* finish(host, entry)
    if (entry.status.stage === "switching" || entry.status.expires <= now) yield* rollback(host, entry)
    return
  }

  const status = yield* domainStatus
  if (!status || pendingDomain(status)) return
  const address = yield* currentAddress
  if (address.target === "existing") return
  // Dokploy recovers the authoritative settings volume, while its read-only edge projection starts empty.
  const fs = yield* FileSystem.FileSystem
  const edgeFile = "/provider-origin/domain.json"
  const projected = yield* Effect.gen(function*() {
    return (yield* fs.exists(edgeFile)) ? yield* fs.readFileString(edgeFile) : null
  }).pipe(Effect.mapError(() => new HostStateInvalid({ message: "Cannot read the edge domain.", file: edgeFile })))
  if (projected !== JSON.stringify(address)) {
    yield* projectDomain(address)
    yield* renderRoutes(host)
  }
  if (now - status.checked < 43200000) return
  const result = yield* Effect.result(Effect.gen(function*() {
    const labels = (yield* inventory(host)).map((app) => app.label)
    yield* prove(host, { ...status, address, labels })
  }))
  const prefix = status.message.split(" HTTPS recheck")[0]
  yield* write(latest, {
    ...status,
    checked: now,
    message: prefix + (result._tag === "Failure" ?
      " HTTPS recheck failed. Check renewal, forwarding and DNS for all active names." :
      " HTTPS recheck passed for all active names.")
  })
})

/**
 * Roll back a domain change interrupted while switching.
 * @internal
 */
export const recoverDomain = Effect.fnUntraced(function*(project: string) {
  const entry = yield* read
  if (
    !entry || entry.decision === "commit" || !(entry.status.stage === "switching" ||
      (entry.status.stage === "verify" && entry.status.expires <= (yield* Clock.currentTimeMillis)))
  ) return
  yield* projectDomain(entry.status.before)
  const server = yield* composeService(project, "server", { all: true })
  if (/^[a-f0-9]{64}$/.test(server)) yield* docker(["start", server])
})
