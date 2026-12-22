/**
 * The input rules every account form shares. Each issue is the sentence its field shows.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * The fewest characters a new owner password may have, counted as Unicode code points.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const minimumPasswordLength = 12

const text = (rule: (value: string) => true | string) => Schema.String.check(Schema.makeFilter(rule))

/**
 * The owner's username, as `PasswordRequest` accepts it.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Username = text((value) =>
  value.trim() === "" ?
    "Enter your username." :
    /^[a-zA-Z0-9][a-zA-Z0-9._-]{2,31}$/.test(value.trim()) ||
    "Use 3 to 32 letters, numbers, dots, underscores or hyphens. Start with a letter or number."
)

/**
 * An existing password. Sign-in checks it on the server, so only presence and the length limit apply here.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Password = text((value) =>
  value === "" ? "Enter your password." : value.length <= 128 || "Passwords have at most 128 characters."
)

/**
 * A new password: at least `minimumPasswordLength` characters and at most 128.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const NewPassword = text((value) =>
  [...value].length < minimumPasswordLength ?
    `Use at least ${minimumPasswordLength} characters for your password.` :
    value.length <= 128 || "Use at most 128 characters for your password."
)

/**
 * A recovery code: 43 URL-safe base64 characters, as the server issues them.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RecoveryCode = text((value) =>
  value.trim() === "" ?
    "Enter a recovery code." :
    /^[a-zA-Z0-9_-]{43}$/.test(value.trim()) ||
    "Recovery codes have 43 letters, numbers, hyphens or underscores. Paste the whole code."
)

/**
 * The fields that set a new username and password, with the repeated password.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const newCredentials = { username: Username, password: NewPassword, repeat: Schema.String }

/**
 * Require `repeat` to equal `password`, reported on `repeat`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const repeated = Schema.makeFilter((values: { readonly password: string; readonly repeat: string }) =>
  values.password === values.repeat || { path: ["repeat"], issue: "The passwords don’t match." }
)
