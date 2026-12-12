/**
 * Repository operations use the immutable GitHub repository ID across renames and ownership transfers.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { limit, type Operation, operation, type Request } from "../Contract.ts"

/**
 * GitHub.com REST API origin.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const origin = "https://api.github.com"

/**
 * Repository issues, pull requests and workflow runs use positive integer IDs.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const number = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER }))

/**
 * GitHub pages start at one.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const page = Schema.Struct({ page: Schema.optionalKey(number), per_page: limit })

/**
 * GitHub list responses arrive in the transport's items envelope.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const collection = Schema.Struct({ items: Schema.Array(Schema.JsonObject) })

/**
 * Limits every request to the selected repository. Permissions describe fine-grained tokens.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function repository<Input extends Schema.JsonObject>(
  name: string,
  description: string,
  permission: string,
  risk: Operation["risk"],
  input: Schema.Codec<Input>,
  request: (input: Input) => Request,
  output: Schema.Codec<Schema.JsonObject> = Schema.JsonObject
) {
  return operation({
    provider: "github",
    host: origin,
    name: "github." + name,
    target: "repository",
    description,
    scopes: [permission],
    risk,
    input,
    output,
    request: (target, input) => {
      const relative = request(input)

      return { ...relative, path: "/repositories/" + target + relative.path }
    }
  })
}
