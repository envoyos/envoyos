/**
 * Typography example: a blockquote, a bulleted list and a numbered list.
 * @stability unstable
 * @since 0.0.1
 */
import { TypographyBlockquote, TypographyList, TypographyOrderedList } from "@envoyos/ui/typography"

/**
 * A blockquote, a bulleted list and a numbered list.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function QuotesAndLists() {
  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <TypographyBlockquote>“Make it work, make it right, make it fast.”</TypographyBlockquote>
      <TypographyList>
        <li>Review changes within the first hour</li>
        <li>Write a summary, not a changelog</li>
        <li>A very long item that wraps onto a second line to check the hanging indent and the line height</li>
      </TypographyList>
      <TypographyOrderedList>
        <li>Create a workspace</li>
        <li>Invite your team</li>
        <li>Ship the first project</li>
      </TypographyOrderedList>
    </div>
  )
}
