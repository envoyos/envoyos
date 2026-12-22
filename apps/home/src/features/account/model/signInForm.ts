/**
 * The username and password that sign the owner in, or verify them again before a sensitive change.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { Password, Username } from "./credentials.ts"

/**
 * Sign-in values.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SignInForm = Schema.Struct({ username: Username, password: Password })
