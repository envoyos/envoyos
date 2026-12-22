/**
 * The `machines` group: worker machines. Reads answer from the world through `machinesFixtures`, so the encode test
 * checks what is served. Writes run the platform actions, so they replay after a reload. Endpoints are grouped by the
 * domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import type { machines } from "@envoyos/api/Machines"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import * as Store from "@envoyos/preview/Store"
import type * as Testing from "@envoyos/preview/Testing"
import { Missing } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import { configureMachine, drainMachine, revokeMachine } from "../actions/machines.ts"
import { finished } from "../world/execution.ts"
import type { Machine } from "../world/platform.ts"
import type { World } from "../world/World.ts"

const world = Store.read<World>()

const summary = ({ attempts: _attempts, ...machine }: Machine) => machine

// A machine's attempts are its app's newest runs, so each attempt opens the run it worked on.
const withRuns = (world: World, machine: Machine): Machine => {
  const app = world.cast.platform.apps.find((candidate) => candidate.slug === machine.app)
  const runs = world.execution.runs.filter((run) => run.app === app?.id)

  return {
    ...machine,
    attempts: machine.attempts.flatMap((attempt, index) => {
      const run = runs[index]
      if (!run) return []

      const active = !finished(run.status)

      return [{
        ...attempt,
        run: run.id,
        job: run.job,
        started: run.created,
        finished: active ? null : run.updated,
        outcome: active ? null : run.status === "completed" ? "completed" : "failed",
        active
      }]
    })
  }
}

/**
 * What each simulated read of `machines` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const machinesFixtures = {
  machines: {
    // Domain A: platform, settings and overview
    list: (world) => world.platform.machines.map(summary)
  }
} satisfies Testing.Fixtures<typeof machines, World>

/**
 * The `machines` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const machinesGroup = HttpApiBuilder.group(EnvoyosApi, "machines", (handlers) =>
  handlers.handleAll({
    // Domain A: platform, settings and overview
    list: Effect.fnUntraced(function*({ query }) {
      const listed = machinesFixtures.machines.list(yield* world)

      return query.app ? listed.filter((machine) => machine.app === query.app) : listed
    }),
    inspect: Effect.fnUntraced(function*({ params }) {
      const machine = (yield* world).platform.machines.find((candidate) => candidate.id === params.id)
      if (!machine) return yield* new Missing({})

      return withRuns(yield* world, machine)
    }),
    configure: Effect.fnUntraced(function*({ params, payload }) {
      yield* Store.act(configureMachine, params.id, payload.capabilities, payload.capacity)

      return { id: params.id }
    }),
    drain: Effect.fnUntraced(function*({ params, payload }) {
      yield* Store.act(drainMachine, params.id, payload.draining)

      return { id: params.id }
    }),
    revoke: Effect.fnUntraced(function*({ params }) {
      yield* Store.act(revokeMachine, params.id)

      return { id: params.id }
    })
  }))
