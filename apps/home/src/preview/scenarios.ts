/**
 * The scenarios Home previews, by name and label. This file stays tiny because the `/` and `/auth` routes import it
 * to run the preview gate before the preview itself loads.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * Every scenario, in the order the panel lists them. The first is the one `?preview` opens.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const scenarios = {
  owner: "Owner signed in",
  household: "Owner and two guests",
  heavy: "Many apps, long feeds",
  fresh: "Fresh install"
} as const

/**
 * One scenario's name.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Scenario = keyof typeof scenarios

/**
 * The preview's app name. `/` and `/auth` share it, so one tab keeps one scenario and one world across both pages.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const previewApp = "home"
