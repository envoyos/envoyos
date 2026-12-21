/**
 * Matches `Object.property` member expressions for the local lint rules.
 * @stability unstable
 * @since 0.0.1
 */
import type { ESTree } from "@oxlint/plugins"

/**
 * Whether a node is `Object.property` for one of the given objects and properties.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const isMember = (
  node: ESTree.Node | null | undefined,
  object: string,
  properties: ReadonlyArray<string>
): node is ESTree.MemberExpression =>
  node?.type === "MemberExpression" &&
  node.object.type === "Identifier" &&
  node.object.name === object &&
  node.property.type === "Identifier" &&
  properties.includes(node.property.name)
