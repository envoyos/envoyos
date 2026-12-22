/**
 * The Share preview's scenarios, kept apart from the preview so the live page can check for one without loading it.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Every scenario the gate accepts, with its panel label, in the order the panel lists them.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const scenarios = {
  file: "File links",
  document: "Document review",
  drop: "Upload drop",
  expired: "Expired and revoked"
} as const

/**
 * One scenario.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Scenario = keyof typeof scenarios
