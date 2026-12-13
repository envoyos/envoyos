/**
 * The workspace owner's Tide profile. Platform sign-in and passkeys are independent of this profile.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import { UserId } from "../Ids.ts"

/**
 * The owner's Tide display name: trimmed, 1 to 50 characters.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const UserName = Schema.String.check(Schema.isTrimmed(), Schema.isMinLength(1), Schema.isMaxLength(50)).pipe(
  Schema.annotate({ identifier: "@envoyos/tide-domain/users/User/UserName" })
)

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class User extends Schema.Class<User>("@envoyos/tide-domain/users/User/User")({
  id: UserId,
  name: UserName,
  createdAt: Schema.DateTimeUtc
}) {}
