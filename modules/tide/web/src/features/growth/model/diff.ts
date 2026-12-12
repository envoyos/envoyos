// The draft against what was posted, word by word: the longest run of words both share stays, the rest is cut from
// the draft or added in the post.
import type { DiffPart } from "@envoyos/tide-ui/tide/results/draft-diff"

// Words and the spaces after them, so joining the parts gives back each text exactly.
const wordsOf = (text: string): ReadonlyArray<string> => text.match(/\S+\s*|\s+/g) ?? []

const push = (parts: Array<DiffPart>, kind: DiffPart["kind"], text: string) => {
  const last = parts.at(-1)
  if (last?.kind === kind) parts[parts.length - 1] = { kind, text: last.text + text }
  else parts.push({ kind, text })
}

/**
 * The parts of `draft` and `posted`: shared words `same`, words only the draft has `removed`, words only the post has
 * `added`, neighbours of a kind joined. Words compare without their trailing space, so a line break moved doesn't
 * count as an edit.
 */
export const diffWords = (draft: string, posted: string): ReadonlyArray<DiffPart> => {
  const a = wordsOf(draft)
  const b = wordsOf(posted)
  const same = (i: number, j: number) => a[i]!.trimEnd() === b[j]!.trimEnd()

  // lengths[i][j]: the longest common run of a[i..] and b[j..].
  const lengths = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lengths[i]![j] = same(i, j) ? lengths[i + 1]![j + 1]! + 1 : Math.max(lengths[i + 1]![j]!, lengths[i]![j + 1]!)
    }
  }

  const parts: Array<DiffPart> = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (same(i, j)) {
      push(parts, "same", b[j]!)
      i++
      j++
    } else if (lengths[i + 1]![j]! >= lengths[i]![j + 1]!) {
      push(parts, "removed", a[i++]!)
    } else {
      push(parts, "added", b[j++]!)
    }
  }
  while (i < a.length) push(parts, "removed", a[i++]!)
  while (j < b.length) push(parts, "added", b[j++]!)
  return parts
}
