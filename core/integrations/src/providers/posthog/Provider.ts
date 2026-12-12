/**
 * PostHog project operation catalogue.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { posthog } from "./Operations.ts"

export { discover, identify, kinds, nextPage, origin } from "./Discovery.ts"

/**
 * Operations available for explicit app grants.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const operations = posthog

/**
 * Rejects malformed project identifiers before request construction.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export const validTarget = (target: string) => /^[1-9]\d*$/.test(target)
