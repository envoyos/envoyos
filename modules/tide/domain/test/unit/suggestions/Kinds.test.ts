import { assert, describe, it } from "@effect/vitest"
import { expiryOf, type SuggestionKind } from "@envoyos/tide-domain/suggestions/Kinds"
import * as DateTime from "effect/DateTime"

const NOW = DateTime.makeUnsafe("2026-12-11T12:00:00Z")
const TARGET = DateTime.makeUnsafe("2026-12-11T09:00:00Z")

describe("expiryOf", () => {
  it.each<[string, SuggestionKind, DateTime.Utc | null, string]>([
    ["a reply to a post made 3 hours ago: 21 hours from now", "reply", TARGET, "2026-12-12T09:00:00.000Z"],
    ["a reply to a post of unknown time: 24 hours from now", "reply", null, "2026-12-12T12:00:00.000Z"],
    ["a mention reply: 48 hours after the mention", "mentionReply", TARGET, "2026-12-13T09:00:00.000Z"],
    ["a quote: 48 hours after the target", "quote", TARGET, "2026-12-13T09:00:00.000Z"],
    ["a post: 7 days from now", "post", null, "2026-12-18T12:00:00.000Z"],
    ["a thread: 14 days", "thread", null, "2026-12-25T12:00:00.000Z"],
    ["an article: 30 days", "article", null, "2027-01-10T12:00:00.000Z"],
    ["a video idea: 30 days", "videoIdea", null, "2027-01-10T12:00:00.000Z"],
    ["a visual: 30 days from now, whatever the target", "visual", TARGET, "2027-01-10T12:00:00.000Z"]
  ])("%s", (_name, kind, target, expected) => {
    assert.strictEqual(DateTime.formatIso(expiryOf(kind, NOW, target)), expected)
  })
})
