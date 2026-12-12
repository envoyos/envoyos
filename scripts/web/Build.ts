/**
 * Build the standalone system hosts.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"

import { Effect } from "effect"

import { buildProducts } from "./Products.ts"
import { buildSystem } from "./System.ts"

NodeRuntime.runMain(buildSystem.pipe(Effect.andThen(buildProducts()), Effect.provide(NodeServices.layer)))
