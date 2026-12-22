/**
 * Move the registry and each managed deployment together. Replaying either direction repairs a partial switch.
 * @stability unstable
 * @since 0.0.1
 */
import type { Address, DomainStatus } from "@envoyos/protocol/Domains"
import { Effect, FileSystem, Schema } from "effect"

import { checkOrigin, render, workload } from "./AppCompose.ts"
import { type OperatorHost, operatorHost } from "./AppOperator.ts"
import { start } from "./AppStartup.ts"
import { active, root, summary } from "./AppState.ts"
import { docker, psql } from "./Docker.ts"
import { renderRoutes } from "./DomainProxy.ts"
import { HostPrecondition, HostStateInvalid, RecoveryRefused } from "./HostError.ts"
import { restart, write } from "./HostProviders.ts"
import { domainRecord } from "./Installation.ts"
import { managedLabel } from "./RouteProof.ts"
import { write as save } from "./StateFile.ts"

const sql = Effect.fnUntraced(function*(host: OperatorHost, query: string) {
  return yield* psql(yield* host.postgres, "workspace", query, { user: "postgres" })
})

/**
 * An app's route label and whether it runs.
 * @internal
 */
export const AppRoute = Schema.Struct({
  id: summary.fields.id,
  label: Schema.String.check(Schema.isPattern(/^[a-z0-9-]+$/)),
  running: Schema.Boolean
})

type AppRoute = typeof AppRoute.Type

/**
 * The routes of every installed application.
 * @internal
 */
export const inventory = Effect.fnUntraced(function*(host: OperatorHost) {
  const fs = yield* FileSystem.FileSystem
  const rows = yield* Schema.decodeUnknownEffect(Schema.Array(summary))(yield* host.request({ action: "list" })).pipe(
    Effect.mapError(() => new HostStateInvalid({ message: "The server returned an unreadable application list." }))
  )
  const routes: Array<AppRoute> = []
  for (const row of rows) {
    const path = root(host) + "/" + row.id
    const current = yield* active(path)
    const label = managedLabel(host.domain, row.origin)
    const [pending, stopped] = yield* Effect.all([fs.exists(path + "/pending"), fs.exists(path + "/stopped")]).pipe(
      Effect.mapError(() => new HostStateInvalid({ message: "Cannot read the state of " + row.slug + ".", file: path }))
    )
    if (
      row.pending || row.restoring || row.cleanupPending || !label || !current?.app.managed ||
      current.app.origin !== row.origin || current.app.project !== host.project || current.app.id !== row.id ||
      current.app.issuer !== host.issuer || pending
    ) {
      return yield* new HostPrecondition({
        message: "Finish deployment or recovery of " + row.slug + " before changing addresses.",
        next: "Open " + row.slug + " in Console and finish its pending change."
      })
    }
    routes.push({ id: row.id, label, running: row.status === "active" && !stopped })
  }
  return routes.sort((a, b) => a.label.localeCompare(b.label))
})

const fingerprints = "encode(sha256(convert_to(id,'UTF8')),'hex')"

/**
 * Fingerprints of the passkeys registered before a domain change.
 * @internal
 */
export const oldKeys = Effect.fnUntraced(function*(host: OperatorHost) {
  const result = yield* sql(host, "SELECT " + fingerprints + " FROM core.passkeys;")
  return result ? result.split("\n") : []
})

/**
 * Remove the passkeys bound to the old domain.
 * @internal
 */
export const retire = Effect.fnUntraced(
  function*(host: OperatorHost, status: DomainStatus, keys: ReadonlyArray<string>) {
    if (!keys.every((key) => /^[a-f0-9]{64}$/.test(key))) {
      return yield* new HostStateInvalid({ message: "Invalid credential inventory." })
    }
    const discard = keys.length
      ? "DELETE FROM core.passkeys WHERE " + fingerprints + " IN ('" + keys.join("','") + "');"
      : ""
    yield* sql(
      host,
      [
        "BEGIN;",
        "DELETE FROM core.session_families WHERE verified <= " + status.switched + ";",
        "DELETE FROM core.authorization_codes;",
        "DELETE FROM core.passkey_challenges;",
        "DELETE FROM integrations.authorizations;",
        "UPDATE core.devices SET revoked = true WHERE NOT revoked;",
        "UPDATE core.workspace_grants SET revoked = true WHERE NOT revoked;",
        "UPDATE core.invitations SET revoked = true WHERE NOT revoked;",
        discard,
        "COMMIT;"
      ].join("\n")
    )
  }
)

/**
 * Remove passkeys registered during a domain trial that was not kept.
 * @internal
 */
export const discardTrial = Effect.fnUntraced(
  function*(host: OperatorHost, switched: number, keys: ReadonlyArray<string>) {
    if (!keys.every((key) => /^[a-f0-9]{64}$/.test(key))) {
      return yield* new HostStateInvalid({ message: "Invalid credential inventory." })
    }
    const keep = keys.length ? " WHERE " + fingerprints + " NOT IN ('" + keys.join("','") + "')" : ""
    yield* sql(
      host,
      [
        "BEGIN;",
        "DELETE FROM core.session_families WHERE verified > " + switched + ";",
        "DELETE FROM core.authorization_codes;",
        "DELETE FROM core.passkey_challenges;",
        "DELETE FROM core.passkeys" + keep + ";",
        "COMMIT;"
      ].join("\n")
    )
  }
)

/**
 * Write the active domain record for the agent and the provider origin.
 * @internal
 */
export const projectDomain = Effect.fnUntraced(function*(address: Address) {
  const text = JSON.stringify(address)
  yield* write(domainRecord.agent, text)
  yield* write("/provider-origin/domain.json", text)
})

/**
 * Move the edge and app routes to the new address, or back.
 * @internal
 */
export const switchRoutes = Effect.fnUntraced(
  function*(host: OperatorHost, status: DomainStatus, apps: ReadonlyArray<AppRoute>, back: boolean) {
    const fs = yield* FileSystem.FileSystem
    const target = back ? status.before : status.address
    const previous = back ? status.address : status.before
    const next = yield* operatorHost(host.project, target.domain, true)
    const edge = yield* host.edge

    // These identifiers have passed the strict UUID, DNS label and domain decoders.
    const updates = apps.map(({ id, label }) =>
      "UPDATE core.installations SET origin='https://" + label + "." + target.domain + "' WHERE id='" + id +
      "' AND origin='https://" + label + "." + previous.domain + "';"
    )
    yield* sql(
      host,
      ["BEGIN;", "LOCK TABLE core.installations IN SHARE ROW EXCLUSIVE MODE;", ...updates, "COMMIT;"].join("\n")
    )
    yield* projectDomain(target)
    yield* restart(host.server)
    yield* renderRoutes(next)

    for (const entry of apps) {
      const path = root(host) + "/" + entry.id
      const current = yield* active(path)
      if (!current || !current.app.managed || current.app.id !== entry.id || current.app.project !== host.project) {
        return yield* new RecoveryRefused({
          message: "Restore the matching deployment for " + entry.label + ".",
          reason: "Mismatch"
        })
      }
      const { dir } = current
      const app = { ...current.app, origin: "https://" + entry.label + "." + target.domain, issuer: next.issuer }
      if (app.static) {
        yield* save(dir + "/deployment.json", app)
        yield* docker(["exec", edge, "rm", "-f", "/tmp/routes/" + workload(app) + ".caddy"])
      } else {
        const [credential, postgres] = yield* Effect.all([
          fs.readFileString(dir + "/credential"),
          fs.readFileString(path + "/postgres")
        ]).pipe(
          Effect.mapError(() =>
            new HostStateInvalid({ message: "Cannot read the credentials of " + entry.label + ".", file: path })
          )
        )
        yield* render(dir, app, credential, postgres)
      }
      if (entry.running) {
        yield* start(next, dir, app)
        if (!back) yield* checkOrigin(app)
      }
    }
    return next
  }
)
