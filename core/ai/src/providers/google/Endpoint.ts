/**
 * Google Gemini's OpenAI-compatible API.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

/**
 * Gemini authentication and inference use the same project API key.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const endpoint = Effect.succeed("https://generativelanguage.googleapis.com/v1beta/openai")
