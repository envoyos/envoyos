import { unescapeText, type XEntities } from "../../domain/x/XPost.ts"

/** A run of a post's text: plain, or linked to where X would take you (`href`); a mention names its `handle`. */
export interface TextPart {
  readonly text: string
  readonly href: string | null
  readonly mention?: string
}

interface Mark {
  readonly from: number
  readonly to: number
  readonly text: string | null
  readonly href: string
  readonly mention?: string
}

/**
 * A post's shown text (`displayRange`, in code points) cut into plain runs and links: links read as X shows them
 * (`displayUrl`) and go to the expanded URL; mentions, hashtags and cashtags go to their pages on X. Entities outside
 * the range (a reply's leading mentions, a media link) are left out, and an entity overlapping an earlier one is skipped.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const postTextParts = (
  text: string,
  entities: XEntities,
  displayRange: readonly [number, number]
): ReadonlyArray<TextPart> => {
  const points = Array.from(text)
  const [start, end] = displayRange
  const marks: Array<Mark> = [
    ...entities.urls.map(({ indices: [from, to], displayUrl, expandedUrl }) => ({
      from,
      to,
      text: displayUrl,
      href: expandedUrl
    })),
    ...entities.mentions.map(({ indices: [from, to], handle }) => ({
      from,
      to,
      text: null,
      href: `https://x.com/${handle}`,
      mention: handle
    })),
    ...entities.hashtags.map(({ indices: [from, to], text: tag }) => ({
      from,
      to,
      text: null,
      href: `https://x.com/hashtag/${encodeURIComponent(tag)}`
    })),
    ...entities.cashtags.map(({ indices: [from, to], text: tag }) => ({
      from,
      to,
      text: null,
      href: `https://x.com/search?q=${encodeURIComponent(`$${tag}`)}`
    }))
  ]
    .filter((mark) => mark.from >= start && mark.to <= end)
    .toSorted((a, b) => a.from - b.from)

  const slice = (from: number, to: number) => unescapeText(points.slice(from, to).join(""))
  const parts: Array<TextPart> = []
  let cursor = start
  for (const mark of marks) {
    if (mark.from < cursor) {
      continue
    }
    if (mark.from > cursor) {
      parts.push({ text: slice(cursor, mark.from), href: null })
    }
    parts.push({
      text: mark.text ?? slice(mark.from, mark.to),
      href: mark.href,
      ...(mark.mention === undefined ? {} : { mention: mark.mention })
    })
    cursor = mark.to
  }
  if (cursor < end) {
    parts.push({ text: slice(cursor, end), href: null })
  }
  return parts
}
