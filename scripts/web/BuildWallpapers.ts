/**
 * Standalone wallpaper release command.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Effect } from "effect"

import { buildWallpapers } from "./WallpaperPacks.ts"

NodeRuntime.runMain(
  buildWallpapers({ record: process.argv.includes("--record") }).pipe(Effect.provide(NodeServices.layer))
)
