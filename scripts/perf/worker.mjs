/**
 * The sample worker the benchmark apps run. It serves `sample.task` with `SAMPLE_CAPACITY` attempts at once.
 */
import { run } from "@envoyos/runtime/Worker"
import { Config, Effect } from "effect"
import { FetchHttpClient } from "effect/http"

await Effect.runPromise(
  Effect.gen(function*() {
    const manifest = {
      id: yield* Config.String("SAMPLE_ID"),
      version: yield* Config.String("SAMPLE_VERSION"),
      jobs: [{ name: "sample.task", version: 1 }]
    }
    const capacity = yield* Config.Int("SAMPLE_CAPACITY").pipe(Config.withDefault(2))

    return yield* run(
      manifest,
      {
        "sample.task": ({ input }) =>
          Effect.sleep(input.trigger === "weekly" ? "60 seconds" : "20 millis").pipe(
            Effect.as({ text: "done", failed: false })
          )
      },
      capacity
    )
  }).pipe(Effect.provide(FetchHttpClient.layer))
)
