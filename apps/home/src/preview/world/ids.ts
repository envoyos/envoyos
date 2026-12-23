/**
 * Record ids in the form the server sends: UUIDs. Each kind keeps its own range, so a notice and a run never share
 * an id.
 * @stability unstable
 * @since 0.0.1
 */

const kinds = { notice: 1, run: 2, approval: 3, machine: 4 } as const

/**
 * The `n`th id of `kind`. Seeded rows count from 1. Actions count from `created`, so their rows never reuse a seed id.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const homeId = (kind: keyof typeof kinds, n: number) =>
  "00000000-0000-4000-800" + kinds[kind] + "-" + n.toString(16).padStart(12, "0")

/**
 * Where ids of rows that actions add start.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const created = 0x10000
