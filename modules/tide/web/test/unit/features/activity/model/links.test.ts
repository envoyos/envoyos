import { assert, describe, it } from "@effect/vitest"
import { OpenedLink } from "@envoyos/tide-domain/activity/Activity"
import * as DateTime from "effect/DateTime"
import { byDomain } from "../../../../../src/features/activity/model/links.ts"

const card = (domain: string | null) => ({
  kind: "summary",
  url: "https://t.co/x",
  title: "A title",
  description: null,
  domain,
  image: null
})
const link = (href: string, at: number, domain: string | null = null) =>
  new OpenedLink({ href, at: DateTime.makeUnsafe(at), post: null, linkCard: domain === null ? null : card(domain) })

describe("byDomain", () => {
  it("a link card's domain names the site", () => {
    const opened = link("https://t.co/abc", 1, "fieldnotes.blog")
    assert.deepStrictEqual(byDomain([opened]), [{ domain: "fieldnotes.blog", links: [opened] }])
  })

  it("without a card, the host without www", () => {
    const opened = link("https://www.shipped.news/a", 1)
    assert.deepStrictEqual(byDomain([opened]), [{ domain: "shipped.news", links: [opened] }])
  })

  it("the site opened most first, then the most recent", () => {
    const a1 = link("https://a.dev/1", 5)
    const b1 = link("https://b.dev/1", 9)
    const a2 = link("https://a.dev/2", 3)
    const c1 = link("https://c.dev/1", 8)
    assert.deepStrictEqual(byDomain([b1, c1, a1, a2]).map((group) => group.domain), ["a.dev", "b.dev", "c.dev"])
  })

  it("no links: no sites", () => {
    assert.deepStrictEqual(byDomain([]), [])
  })
})
