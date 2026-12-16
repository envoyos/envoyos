import { run } from "@envoyos/runtime/Worker"
import { Effect } from "effect"
import { FetchHttpClient } from "effect/http"
const manifest = {
  id: process.env.SAMPLE_ID,
  version: process.env.SAMPLE_VERSION,
  jobs: [{ name: "sample.task", version: 1 }]
}
await Effect.runPromise(
  run(manifest, { "sample.task": () => Effect.succeed(true) }).pipe(Effect.provide(FetchHttpClient.layer))
)
