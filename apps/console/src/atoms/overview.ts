/**
 * Overview projections for the current route.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"

import type { Projection } from "./context.ts"
import { executionRunsAtom } from "./execution.ts"
import { sampleAtom } from "./telemetry.ts"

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
 * Read overview endpoints through the current grant.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const overviewQueries = {
  "overview": Effect.fnUntraced(function*({ since }, get) {
    const summaries = yield* Effect.forEach(
      ["health", "infrastructure", "database", "workflows", "storage", "errors"] as const,
      (name) =>
        get.result(sampleAtom(name, since)).pipe(
          Effect.map((value) => ({ id: name, name, ...value })),
          Effect.catch((error) =>
            error._tag === "Unauthorized"
              ? Effect.fail(error)
              : Effect.succeed({ id: name, name, freshness: "unavailable" })
          )
        ),
      { concurrency: 3 }
    )

    const runs = yield* get.result(executionRunsAtom)

    return [...summaries, ...runs.slice(0, 12).map((item) => ({ ...item, section: "Runs" }))]
  }),
  "applications": (_view, get) => get.result(systemApplicationsAtom),
  "deployments": Effect.fnUntraced(function*(_view, get) {
    return [{ name: "Current release", ...yield* get.result(systemStatusAtom) }]
  }),
  "machines": (_view, get) => get.result(machinesListAtom)
} satisfies Record<string, Projection>
