/**
 * OpenRouter model routing.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

/**
 * The hosted gateway receives model slugs in the JSON payload.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const endpoint = Effect.succeed("https://openrouter.ai/api/v1")
