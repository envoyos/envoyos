/**
 * Lint rule that keeps error responses out of server handlers.
 * @stability unstable
 * @since 0.0.1
 */
import type { CreateRule, ESTree, Visitor } from "@oxlint/plugins"

const builders = ["json", "jsonUnsafe"]

const isTagged = (node: ESTree.Node | undefined) =>
  node?.type === "ObjectExpression" &&
  node.properties.some((property) =>
    property.type === "Property" &&
    ((property.key.type === "Identifier" && property.key.name === "_tag") ||
      (property.key.type === "Literal" && property.key.value === "_tag"))
  )

/**
 * Rejects `HttpServerResponse.json(...)` and `HttpServerResponse.jsonUnsafe(...)` with an object literal that has a
 * `_tag` key. A handler fails with an sdk error class instead, so `HttpApiBuilder` encodes it against the endpoint's
 * declared errors.
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
const rule: CreateRule = {
  meta: {
    type: "problem",
    docs: { description: "Disallow hand-built tagged error responses in server modules" },
    messages: {
      tagged: "Fail with an @envoyos/sdk/Errors class instead of building a tagged response."
    }
  },
  create(context) {
    return {
      CallExpression(node) {
        const { callee } = node
        if (
          callee.type === "MemberExpression" &&
          callee.object.type === "Identifier" &&
          callee.object.name === "HttpServerResponse" &&
          callee.property.type === "Identifier" &&
          builders.includes(callee.property.name) &&
          isTagged(node.arguments[0])
        ) {
          context.report({ node, messageId: "tagged" })
        }
      }
    } as Visitor
  }
}

export default rule
