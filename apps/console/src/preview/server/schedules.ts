/**
 * The `schedules` group: schedules and their runs. Reads answer from the world through `schedulesFixtures`, so the
 * encode test checks what is served. Writes run the same actions the panel dispatches. Endpoints are grouped by the
 * domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import type { schedules } from "@envoyos/api/Schedules"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import * as Store from "@envoyos/preview/Store"
import type * as Testing from "@envoyos/preview/Testing"
import { Missing } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import {
  pauseSchedule,
  removeSchedule,
  saveSchedule,
  type ScheduleDefinition,
  triggerSchedule
} from "../actions/execution.ts"
import type { Schedule } from "../world/execution.ts"
import type { World } from "../world/World.ts"
import { written } from "./written.ts"

const world = Store.read<World>()

const minute = 60_000
const day = 86_400_000

/**
 * What each simulated read of `schedules` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const schedulesFixtures = {
  schedules: {
    // Domain B: execution, activity, access and data
    list: (world) => world.execution.schedules.filter((schedule) => !schedule.deleted)
  }
} satisfies Testing.Fixtures<typeof schedules, World>

// The next five instants of a rule. Cron rules with a fixed minute and hour run daily at that time in UTC; any other
// cron rule runs hourly. Preview needs the shape of the answer, not a cron engine.
const instants = (rule: Schedule["rule"], now: number): ReadonlyArray<number> => {
  if (rule.kind === "once") return [rule.at]
  if (rule.kind === "interval") return Array.from({ length: 5 }, (_, index) => now + rule.everyMs * (index + 1))

  const [minuteField, hourField] = rule.expression.split(" ")
  const at = Number(hourField) * 60 + Number(minuteField)

  if (!Number.isInteger(at)) return Array.from({ length: 5 }, (_, index) => now + (index + 1) * 60 * minute)

  const midnight = now - now % day

  return Array.from({ length: 5 }, (_, index) => {
    const first = midnight + at * minute

    return (first > now ? first : first + day) + index * day
  })
}

const scheduleOf = Effect.fnUntraced(function*(id: string, from: World) {
  const schedule = from.execution.schedules.find((candidate) => candidate.id === id)
  if (!schedule) return yield* new Missing({})

  return schedule
})

const definitionOf = (payload: ScheduleDefinition): ScheduleDefinition => ({
  app: payload.app,
  job: payload.job,
  input: payload.input,
  rule: payload.rule,
  ...payload.misfire === undefined ? {} : { misfire: payload.misfire },
  ...payload.catchUpLimit === undefined ? {} : { catchUpLimit: payload.catchUpLimit },
  ...payload.allowOverlap === undefined ? {} : { allowOverlap: payload.allowOverlap },
  ...payload.expiresAfterMs === undefined ? {} : { expiresAfterMs: payload.expiresAfterMs }
})

/**
 * The `schedules` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const schedulesGroup = HttpApiBuilder.group(EnvoyosApi, "schedules", (handlers) =>
  handlers.handleAll({
    // Domain B: execution, activity, access and data
    list: Effect.fnUntraced(function*({ query }) {
      const listed = schedulesFixtures.schedules.list(yield* world)

      return query.app ? listed.filter((schedule) => schedule.app === query.app) : listed
    }),
    // The runs of the same job and app are the schedule's occurrences.
    history: Effect.fnUntraced(function*({ params }) {
      const current = yield* world
      const schedule = yield* scheduleOf(params.id, current)

      return current.execution.runs
        .filter((run) => run.job === schedule.job && run.app === schedule.app)
        .slice(0, 50)
        .map((run) => ({
          run: run.id,
          status: run.status,
          failure: run.failure,
          attemptedAt: run.created + 850,
          delayMs: 850,
          revision: schedule.revision,
          scheduledAt: run.created,
          submittedAt: run.created
        }))
    }),
    preview: Effect.fnUntraced(function*({ payload }) {
      return instants(payload.rule, (yield* world).now)
    }),
    create: Effect.fnUntraced(function*({ payload }) {
      const next = yield* Store.act(saveSchedule, null, 0, definitionOf(payload))

      return yield* written(next.execution.schedules.at(-1))
    }),
    update: Effect.fnUntraced(function*({ params, payload }) {
      return yield* scheduleOf(
        params.id,
        yield* Store.act(saveSchedule, params.id, payload.revision, definitionOf(payload))
      )
    }),
    pause: Effect.fnUntraced(function*({ params, payload }) {
      return yield* scheduleOf(params.id, yield* Store.act(pauseSchedule, params.id, payload.revision, true))
    }),
    resume: Effect.fnUntraced(function*({ params, payload }) {
      return yield* scheduleOf(params.id, yield* Store.act(pauseSchedule, params.id, payload.revision, false))
    }),
    remove: Effect.fnUntraced(function*({ params, payload }) {
      return yield* scheduleOf(params.id, yield* Store.act(removeSchedule, params.id, payload.revision))
    }),
    trigger: Effect.fnUntraced(function*({ params }) {
      const next = yield* Store.act(triggerSchedule, params.id)

      return { run: next.execution.runs[0].id }
    })
  }))
