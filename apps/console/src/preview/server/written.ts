/**
 * Read back the record a simulated write just stored.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

/**
 * The record a handler looks up after its write. Each action stores the record before it returns, so a missing one
 * is a simulator bug and dies, and the route test reports it as a defect.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const written = <A>(record: A | undefined) => Effect.orDie(Effect.fromNullishOr(record))
