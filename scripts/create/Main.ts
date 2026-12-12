/**
 * Run workspace-only generation or rebuild one product on its existing HTTPS host.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Console, Effect } from "effect"
import process from "node:process"

import { buildProducts } from "../web/Products.ts"
import { generate } from "./Generate.ts"

const [command, ...args] = process.argv.slice(2)
const program = Effect.gen(function*() {
  if (command === "create") return yield* generate(args)
  if (args.length === 1) return yield* buildProducts(args[0])

  return yield* Effect.fail("Usage: dev <app>")
})

program.pipe(
  Effect.provide(NodeServices.layer),
  Effect.catch((error) => Effect.gen(function*() {
    process.exitCode = 1
    yield* Console.error(String(error))
  })),
  NodeRuntime.runMain
)
