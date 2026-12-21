/**
 * The execution side of the worker, scheduler and all roles: the workflow engine with the run executor and agents.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { agents } from "@envoyos/agents/Runner"
import type { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { engine } from "@envoyos/workflows/Engine"
import { Layer } from "effect"

import type { ServerConfig } from "../config/ServerConfig.ts"
import { execute } from "../modules/workflows/Dispatcher.ts"

/**
 * Runs workflow runs and agent work for the enabled applications. `tasks` adds the scheduler's tasks, which the worker
 * role leaves out.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const execution = <E, R>(
  config: ServerConfig,
  role: "scheduler" | "worker" | "all",
  storage: StorageProvider["Service"],
  tasks: Layer.Layer<never, E, R>,
  workerPollMs: number
) =>
  engine(
    role,
    execute(config, storage),
    Layer.merge(agents(role, config.apps.map((app) => app.id)), tasks),
    workerPollMs
  )
