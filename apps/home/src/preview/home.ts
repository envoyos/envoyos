/**
 * The Home summary gallery samples show, served by the same fixture as the preview's owner scenario.
 * @stability unstable
 * @since 0.0.1
 */
import { castOf } from "./cast.ts"
import { home } from "./fixtures.ts"
import { makeWorld } from "./world/World.ts"

/**
 * The owner scenario's Home summary at `now`.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const sample = (now: number) => home(makeWorld(castOf("owner"), now))
