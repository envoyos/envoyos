/**
 * First owner setup: the workspace, the owner and their sign-in.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { newCredentials, repeated } from "./credentials.ts"

// `PasswordRequest` refuses control and bidirectional characters in names.
const plainName = /^[^\p{Cc}\p{Bidi_Control}]*$/u

/**
 * The enrollment secret a protected setup asks for. Setup from a link carries its proof instead.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const EnrollmentSecret = Schema.String.check(
  Schema.makeFilter((value) =>
    value.trim() === ""
      ? "Enter the enrollment secret from your setup link."
      : value.length <= 512 || "This secret is too long."
  )
)

/**
 * Setup values. `secret` is checked only when `needsSecret`, because a setup link or a browser setup sends none.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const setupForm = (needsSecret: boolean) =>
  Schema.Struct({
    workspaceName: Schema.String.check(Schema.makeFilter((value) =>
      value.trim() === "" ?
        "Enter a name for your workspace." :
        value.trim().length <= 64 && plainName.test(value) || "Use up to 64 characters for the workspace name."
    )),
    displayName: Schema.String.check(
      Schema.makeFilter((value) =>
        value.trim().length <= 64 && plainName.test(value) || "Use up to 64 characters for your name."
      )
    ),
    secret: needsSecret ? EnrollmentSecret : Schema.String,
    ...newCredentials
  }).check(repeated)
