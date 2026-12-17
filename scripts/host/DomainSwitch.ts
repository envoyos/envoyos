/**
 * Move the registry and each managed deployment together. Replaying either direction repairs a partial switch.
 * @stability unstable
 * @since 0.0.1
 */
import type { Address, DomainStatus } from "@envoyos/protocol/Domains"
import { Effect, FileSystem, Schema } from "effect"

import { checkOrigin, render, workload } from "./AppCompose.ts"
import { docker, type OperatorHost, operatorHost } from "./AppOperator.ts"
import { start } from "./AppStartup.ts"
import { active, root, summary } from "./AppState.ts"
import { renderRoutes } from "./DomainProxy.ts"
import { restart, write } from "./HostProviders.ts"
import { write as save } from "./Installation.ts"
import { managedLabel } from "./RouteProof.ts"

const sql = Effect.fnUntraced(function*(host: OperatorHost, query: string) {
  return yield* docker([
    "exec",
    "-i",
    yield* host.postgres,
    "psql",
    "-XwqAt",
    "-v",
    "ON_ERROR_STOP=1",
    "-U",
    "postgres",
    "-d",
    "workspace"
  ], query)
})

/** @internal */
export const AppRoute = Schema.Struct({
  id: summary.fields.id,
  label: Schema.String.check(Schema.isPattern(/^[a-z0-9-]+$/)),
  running: Schema.Boolean
})

type AppRoute = typeof AppRoute.Type

/** @internal */
export const inventory = Effect.fnUntraced(function*(host: OperatorHost) {
  const fs = yield* FileSystem.FileSystem
  const rows = yield* Schema.decodeUnknownEffect(Schema.Array(summary))(yield* host.request({ action: "list" }))
  const routes: Array<AppRoute> = []
  for (const row of rows) {
    const path = root(host) + "/" + row.id
    const current = yield* active(path)
    const label = managedLabel(host.domain, row.origin)
    if (
      row.pending || row.restoring || row.cleanupPending || !label || !current?.app.managed ||
      current.app.origin !== row.origin || current.app.project !== host.project || current.app.id !== row.id ||
      current.app.issuer !== host.issuer || (yield* fs.exists(path + "/pending"))
    ) {
      return yield* Effect.fail("Finish deployment or recovery of " + row.slug + " before changing addresses.")
    }
    routes.push({ id: row.id, label, running: row.status === "active" && !(yield* fs.exists(path + "/stopped")) })
  }
  return routes.sort((a, b) => a.label.localeCompare(b.label))
})

const fingerprints = "encode(sha256(convert_to(id,'UTF8')),'hex')"

/** @internal */
export const oldKeys = Effect.fnUntraced(function*(host: OperatorHost) {
  const result = yield* sql(host, "SELECT " + fingerprints + " FROM core.passkeys;")
  return result ? result.split("\n") : []
})

/** @internal */
export const retire = Effect.fnUntraced(
  function*(host: OperatorHost, status: DomainStatus, keys: ReadonlyArray<string>) {
    if (!keys.every((key) => /^[a-f0-9]{64}$/.test(key))) return yield* Effect.fail("Invalid credential inventory.")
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

/** @internal */
export const discardTrial = Effect.fnUntraced(
  function*(host: OperatorHost, switched: number, keys: ReadonlyArray<string>) {
    if (!keys.every((key) => /^[a-f0-9]{64}$/.test(key))) return yield* Effect.fail("Invalid credential inventory.")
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

/** @internal */
export const projectDomain = Effect.fnUntraced(function*(address: Address) {
  const text = JSON.stringify(address)
  yield* write("/providers/domain.json", text)
  yield* write("/provider-origin/domain.json", text)
})

/** @internal */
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
        return yield* Effect.fail("Restore the matching deployment for " + entry.label + ".")
      }
      const { dir } = current
      const app = { ...current.app, origin: "https://" + entry.label + "." + target.domain, issuer: next.issuer }
      if (app.static) {
        yield* save(dir + "/deployment.json", app)
        yield* docker(["exec", edge, "rm", "-f", "/tmp/routes/" + workload(app) + ".caddy"])
      } else {
        yield* render(
          dir,
          app,
          yield* fs.readFileString(dir + "/credential"),
          yield* fs.readFileString(path + "/postgres")
        )
      }
      if (entry.running) {
        yield* start(next, dir, app)
        if (!back) yield* checkOrigin(app)
      }
    }
    return next
  }
)
