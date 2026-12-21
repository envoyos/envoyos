/**
 * Finds the reason comments that the local lint rules ask for next to a construct.
 * @stability unstable
 * @since 0.0.1
 */
import type { Context } from "@oxlint/plugins"

const directive = /^\s*(?:oxlint|eslint)-/

/**
 * Builds a check for whether a comment, other than a lint directive, sits on a line or the line above it.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const reasons = (context: Context) => {
  const comments = context.sourceCode.getAllComments().filter((comment) => !directive.test(comment.value))
  return (line: number) =>
    comments.some((comment) => comment.loc.start.line <= line && comment.loc.end.line >= line - 1)
}
