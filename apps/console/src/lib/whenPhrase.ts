/**
 * A time inside a sentence.
 * @stability unstable
 * @since 0.0.1
 */
import type { Format } from "@envoyos/ui/format"

/**
 * `format.when` starts with a capital because it usually stands alone. Inside a sentence only the relative day, such
 * as "Today", loses it, so a month keeps its capital.
 * @stability unstable
 * @category formatting
 * @since 0.0.1
 */
export function whenPhrase(at: number, format: Format) {
  return format.when(at, Date.now()).replace(/^(?:Today|Yesterday|Tomorrow)\b/, (word) => word.toLowerCase())
}
