// The mock API's experiments: what the world holds, running first, and Abandon.
import { TideApi } from "@envoyos/tide-domain/Api"
import { ExperimentDetail } from "@envoyos/tide-domain/api/ExperimentsApi"
import { Conflict, NotFound } from "@envoyos/tide-domain/Errors"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { abandonExperiment } from "../world/growthActions.ts"
import { requireAccount } from "./lookups.ts"
import { Preview } from "./Preview.ts"

export const ExperimentsGroupLive = HttpApiBuilder.group(
  TideApi,
  "experiments",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview
    const find = (id: string) => {
      const record = preview.world.growth.experiments.find((each) => each.experiment.id === id)
      return record === undefined ? Effect.fail(new NotFound({ resource: "experiment", id })) : Effect.succeed(record)
    }

    return handlers.handleAll({
      list: ({ query }) =>
        Effect.gen(function*() {
          if (query.account !== undefined) yield* requireAccount(preview.world, query.account)
          return preview.world.growth.experiments
            .map((record) => record.experiment)
            .filter((experiment) =>
              (query.account === undefined || experiment.accountId === query.account) &&
              (query.status === undefined || experiment.status === query.status)
            )
            .toSorted((a, b) =>
              Number(b.status === "running") - Number(a.status === "running") ||
              b.startedAt.epochMilliseconds - a.startedAt.epochMilliseconds
            )
        }),
      get: ({ params }) =>
        Effect.map(
          find(params.id),
          (record) => new ExperimentDetail({ experiment: record.experiment, state: record.state })
        ),
      abandon: ({ params }) =>
        Effect.gen(function*() {
          const record = yield* find(params.id)
          if (record.experiment.status !== "running") return yield* new Conflict({ reason: "statusNotAllowed" })
          preview.act(abandonExperiment(params.id, Date.now()))
          return (yield* find(params.id)).experiment
        })
    })
  })
)
