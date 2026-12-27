/**
 * Workers AI account routing.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import { AIConfig } from "../../AIConfig.ts"
import { reject } from "../../Errors.ts"

const accounts = "https://api.cloudflare.com/client/v4/accounts/"

/**
 * The Workers AI base URL of one Cloudflare account.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const accountUrl = (account: string) => accounts + account + "/ai/v1"

/**
 * The account the owner's setup or the operator selected, never one from a caller. Fails with `Unavailable` when no
 * account is configured, and with `Denied` for a base URL outside the Cloudflare API.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const endpoint = Effect.fnUntraced(function*(baseUrl?: string) {
  if (baseUrl !== undefined) {
    const account = baseUrl.slice(accounts.length, accounts.length + 32)

    return /^[a-f0-9]{32}$/.test(account) && baseUrl === accountUrl(account) ? baseUrl : yield* reject("Denied")
  }

  const account = (yield* AIConfig).cloudflareAccount

  if (account === undefined) return yield* reject("Unavailable")

  return accountUrl(account)
})
