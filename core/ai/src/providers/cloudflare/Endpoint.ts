/**
 * Workers AI account routing.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Effect, Schema } from "effect"

/**
 * The operator selects a Cloudflare account independently of caller input.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const endpoint = Config.schema(
  Schema.String.check(Schema.isPattern(/^[a-f0-9]{32}$/)),
  "ENVOYOS_AI_CLOUDFLARE_ACCOUNT"
).pipe(Effect.map((account) => "https://api.cloudflare.com/client/v4/accounts/" + account + "/ai/v1"))
