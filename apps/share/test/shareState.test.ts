/**
 * Tests how the recipient's screen is derived from the link, redemption and document revision.
 */
import { assert, it } from "@effect/vitest"
import { Forbidden } from "@envoyos/sdk/Errors"
import { Cause } from "effect"
import { AsyncResult } from "effect/reactivity"

import { stateMessage } from "../src/features/share/model/presentation.ts"
import {
  deriveShareState,
  idleUpload,
  Item,
  type ShareInputs,
  ShareState
} from "../src/features/share/model/shareState.ts"

const grant = { session: "session", document: true, live: true, actions: ["preview", "comment"] } as const
const view = (revision: string) => ({ revision, title: "Trip plan", content: "Meet at the station" })

const opened: ShareInputs = {
  fragment: true,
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
    ["expired with a fragment", { ended: "session" }, "Expired"]
  ]

  assert.deepStrictEqual(
    cases.map(([, inputs]) => deriveShareState({ ...opened, ...inputs })._tag),
    cases.map(([, , tag]) => tag)
  )
})

it("tells the recipient whether reopening the link can bring access back", () => {
  const message = (reason: "session" | "revoked" | "left") => stateMessage(ShareState.Expired({ reason }), false)

  assert.include(message("session"), "Open the original link again")
  assert.include(message("left"), "Open the original link again")
  assert.include(message("revoked"), "Ask the owner for a new link")
})
