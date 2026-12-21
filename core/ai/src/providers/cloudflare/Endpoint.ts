/**
 * Workers AI account routing.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import { AIConfig } from "../../AIConfig.ts"
import { reject } from "../../Errors.ts"

/**
 * The operator selects a Cloudflare account independently of caller input. Fails with `Unavailable` when no account
 * is configured.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const endpoint = Effect.gen(function*() {
  const account = (yield* AIConfig).cloudflareAccount

  if (account === undefined) return yield* reject("Unavailable")

  return "https://api.cloudflare.com/client/v4/accounts/" + account + "/ai/v1"
})
