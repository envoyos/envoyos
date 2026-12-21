/**
 * The guest invitation form of one installed app.
 * @stability unstable
 * @since 0.0.1
 */
import { Invite } from "@envoyos/api/Installations"
import { Schema, SchemaGetter } from "effect"

/**
 * Whether a permission only reads or lists records. Readers get only these, and every guest needs one.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const readsRecords = (action: string) => /\.(read|list)$/.test(action)

const role = Schema.String.pipe(Schema.decodeTo(Invite.fields.role, {
  decode: SchemaGetter.passthrough({ strict: false }),
  encode: SchemaGetter.passthrough({ strict: false })
}))

/**
 * What the dialog holds. `days` is text, and `0` means ongoing access.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const GuestInviteValues = Schema.Struct({
  label: Schema.String.check(
    Schema.makeFilter((text) => text.trim() !== "" || "Enter the guest’s name."),
    Schema.makeFilter((text) => text.trim().length <= 100 || "Use 100 characters or fewer.")
  ),
  role,
  workspace: Schema.String,
  days: Schema.String,
  actions: Schema.Array(Schema.String)
})

/**
 * Decode the dialog to the invitation the API takes, for the installation revision the owner reviewed. Testers get
 * a separate sandbox workspace. Each issue sits on the field it names.
 *
 * ```ts
 * import { Schema } from "effect"
 * import { guestInviteForm } from "./features/platform/model/guestInviteForm.ts"
 *
 * Schema.decodeSync(guestInviteForm(2))({
 *   label: "Sam",
 *   role: "reader",
 *   workspace: "family",
 *   days: "7",
 *   actions: ["notes.read"]
 * }) // { label: "Sam", revision: 2, role: "reader", workspace: "family", actions: ["notes.read"], days: 7 }
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const guestInviteForm = (revision: number) =>
  GuestInviteValues.check(
    Schema.makeFilter(({ role, workspace }) =>
      role === "tester" || /^(?!test-)[a-z][a-z0-9-]{0,47}$/.test(workspace.trim()) || {
        path: ["workspace"],
        issue: "Start with a lowercase letter. Use lowercase letters, digits and hyphens. The test- prefix is reserved."
      }
    ),
    Schema.makeFilter(({ role, days }) => {
      const [minimum, maximum] = role === "tester" ? [1, 30] : [0, 365]
      const value = Number(days)

      return /^[0-9]+$/.test(days.trim()) && value >= minimum && value <= maximum || {
        path: ["days"],
        issue: role === "tester" ? "Test access lasts 1 to 30 days." : "Use 1 to 365 days, or 0 for ongoing access."
      }
    }),
    Schema.makeFilter(({ role, actions }) =>
      actions.some(readsRecords) && (role !== "reader" || actions.every(readsRecords)) || {
        path: ["actions"],
        issue: "Keep at least one read or list permission."
      }
    )
  ).pipe(
    Schema.decodeTo(Invite, {
      decode: SchemaGetter.transform((values) => ({
        revision,
        label: values.label.trim(),
        role: values.role,
        workspace: values.role === "tester" ? "sandbox" : values.workspace.trim(),
        actions: values.actions,
        days: Number(values.days)
      })),
      encode: SchemaGetter.transform((invite) => ({
        label: invite.label,
        role: invite.role,
        workspace: invite.workspace,
        days: String(invite.days),
        actions: invite.actions
      }))
    })
  )
