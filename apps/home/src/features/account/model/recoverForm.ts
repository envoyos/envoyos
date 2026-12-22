/**
 * Recovery with a recovery code: a new password, or a new passkey that needs only the code.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { newCredentials, RecoveryCode, repeated } from "./credentials.ts"

/**
 * Values for recovery with a new password.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RecoverForm = Schema.Struct({ code: RecoveryCode, ...newCredentials }).check(repeated)
