/**
 * A verified owner's new username and password.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { newCredentials, repeated } from "./credentials.ts"

/**
 * Change values.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ChangeForm = Schema.Struct(newCredentials).check(repeated)
