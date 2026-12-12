/**
 * Overview projections for the current route.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import type { Projection } from "../../../atoms/context.ts"
import { executionRunsAtom } from "../../../atoms/runs.ts"
import { sampleAtom } from "../../../atoms/samples.ts"

/**
 * Allow individual panels to fail while preserving authorization failures.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const homeQueries = {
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
  })
} satisfies Record<string, Projection>
