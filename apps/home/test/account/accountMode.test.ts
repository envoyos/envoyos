/**
 * Tests which account screen the owner profile and link select.
 */
import { assert, describe, it } from "@effect/vitest"

import { AccountMode, modeOf, type OwnerProfile } from "../../src/features/account/model/accountMode.ts"

const complete: OwnerProfile = { name: null, image: null, setup: "complete" }

describe("modeOf", () => {
  it.each(
    [
      ["a mailed invitation", "", "#invite=link", complete, AccountMode.Invitation({ link: "link" })],
      ["an invitation ready to accept", "", "#claim=code", complete, AccountMode.Claim({ invitation: "code" })],
      ["the recover option", "?recover", "", complete, AccountMode.SignIn({ page: "recover" })],
      ["the pairing option", "?pairing", "", complete, AccountMode.SignIn({ page: "pairing" })],
      ["plain sign-in", "", "", complete, AccountMode.SignIn({ page: undefined })],
      ["sign-in when the profile cannot load", "", "", null, AccountMode.SignIn({ page: undefined })],
      ["a setup link that cannot reach the workspace", "?setup", "", null, AccountMode.Unreachable()],
      ["a loading profile", "?recover", "", undefined, AccountMode.Opening()],
      [
        "setup when no owner exists, whatever the URL",
        "?recover",
        "#claim=code",
        { name: null, image: null, setup: "protected", remaining: 60000 },
        AccountMode.Setup({ protection: "protected", remaining: 60000 })
      ],
      [
        "restore on the recovery server",
        "",
        "",
        { name: null, image: null, setup: "recovery" },
        AccountMode.Restore({ remaining: undefined })
      ],
      [
        "the closed setup window",
        "?setup",
        "",
        { name: null, image: null, setup: "expired" },
        AccountMode.SetupClosed()
      ]
    ] as const
  )("opens %s", (_, search, hash, profile, mode) => {
    assert.deepStrictEqual(modeOf({ search, hash }, profile), mode)
  })
})
