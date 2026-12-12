import { assert, describe, it } from "@effect/vitest"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { loadedOf, type Page, pageKey, pageOfKey } from "../../../src/lib/paging.ts"

describe("pageKey", () => {
  it("reads back as its query and token", () => {
    assert.deepStrictEqual(pageOfKey(pageKey(`{"account":"a"}`, "40")), { query: `{"account":"a"}`, token: "40" })
  })

  it("the first page has an empty token", () => {
    assert.deepStrictEqual(pageOfKey(pageKey("q", "")), { query: "q", token: "" })
  })
})

describe("loadedOf", () => {
  const first = AsyncResult.success({ items: [1, 2], nextPageToken: "2" })
  const last = AsyncResult.success({ items: [3], nextPageToken: null })

  it("the first page loading: nothing yet", () => {
    assert.deepStrictEqual(loadedOf<number>([AsyncResult.initial()], [""]), {
      items: undefined,
      failed: false,
      more: "loading",
      next: null,
      failedToken: null
    })
  })

  it("the first page failed: failed, with its token to read again", () => {
    assert.deepStrictEqual(loadedOf([AsyncResult.fail<string, Page<number>>("boom")], [""]), {
      items: undefined,
      failed: true,
      more: "failed",
      next: null,
      failedToken: ""
    })
  })

  it("a page with more after it: its items and the next token", () => {
    assert.deepStrictEqual(loadedOf([first], [""]), {
      items: [1, 2],
      failed: false,
      more: "idle",
      next: "2",
      failedToken: null
    })
  })

  it("a later page loading: the items so far", () => {
    assert.deepStrictEqual(loadedOf([first, AsyncResult.initial()], ["", "2"]), {
      items: [1, 2],
      failed: false,
      more: "loading",
      next: null,
      failedToken: null
    })
  })

  it("a later page failed: the items so far, and its token", () => {
    assert.deepStrictEqual(loadedOf([first, AsyncResult.fail<string, Page<number>>("boom")], ["", "2"]), {
      items: [1, 2],
      failed: false,
      more: "failed",
      next: null,
      failedToken: "2"
    })
  })

  it("every page loaded: all the items, done", () => {
    assert.deepStrictEqual(loadedOf([first, last], ["", "2"]), {
      items: [1, 2, 3],
      failed: false,
      more: "done",
      next: null,
      failedToken: null
    })
  })
})
