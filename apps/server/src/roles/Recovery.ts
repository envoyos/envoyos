/**
 * The recovery role: the HTTP surface a restore needs, without execution or scheduled work.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Layer } from "effect"

import type { ServerConfig } from "../config/ServerConfig.ts"
import { platform } from "../Platform.ts"
import { poolMetrics } from "../platform/PoolMetrics.ts"

/**
 * Serves the platform routes while the restore admits only recovery traffic.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const recovery = (config: ServerConfig) => Layer.merge(platform(config), poolMetrics)
