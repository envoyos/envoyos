/**
 * The preview scenarios and their labels, in the order the panel lists them. The entry reads this before it loads
 * any preview code, so it holds nothing else.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Every scenario's label, by key.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const scenarios = {
  fresh: "Fresh install",
  setup: "Just set up",
  household: "Typical household",
  heavy: "Heavy"
} as const

/**
 * A scenario's key.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Scenario = keyof typeof scenarios
