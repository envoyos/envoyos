/**
 * Fixed Cloudflare v4 prefixes and resource contracts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { limit, type Operation, operation, type Request } from "../Contract.ts"

/**
 * Cloudflare API host shared by discovery and operation dispatch.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const origin = "https://api.cloudflare.com"

/**
 * Zone, account and DNS record IDs are lowercase hexadecimal identifiers.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const resource = Schema.String.check(Schema.isPattern(/^[a-f0-9]{32}$/))

/**
 * Page selection for Cloudflare lists.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const page = Schema.Struct({
  page: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThan(0))),
  per_page: limit
})

/**
 * A fixed API path selects either the account or the zone granted by the binding.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function cloudflare<Input extends Schema.JsonObject>(
  target: "zone" | "cloudflareAccount",
  name: string,
  description: string,
  permission: string,
  risk: Operation["risk"],
  input: Schema.Codec<Input>,
  request: (input: Input) => Request
) {
  const base = target === "zone" ? "/client/v4/zones/" : "/client/v4/accounts/"

  return operation({
    provider: "cloudflare",
    host: origin,
    name: "cloudflare." + name,
    target,
    description,
    scopes: [permission],
    risk,
    input,
    output: Schema.Struct({ success: Schema.Literal(true), result: Schema.Json }),
    request: (id, input) => {
      const relative = request(input)

      return { ...relative, path: base + id + relative.path }
    }
  })
}
