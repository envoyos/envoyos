/** The links the shell builds between pages. */
import { assert, describe, it } from "@effect/vitest"

import { linksFor } from "../../src/features/shell/model/links.ts"
import { traceMode, type View } from "../../src/lib/routeView.ts"

const view = (fields: Partial<View> & Pick<View, "page">): View => ({
  since: "1h",
  id: "",
  before: "",
  mode: "all",
  ...fields
})

describe("linksFor", () => {
  it("puts the record in the path only on pages that route it there", () => {
    const href = linksFor(view({ page: "runs" }), new URLSearchParams(), null)
    assert.strictEqual(href("runs", "r 1"), "/runs/r%201?since=1h")
    assert.strictEqual(href("events", "e1"), "/events?since=1h&id=e1")
    assert.strictEqual(href("overview"), "/?since=1h")
    assert.strictEqual(href("traces", "t1"), "/traces/t1?since=1h&mode=all")
  })

  it("keeps the app filter between pages of the same scope", () => {
    const logs = linksFor(view({ page: "logs", app: "notes" }), new URLSearchParams(), null)
    assert.strictEqual(logs("errors"), "/errors?since=1h&app=notes")
    assert.strictEqual(logs("usage"), "/usage?since=1h")

    const app = linksFor(view({ page: "applications", id: "notes" }), new URLSearchParams(), null)
    assert.strictEqual(app("metrics"), "/metrics?since=1h&app=notes")

    const usage = linksFor(view({ page: "usage", app: "notes" }), new URLSearchParams(), null)
    assert.strictEqual(usage("budgets"), "/budgets?since=1h&app=notes")
    assert.strictEqual(usage("usage"), "/usage?since=1h")
  })

  it("keeps the log search only on links to the same page", () => {
    const params = new URLSearchParams({ q: "timeout", trace: "abc" })
    const href = linksFor(view({ page: "logs", level: "error" }), params, null)
    assert.strictEqual(href("logs"), "/logs?since=1h&q=timeout&level=error&trace=abc")
    assert.strictEqual(href("traces"), "/traces?since=1h&mode=all")
  })

  it("keeps the unread folder when paging the inbox", () => {
    const href = linksFor(view({ page: "inbox", inbox: "unread", before: "c1" }), new URLSearchParams(), "demo")
    assert.strictEqual(href("inbox"), "/inbox?since=1h&preview=demo&before=c1&folder=unread")
  })
})

describe("traceMode", () => {
  it("reads the trace mode as a set, in any order", () => {
    assert.strictEqual(traceMode("failures,slow"), "slow,failures")
    assert.strictEqual(traceMode("slow,failures"), "slow,failures")
    assert.strictEqual(traceMode("failures"), "failures")
    assert.strictEqual(traceMode("slow,other"), "all")
    assert.strictEqual(traceMode(null), "all")
  })
})
