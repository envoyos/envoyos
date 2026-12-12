/**
 * Vercel project requests carry the team selected at discovery.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { limit, type Operation, operation, type Request } from "../Contract.ts"

/**
 * Vercel REST API origin.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const origin = "https://api.vercel.com"

/**
 * Timestamp for the next page of Vercel results.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const timestamp = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER }))

/**
 * Pagination from the most recent result backwards.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const page = Schema.Struct({ limit, until: Schema.optionalKey(timestamp) })

/**
 * Builds project-scoped requests with fixed team routing.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function project<Input extends Schema.JsonObject>(
  name: string,
  description: string,
  risk: Operation["risk"],
  input: Schema.Codec<Input>,
  request: (id: string, input: Input) => Request
) {
  return operation({
    provider: "vercel",
    host: origin,
    name: "vercel." + name,
    target: "vercelProject",
    description,
    scopes: [risk === "read" ? "Project Read" : "Project Write"],
    risk,
    input,
    request: (target, input) => {
      const [first, second] = target.split("~")
      const relative = request(second ?? first, input)

      return { ...relative, query: { ...relative.query, teamId: second ? first : undefined } }
    }
  })
}
