/**
 * Tests that the preview actions replay from the saved log and that the scenarios cover every action.
 */
// oxlint-disable-next-line import/no-unassigned-import -- the share atoms read `location` when they load
import "./browser.ts"

import { assert, it } from "@effect/vitest"
import * as Store from "@envoyos/preview/Store"
import * as Testing from "@envoyos/preview/Testing"
import { Effect } from "effect"

import * as Share from "../../src/preview/actions/share.ts"
import { castOf, type Scenario } from "../../src/preview/cast.ts"
import { makeWorld } from "../../src/preview/world/share.ts"
import { now } from "./harness.ts"

const storeOf = (scenario: Scenario) =>
  Store.layer({
    app: "share",
    scenario,
    world: (at) => makeWorld(castOf(scenario), at),
    actions: Share.actions,
    session: "recipient",
    now
  })

const revision = makeWorld(castOf("document"), now).documents[0]!.revisions[0]!.revision
const upload = "00000000-0000-4000-8000-0000000007d0"
const refused = "00000000-0000-4000-8000-0000000007d1"
const aborted = "00000000-0000-4000-8000-0000000007d2"
const sha256 = "b".repeat(64)

// Each scenario replays the actions its links allow; together they cover every action.
const runs: ReadonlyArray<{ readonly scenario: Scenario; readonly entries: ReadonlyArray<Store.Entry> }> = [
  {
    scenario: "file",
    entries: [Share.redeem("notes"), Share.failPreview("notes", true), Share.failPreview("notes", false)]
  },
  {
    scenario: "document",
    entries: [
      Share.redeem("itinerary"),
      Share.comment("itinerary", revision, "Looks good."),
      Share.updateDocument(castOf("document").documents[0]!.id)
    ]
  },
  {
    scenario: "drop",
    entries: [
      Share.redeem("inbox"),
      Share.sendText("note", "See you Friday."),
      Share.startUpload("inbox", "first", "draft.txt", "text/plain", 13, sha256),
      Share.receivePart(upload, 1),
      Share.completeUpload(upload),
      Share.refuseUploads("inbox", true),
      Share.startUpload("inbox", "second", "large.bin", "application/octet-stream", 8, sha256),
      Share.failUpload(refused),
      Share.startUpload("inbox", "third", "later.txt", "text/plain", 8, sha256),
      Share.abortUpload(aborted)
    ]
  },
  { scenario: "expired", entries: [Share.redeem("plan"), Share.expire("boarding"), Share.revoke("plan")] }
]

it.effect("replays every action from the saved log", () =>
  Effect.forEach(runs, ({ entries, scenario }) => {
    const names = new Set(entries.map((entry) => entry.name))

    return Testing.checkReplay({
      layer: storeOf(scenario),
      actions: Share.actions.filter((action) => names.has(action.name)),
      entries
    })
  }))

it("covers every action across the scenarios", () => {
  const covered = new Set(runs.flatMap(({ entries }) => entries.map((entry) => entry.name)))

  assert.deepStrictEqual(Share.actions.filter((action) => !covered.has(action.name)).map((action) => action.name), [])
})
