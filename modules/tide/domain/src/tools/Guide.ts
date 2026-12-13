/**
 * The words every agent surface carries: the server's instructions, the skills and the prompts.
 *
 * @since 0.0.1
 */

/**
 * The one rule tide never bends, in the sentence every skill and the instructions repeat verbatim.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const NEVER_ACT_ON_X =
  "Never act on X: you only suggest in tide, and the owner posts, replies, likes and follows by hand."

/**
 * The order of a cycle's work, in one line.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const CYCLE_ORDER =
  "tide_cycle_start, then tide_context_get for each account, tide_suggestions_feedback, read what is new, learn (memory), " +
  "write (suggestions), and tide_cycle_finish."
