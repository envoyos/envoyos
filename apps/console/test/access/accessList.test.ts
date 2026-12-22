/** Guest states and the group counts of access lists. */
import { assert, it } from "@effect/vitest"
import { ongoingAccess } from "@envoyos/protocol/IdentityInvitations"
import { GuestId } from "@envoyos/sdk/Identifiers"

import { type Guest, guestState } from "../../src/features/access/model/access.ts"
import { groupCounts } from "../../src/features/access/model/accessGroups.ts"

const now = 1_000_000_000_000
const day = 86400000

const guest = (patch: Partial<Guest>): Guest => ({
  id: "3c7d9a52-8e14-4b6f-a0d2-5f1e6c8b9a03",
  name: "Family editor",
  app: "journal",
  demo: false,
  role: "contributor",
  workspace: "family",
  actions: ["notes.read"],
  revision: 1,
  redeemUntil: now - day,
  createdAt: now - 2 * day,
  guest: GuestId.make("d9264de4-24bc-4695-befa-09c2f906e604"),
  expires: ongoingAccess,
  confirmed: true,
  revoked: false,
  ...patch
})

it("derives each guest's state from claim, approval and expiry", () => {
  const cases = [
    [guest({}), "Active"],
    [guest({ guest: null, confirmed: false, redeemUntil: now - 1 }), "Expired"],
    [guest({ guest: null, confirmed: false, redeemUntil: now + day }), "Pending"],
    [guest({ confirmed: false, expires: now + day }), "Awaiting approval"],
    [guest({ expires: now - 1 }), "Expired"],
    [guest({ revoked: true }), "Revoked"]
  ] as const

  assert.deepStrictEqual(cases.map(([row]) => guestState(row, now)), cases.map(([, state]) => state))
})

it("counts groups from the rows the search matched", () => {
  const matched = [guest({ name: "Family editor" })]

  assert.deepStrictEqual(groupCounts(matched, (row) => guestState(row, now)), [["", 1], ["Active", 1]])
})
