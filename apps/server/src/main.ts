import { NodeRuntime } from "@effect/platform-node"
import { Effect } from "effect"
import { serve } from "./Platform.ts"
import { serverConfig } from "./ServerConfig.ts"

Effect.gen(function*() {
  const config = yield* Effect.try(() => serverConfig(process.env))
  return yield* serve(config, (_request, response) => {
    response.writeHead(404).end()
  })
}).pipe(Effect.scoped, NodeRuntime.runMain)
