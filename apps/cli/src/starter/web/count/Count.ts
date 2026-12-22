/**
 * The generated word count of a static app: `web/src/features/count/model/count.ts` and its test.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `model/count.ts` of the word counter.
 * @internal
 */
export const count = `// Runs of whitespace separate words. Text with no letters counts as no words.
export const count = (text: string) => text.match(/\\S+/gu)?.length ?? 0
`

/**
 * The generated `test/Count.test.ts` for the word counter.
 * @internal
 */
export const countTest = `import { expect, it } from "vitest"

import { count } from "../web/src/features/count/model/count.ts"

it("ignores repeated whitespace", () => {
  expect(count("   ")).toBe(0)
  expect(count("one  two")).toBe(2)
})
`
