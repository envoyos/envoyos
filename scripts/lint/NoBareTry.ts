/**
 * Lint rule that makes every `Effect.try` and `Effect.tryPromise` name its failure.
 * @stability unstable
 * @since 0.0.1
 */
import type { CreateRule, Visitor } from "@oxlint/plugins"

import { isMember } from "./Member.ts"

/**
 * Rejects `Effect.try` and `Effect.tryPromise` without an options object that has `catch`. The bare form fails with
 * an untyped `UnknownError`. A `catch` builds the tagged error at the failure site.
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
const rule: CreateRule = {
  meta: {
    type: "problem",
    docs: { description: "Require a catch in Effect.try and Effect.tryPromise" },
    messages: { bare: "Pass { try, catch } and build a tagged error in catch." }
  },
  create(context) {
    return {
      CallExpression(node) {
        if (!isMember(node.callee, "Effect", ["try", "tryPromise"])) return

        const [options] = node.arguments
        const caught = options?.type === "ObjectExpression" &&
          options.properties.some((property) =>
            property.type === "Property" && property.key.type === "Identifier" && property.key.name === "catch"
          )
        if (!caught) context.report({ node, messageId: "bare" })
      }
    } as Visitor
  }
}

export default rule
