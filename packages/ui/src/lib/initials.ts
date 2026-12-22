/**
 * The letter an avatar shows when it has no picture.
 *
 * @stability unstable
 * @since 0.0.1
 */

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" })

/**
 * The first character a reader sees in `name`, upper-cased, skipping a leading `@`. It takes a whole
 * grapheme, so an emoji or an accented letter is never cut in half.
 *
 * @stability unstable
 * @category display
 * @since 0.0.1
 */
export function initialsOf(name: string): string {
  const first = graphemes.segment(name.trim().replace(/^@/, ""))[Symbol.iterator]().next()

  return first.done ? "" : first.value.segment.toUpperCase()
}
