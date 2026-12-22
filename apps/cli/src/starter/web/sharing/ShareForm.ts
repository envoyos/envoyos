/**
 * The generated `web/src/features/sharing/model/shareForm.ts`: the link form's values and the grant they make.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `model/shareForm.ts` of the sharing feature.
 * @internal
 */
export const shareForm = `import { DocumentGrant } from "@envoyos/sdk/Sharing"
import { Schema } from "effect"

const day = 86400000

const isUuid = Schema.is(Schema.String.check(Schema.isUUID()))

const wholeNumber = (minimum: number, maximum: number, message: string, optional: boolean) =>
  Schema.String.check(Schema.makeFilter((text) =>
    optional && text.trim() === "" ||
    /^[0-9]+$/.test(text.trim()) && Number(text) >= minimum && Number(text) <= maximum ||
    message
  ))

export const ShareForm = Schema.Struct({
  named: Schema.Boolean,
  guest: Schema.String,
  passphrase: Schema.String.check(
    Schema.makeFilter((text) =>
      text === "" || text.length >= 8 && text.length <= 256 || "Use 8 to 256 characters, or leave it empty."
    )
  ),
  days: wholeNumber(1, 365, "Enter 1 to 365 days.", false),
  limit: wholeNumber(1, 1000000, "Enter 1 to 1,000,000 opens, or leave it empty.", true),
  read: Schema.Boolean,
  download: Schema.Boolean,
  comment: Schema.Boolean,
  live: Schema.Boolean
}).check(
  Schema.makeFilter((values) =>
    !values.named || isUuid(values.guest.trim()) || { path: ["guest"], issue: "Paste the guest ID from Console." }
  ),
  Schema.makeFilter((values) =>
    values.read || values.download || { path: ["download"], issue: "Allow reading or downloading." }
  )
)

export const emptyShare: typeof ShareForm.Type = {
  named: false,
  guest: "",
  passphrase: "",
  days: "7",
  limit: "",
  read: true,
  download: false,
  comment: false,
  live: false
}

// Commenting needs reading. A named guest needs no passphrase.
export function shareGrant(values: typeof ShareForm.Type, now: number) {
  return Schema.decodeUnknownSync(DocumentGrant)({
    actions: [
      ...values.read ? ["preview"] : [],
      ...values.download ? ["download"] : [],
      ...values.read && values.comment ? ["comment"] : []
    ],
    live: values.live,
    expiresAt: now + Number(values.days) * day,
    ...values.limit.trim() !== "" && { limit: Number(values.limit) },
    ...values.named ? { guestId: values.guest.trim() } : values.passphrase !== "" && { passphrase: values.passphrase }
  })
}

export const sharingFailures = {
  Conflict: "This note changed. Close Share and open it again.",
  Forbidden: "Sharing needs the owner’s sharing.documents permission."
}
`
