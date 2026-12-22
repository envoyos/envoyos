/**
 * Applies Linked Alpha's migrations, as the installer and `pnpm dev` run them before the app starts.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime } from "@effect/platform-node"
import { database } from "@envoyos/runtime/Database"
import { Effect } from "effect"

import { migrations } from "./Migrations.ts"

migrations.pipe(Effect.provide(database), NodeRuntime.runMain)
