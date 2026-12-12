/** A run of a draft's text as X will show it: plain, or an entity X colours and links. */
export interface DraftPart {
  readonly kind: "text" | "url" | "mention" | "hashtag" | "cashtag"
  /** What is shown: a link without its scheme and cut as X cuts it, everything else as typed. */
  readonly text: string
}

// X links bare domains on the common TLDs too; a full list is twitter-text's, this covers what drafts use.
const TLDS = "com|org|net|io|dev|app|ai|co|so|sh|me|xyz|gg|fm|tv|ly|to|page|site|blog|news"
const ENTITY = new RegExp(
  [
    `(?<url>https?:\\/\\/[^\\s]+|\\b(?:[a-z0-9-]+\\.)+(?:${TLDS})\\b(?:\\/[^\\s]*)?)`,
    `(?<=^|[^\\w@])(?<mention>@\\w{1,15})(?!\\w)`,
    `(?<=^|[^\\w&#])(?<hashtag>#\\w*[A-Za-z_]\\w*)`,
    `(?<=^|[^\\w$])(?<cashtag>\\$[A-Za-z]{1,6})(?![\\w])`
  ].join("|"),
  "giu"
)

// Punctuation that ends a sentence after a link is not part of it.
const TRAILING = /[.,!?:;'")\]]+$/u

/** X shows a link without `https://` or `www.`, cut to 25 characters and an ellipsis. */
const URL_SHOWN = 25

const shownUrl = (url: string): string => {
  const bare = url.replace(/^https?:\/\//iu, "").replace(/^www\./iu, "")
  return bare.length > URL_SHOWN ? `${bare.slice(0, URL_SHOWN)}…` : bare
}

/**
 * A draft cut into the runs X will colour: links (shown without the scheme, cut at 25 characters), mentions, hashtags
 * and cashtags; everything else is plain text, line breaks kept. A link's closing punctuation stays text.
 */
export const draftTextParts = (text: string): ReadonlyArray<DraftPart> => {
  const parts: Array<DraftPart> = []
  let cursor = 0
  const plain = (to: number) => {
    if (to > cursor) parts.push({ kind: "text", text: text.slice(cursor, to) })
  }

  for (const match of text.matchAll(ENTITY)) {
    const groups = match.groups ?? {}
    const start = match.index
    if (groups.url !== undefined) {
      const url = groups.url.replace(TRAILING, "")
      plain(start)
      parts.push({ kind: "url", text: shownUrl(url) })
      cursor = start + url.length
      continue
    }
    const kind = groups.mention !== undefined ? "mention" : groups.hashtag !== undefined ? "hashtag" : "cashtag"
    plain(start)
    parts.push({ kind, text: match[0] })
    cursor = start + match[0].length
  }
  plain(text.length)
  return parts
}
