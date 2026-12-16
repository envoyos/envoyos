import { run } from "@envoyos/runtime/Worker"
import { Effect } from "effect"
import { FetchHttpClient } from "effect/http"
const manifest = {
  id: process.env.SAMPLE_ID,
  version: process.env.SAMPLE_VERSION,
  jobs: [{ name: "sample.task", version: 1 }]
}
await Effect.runPromise(
  run(
    manifest,
    {
      "sample.task": ({ input }) =>
        Effect.sleep(input.trigger === "weekly" ? "60 seconds" : "20 millis").pipe(
          Effect.as({ text: "done", failed: false })
        )
    },
    Number(process.env.SAMPLE_CAPACITY ?? "2")
  ).pipe(Effect.provide(FetchHttpClient.layer))
)
