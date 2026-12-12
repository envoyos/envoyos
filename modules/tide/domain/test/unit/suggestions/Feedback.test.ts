import { assert, describe, it } from "@effect/vitest"
import type { SuggestionId, XPostId } from "@envoyos/tide-domain/Ids"
import { feedbackOf } from "@envoyos/tide-domain/suggestions/Feedback"
import * as DateTime from "effect/DateTime"
import { CYCLE, eventOf, proposedPost } from "../../fixtures/Suggestions.ts"

const SINCE = DateTime.makeUnsafe("2026-12-10T00:00:00Z")
const id = (n: number) => `suggestion_01jf8zq3m27ab8c4d5e6f7g8${String(n).padStart(2, "0")}` as SuggestionId
const POST = "2130361566247735634" as XPostId

const skipped = proposedPost({ id: id(1), status: "skipped" })
const edited = proposedPost({
  id: id(2),
  status: "posted",
  yourDraft: { kind: "post", text: "Shipping beats planning, every time." },
  postedPostId: POST,
  match: { by: "text", similarity: 0.85, confidence: "sure" }
})
const cleared = proposedPost({ id: id(3) })
const noted = proposedPost({ id: id(4), lastNote: "More numbers" })
const expired = proposedPost({ id: id(5), status: "expired", why: "A slow week" })
const mine = proposedPost({ id: id(6), status: "skipped", origin: { kind: "owner" } })

describe("feedbackOf", () => {
  it("a fixed log: grouped newest first; the owner's own and a cleared note left out", () => {
    const feedback = feedbackOf(SINCE, [
      eventOf(skipped, 1, "2026-12-11T09:00:00Z", { kind: "created", draft: skipped.draft }, CYCLE),
      eventOf(skipped, 2, "2026-12-11T10:00:00Z", { kind: "skipped", reasons: ["notMyVoice"], note: "Too smug" }),
      eventOf(edited, 3, "2026-12-11T11:00:00Z", { kind: "edited", before: edited.draft, after: edited.yourDraft! }),
      eventOf(
        edited,
        4,
        "2026-12-11T12:00:00Z",
        { kind: "posted", postId: POST, match: edited.match! },
        { kind: "server", reason: "match" }
      ),
      eventOf(cleared, 5, "2026-12-11T13:00:00Z", { kind: "noted", text: "Shorter" }),
      eventOf(cleared, 6, "2026-12-11T14:00:00Z", { kind: "noted", text: null }),
      eventOf(noted, 7, "2026-12-11T15:00:00Z", { kind: "noted", text: "More numbers" }),
      eventOf(expired, 8, "2026-12-11T16:00:00Z", { kind: "expired" }, { kind: "server", reason: "expiry" }),
      eventOf(mine, 9, "2026-12-11T17:00:00Z", { kind: "skipped", reasons: ["notNow"], note: null })
    ])

    assert.deepStrictEqual(feedback, {
      since: SINCE,
      counts: {
        created: 1,
        kept: 0,
        scheduled: 0,
        posted: 1,
        skipped: 1,
        expired: 1,
        withdrawn: 0,
        edited: 1,
        noted: 3
      },
      skips: [{
        id: id(1),
        kind: "post",
        accountId: skipped.accountId,
        draft: skipped.draft,
        reasons: ["notMyVoice"],
        note: "Too smug",
        at: DateTime.makeUnsafe("2026-12-11T10:00:00Z")
      }],
      edits: [{
        id: id(2),
        kind: "post",
        accountId: edited.accountId,
        before: edited.draft,
        after: edited.yourDraft!,
        at: DateTime.makeUnsafe("2026-12-11T11:00:00Z")
      }],
      notes: [{
        id: id(4),
        accountId: noted.accountId,
        text: "More numbers",
        at: DateTime.makeUnsafe("2026-12-11T15:00:00Z")
      }],
      posted: [{
        id: id(2),
        kind: "post",
        accountId: edited.accountId,
        postId: POST,
        match: { by: "text", similarity: 0.85, confidence: "sure" },
        outcome: null,
        editedBeforePosting: true
      }],
      expired: [{ id: id(5), kind: "post", accountId: expired.accountId, why: "A slow week" }],
      bestAndWorst: { best: [], worst: [] }
    })
  })
})
