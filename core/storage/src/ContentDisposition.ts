/**
 * Safe `content-disposition` values for downloads and previews.
 *
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Builds an RFC 6266 value with an ASCII `filename` fallback and the exact name as UTF-8 `filename*`.
 *
 * The fallback keeps letters, digits, spaces, dots, underscores and hyphens, replaces every other
 * character with `_` and keeps at most 150 characters. An empty name becomes `download`. Neither value
 * can contain a quote, a parameter separator or a line break, so a filename cannot add parameters.
 *
 * @example
 * ```ts
 * import { contentDisposition } from "@envoyos/storage/ContentDisposition"
 *
 * contentDisposition("attachment", "résumé.pdf")
 * // attachment; filename="r_sum_.pdf"; filename*=UTF-8''r%C3%A9sum%C3%A9.pdf
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const contentDisposition = (kind: "inline" | "attachment", name: string): string => {
  // encodeURIComponent throws on a lone surrogate, so replace it as TextEncoder would.
  const exact = (name || "download").replace(
    /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,
    "\uFFFD"
  )
  const fallback = exact.replace(/[^A-Za-z0-9 ._-]/g, "_").slice(0, 150)
  const encoded = encodeURIComponent(exact).replace(
    /['()*]/g,
    (character) => "%" + character.charCodeAt(0).toString(16).toUpperCase()
  )

  return kind + "; filename=\"" + fallback + "\"; filename*=UTF-8''" + encoded
}
