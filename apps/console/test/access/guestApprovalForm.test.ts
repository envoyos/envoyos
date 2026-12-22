/**
 * The owner's approval accepts the code Home shows the guest, however the owner types it.
 */
import { assert, it } from "@effect/vitest"
import { guestCode } from "@envoyos/protocol/IdentityInvitations"
import { Schema } from "effect"

import { guestApprovalForm } from "../../src/features/access/model/guestApprovalForm.ts"

const guest = "3f2c4de4-24bc-4695-befa-09c2f9069a1b"

it("accepts the guest code Home shows, in any case and with or without the hyphen", () => {
  const accepts = Schema.is(guestApprovalForm(guest))

  assert.strictEqual(guestCode(guest), "3F2C-9A1B")
  for (const code of ["3F2C-9A1B", "3f2c9a1b", " 3f2c 9a1b "]) assert.isTrue(accepts({ code }), code)
  for (const code of ["", "069a1b", "9A1B-3F2C"]) assert.isFalse(accepts({ code }), code)
})
