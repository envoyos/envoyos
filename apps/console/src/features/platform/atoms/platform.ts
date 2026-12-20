/**
 * Platform projections for the current route.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { DeviceId } from "@envoyos/sdk/Identifiers"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import type { Projection } from "../../../atoms/context.ts"
import { installationRow } from "../model/installation.ts"

/** @internal */
export const installationsAtom = EnvoyosApiClient.query("installations", "list", {
  reactivityKeys: queryKeys.platform.list
})
  .pipe(Atom.refreshOnWindowFocus)
const systemApplicationsAtom = EnvoyosApiClient.query("system", "applications", {
  reactivityKeys: queryKeys.platform.list
})

const systemStatusAtom = EnvoyosApiClient.query("system", "status", {
  reactivityKeys: queryKeys.platform.list
})

const machinesListAtom = EnvoyosApiClient.query("machines", "list", {
  reactivityKeys: queryKeys.machines.list
})

/**
 * Read platform endpoints through the current grant.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const platformQueries = {
  "applications": Effect.fnUntraced(function*(_view, get) {
    const [apps, installed] = yield* Effect.all([get.result(systemApplicationsAtom), get.result(installationsAtom)], {
      concurrency: "unbounded"
    })
    const ids = new Set(installed.map((app) => app.slug))
    return [...apps.filter((app) => !ids.has(app.id)), ...installed.map(installationRow)]
  }),
  "deployments": Effect.fnUntraced(function*(_view, get) {
    const release = yield* get.result(systemStatusAtom)

    return [{ name: "Current release", id: release.revision, ...release }]
  }),
  "machines": (_view, get) => get.result(machinesListAtom)
} satisfies Record<string, Projection>

const machineAtom = Atom.family((id: DeviceId) =>
  EnvoyosApiClient.query("machines", "inspect", { params: { id }, reactivityKeys: queryKeys.machines.detail(id) })
)

/**
 * Load attempts only while inspecting a worker.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const machineAttempts: Projection = ({ id }, get) =>
  Schema.decodeUnknownEffect(DeviceId)(id).pipe(
    Effect.flatMap((id) => get.result(machineAtom(id))),
    Effect.map((worker) => worker.attempts)
  )
