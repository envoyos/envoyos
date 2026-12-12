import { assert, describe, it } from "@effect/vitest"

import type { CalendarDraft, CalendarPost } from "../../../src/tide/calendar/model.ts"
import { withPending } from "../../../src/tide/calendar/pending.ts"

const POST: CalendarPost = { id: "p", accountId: "a", at: 1000, state: "scheduled", text: "Hello", original: true }
const DRAFT: CalendarDraft = { id: "d", accountId: "a", text: "Later", original: false }

describe("withPending", () => {
  it("nothing pending: the posts and drafts as given", () => {
    assert.deepStrictEqual(withPending([POST], [DRAFT], []), { posts: [POST], drafts: [DRAFT] })
  })

  it("a move: the post at its new time", () => {
    assert.deepStrictEqual(withPending([POST], [], [{ kind: "move", id: "p", at: 2000 }]), {
      posts: [{ ...POST, at: 2000 }],
      drafts: []
    })
  })

  it("a draft scheduled: out of the tray, on the grid", () => {
    assert.deepStrictEqual(withPending([], [DRAFT], [{ kind: "schedule", draft: DRAFT, at: 3000 }]), {
      posts: [{ ...DRAFT, at: 3000, state: "scheduled" }],
      drafts: []
    })
  })

  it("a post unscheduled: off the grid, in the tray", () => {
    assert.deepStrictEqual(withPending([POST], [], [{ kind: "unschedule", post: POST }]), {
      posts: [],
      drafts: [{ id: "p", accountId: "a", text: "Hello", original: true }]
    })
  })

  it("a post unscheduled that the tray already holds is not listed twice", () => {
    const draft = { id: "p", accountId: "a", text: "Hello", original: true }
    assert.deepStrictEqual(withPending([POST], [draft], [{ kind: "unschedule", post: POST }]).drafts, [draft])
  })

  it("a draft scheduled that the posts already hold is drawn once", () => {
    const scheduled: CalendarPost = { ...DRAFT, at: 3000, state: "scheduled" }
    assert.deepStrictEqual(
      withPending([scheduled], [DRAFT], [{ kind: "schedule", draft: DRAFT, at: 4000 }]).posts,
      [{ ...scheduled, at: 4000 }]
    )
  })
})
