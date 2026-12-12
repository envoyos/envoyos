import { assert, describe, it } from "@effect/vitest"
import { postIdOfLink } from "@envoyos/tide-domain/ask/Subjects"
import * as Option from "effect/Option"

describe("postIdOfLink", () => {
  it.each<[string, string, Option.Option<string>]>([
    ["reads the post id from an x.com status link", "https://x.com/envoy1084/status/1867", Option.some("1867")],
    ["reads it from a twitter.com link", "https://twitter.com/envoy1084/status/1867", Option.some("1867")],
    ["reads it from mobile.x.com", "https://mobile.x.com/envoy1084/status/1867", Option.some("1867")],
    ["reads it from /i/web/status/", "https://x.com/i/web/status/1867", Option.some("1867")],
    ["reads it with a query string", "https://x.com/envoy1084/status/1867?s=20&t=abc", Option.some("1867")],
    ["reads it from a photo link", "https://x.com/envoy1084/status/1867/photo/1", Option.some("1867")],
    ["reads it without the scheme", "x.com/envoy1084/status/1867", Option.some("1867")],
    ["reads nothing from a profile link", "https://x.com/envoy1084", Option.none()],
    ["reads nothing from another site", "https://example.com/envoy1084/status/1867", Option.none()],
    ["reads nothing from a look-alike host", "https://x.com.evil.example/envoy1084/status/1867", Option.none()]
  ])("%s", (_name, link, expected) => {
    assert.deepStrictEqual(postIdOfLink(link), expected)
  })
})
