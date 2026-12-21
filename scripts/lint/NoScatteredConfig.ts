/**
 * Lint rule that keeps configuration reads in config modules and layers, so each key is read once per runtime.
 * @stability unstable
 * @since 0.0.1
 */
import type { CreateRule, ESTree, Visitor } from "@oxlint/plugins"

import { ancestorsOf, isLayerDefinition } from "./Layer.ts"

// `<Domain>Config.ts` modules and `config/` directories own a domain's settings.
const configModule = /(?:Config\.ts|\/config\/[^/]+\.ts)$/

const isKey = (node: ESTree.Node) =>
  (node.type === "Literal" && typeof node.value === "string") || node.type === "TemplateLiteral"

/**
 * Rejects a `Config.*` call that names a key outside a `*Config.ts` module, a `config/` directory or a layer
 * definition. Combinators such as `Config.withDefault` name no key and pass. Code elsewhere yields the domain's
 * config service, whose layer reads every key once.
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
const rule: CreateRule = {
  meta: {
    type: "problem",
    docs: { description: "Disallow configuration reads outside config modules and layers" },
    messages: { config: "Read this key in the domain's <Domain>Config module or layer, and yield that service here." }
  },
  create(context) {
    if (configModule.test(context.filename)) return {}

    return {
      CallExpression(node) {
        const callee = node.callee
        if (callee.type !== "MemberExpression" || callee.object.type !== "Identifier") return
        if (callee.object.name !== "Config" || !node.arguments.some(isKey)) return
        if (!isLayerDefinition(ancestorsOf(node))) context.report({ node, messageId: "config" })
      }
    } as Visitor
  }
}

export default rule
