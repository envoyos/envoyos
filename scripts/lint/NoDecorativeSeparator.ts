/**
 * Lint rule for the AGENTS.md interface language rule against decorative separators.
 * @stability unstable
 * @since 0.0.1
 */
import type { CreateRule, ESTree, Visitor } from "@oxlint/plugins"

// Middle dot, bullet, hyphenation point, bullet operator and dot operator.
const separator = /[·•‧∙⋅]|&(?:middot|bull);/

/**
 * Rejects middle dots and bullets in strings, templates and JSX text. Use natural phrasing, separate fields or a
 * second line instead.
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
const rule: CreateRule = {
  meta: {
    type: "problem",
    docs: { description: "Disallow decorative separators in interface text" },
    messages: { separator: "Join labels with words or layout, not a middle dot or bullet." }
  },
  create(context) {
    const check = (node: ESTree.Node, text: string) => {
      if (separator.test(text)) context.report({ node, messageId: "separator" })
    }

    return {
      Literal(node) {
        if (typeof node.value === "string") check(node, node.value)
      },
      TemplateElement(node) {
        check(node, node.value.raw)
      },
      JSXText(node) {
        check(node, node.raw ?? node.value)
      }
    } as Visitor
  }
}

export default rule
