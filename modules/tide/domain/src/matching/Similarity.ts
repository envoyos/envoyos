/**
 * How alike two texts are, for drafts and posts: the overlap of their word pairs (Jaccard over 2-word shingles), after
 * dropping links, `@mentions`, case, punctuation and emoji. 1 is the same words in the same order; 0 nothing shared.
 *
 * @since 0.0.1
 */

const wordsOf = (text: string): ReadonlyArray<string> =>
  text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^\p{L}\p{N}@#\s]/gu, " ")
    .split(/\s+/)
    // A handle names who is addressed, not what is said.
    .filter((word) => word !== "" && !word.startsWith("@"))

const shinglesOf = (words: ReadonlyArray<string>): ReadonlySet<string> =>
  new Set(words.length < 2 ? words : words.slice(1).map((word, index) => `${words[index]} ${word}`))

/**
 * The similarity of `a` and `b`, from 0 to 1. Two texts with no words are the same.
 *
 * **Example** (A light edit)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { similarity } from "@envoyos/tide-domain/matching/Similarity"
 *
 * assert.strictEqual(similarity("Ship it today, fix it tomorrow", "ship it today. Fix it tomorrow!"), 1)
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const similarity = (a: string, b: string): number => {
  const left = shinglesOf(wordsOf(a))
  const right = shinglesOf(wordsOf(b))
  if (left.size === 0 && right.size === 0) return 1
  let shared = 0
  for (const shingle of left) if (right.has(shingle)) shared += 1
  return shared / (left.size + right.size - shared)
}
