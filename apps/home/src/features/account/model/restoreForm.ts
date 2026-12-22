/**
 * Restore on the recovery server: the enrollment secret and the restored owner's new sign-in.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { newCredentials, repeated } from "./credentials.ts"
import { EnrollmentSecret } from "./setupForm.ts"

/**
 * Restore values.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RestoreForm = Schema.Struct({ secret: EnrollmentSecret, ...newCredentials }).check(repeated)
