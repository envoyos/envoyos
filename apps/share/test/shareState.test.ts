/**
 * Tests how the recipient's screen is derived from the link, redemption and document revision.
 */
import { assert, it } from "@effect/vitest"
import { Forbidden } from "@envoyos/sdk/Errors"
import { Cause } from "effect"
import { AsyncResult } from "effect/reactivity"

import { deriveShareState, idleUpload, Item, type ShareInputs } from "../src/features/share/model/shareState.ts"

const grant = { session: "session", document: true, live: true, actions: ["preview", "comment"] } as const
const view = (revision: string) => ({ revision, title: "Trip plan", content: "Meet at the station" })

const opened: ShareInputs = {
  fragment: true,
  ended: false,
  attempts: 0,
  redeem: AsyncResult.success(grant),
  item: AsyncResult.success(Item.Document({ view: view("b".repeat(64)) })),
  reviewed: "b".repeat(64),
  verified: true,
  upload: idleUpload
}

it("derives the recipient's screen from the link, redemption and document revision", () => {
  const cases: ReadonlyArray<readonly [string, Partial<ShareInputs>, string]> = [
    ["no fragment", { fragment: false, redeem: AsyncResult.initial() }, "NoKey"],
    [
      "refused redemption",
      { attempts: 1, redeem: AsyncResult.failure(Cause.fail(new Forbidden())) },
      "WrongPassphrase"
    ],
    [
      "unreachable host",
      { attempts: 1, redeem: AsyncResult.failure(Cause.fail(new Error("offline"))) },
      "NeedsPassphrase"
    ],
    ["reviewed revision", {}, "Ready"],
    ["newer revision", { reviewed: "a".repeat(64) }, "Updated"],
    ["expired with a fragment", { ended: true }, "Expired"]
  ]

  assert.deepStrictEqual(
    cases.map(([, inputs]) => deriveShareState({ ...opened, ...inputs })._tag),
    cases.map(([, , tag]) => tag)
  )
})
