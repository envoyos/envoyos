/**
 * Arguments that several operator command groups share.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { uuid } from "@envoyos/api/Contract"
import { Argument, Flag } from "effect/cli"

/**
 * A record ID argument.
 *
 * @internal
 */
export const id = Argument.String("id").pipe(Argument.withSchema(uuid))

/**
 * The idempotency key of a retried or triggered run.
 *
 * @internal
 */
export const key = Flag.String("key").pipe(Flag.withSchema(uuid))
