import { assert, describe, it } from "@effect/vitest"
import { SuggestionId, XPostId } from "@envoyos/tide-domain/Ids"
import { type Candidate, matchOf, type OwnPost, type Verdict } from "@envoyos/tide-domain/matching/Match"

const DAY = 86_400_000
const TARGET = XPostId.make("42")
const ONE = SuggestionId.make("suggestion_01m9d3xr80f8dr5gymwqvafe61")
const TWO = SuggestionId.make("suggestion_01m9d3xr80f8dr5gymwqvafe62")
const TEXT = "Typed errors made our retries boring in the best way possible"

const post = (fields: Partial<OwnPost>): OwnPost => ({
  id: XPostId.make("100"),
  text: TEXT,
  replyTo: null,
  quoteOf: null,
  articleTitle: null,
  at: DAY,
  chain: [],
  ...fields
})

const candidate = (fields: Partial<Candidate> & Pick<Candidate, "draft">): Candidate => ({
  id: ONE,
  kind: fields.draft.kind,
  targetPostId: null,
  createdAt: 0,
  postedWithoutPost: false,
  ...fields
})

const thread = candidate({
  draft: {
    kind: "thread",
    parts: [{ text: TEXT }, { text: "Here is how we got there step by step" }, { text: "And what it cost us" }]
  }
})

describe("matchOf", () => {
  it.each<[string, OwnPost, ReadonlyArray<Candidate>, ReadonlySet<string>, Verdict]>([
    [
      "a reply posted with different words: sure, by target",
      post({ text: "We do the same with our queue", replyTo: TARGET }),
      [candidate({ draft: { kind: "reply", angle: "Share how the team handles retries" }, targetPostId: TARGET })],
      new Set(),
      { _tag: "Sure", id: ONE, match: { by: "target", similarity: 0, confidence: "sure" } }
    ],
    [
      "a reply to another post with the same words: none",
      post({ replyTo: XPostId.make("7") }),
      [candidate({ draft: { kind: "reply", angle: "x", text: TEXT }, targetPostId: TARGET })],
      new Set(),
      { _tag: "None" }
    ],
    [
      "a quote of the target: sure, by quote",
      post({ quoteOf: TARGET }),
      [candidate({ draft: { kind: "quote", text: TEXT }, targetPostId: TARGET })],
      new Set(),
      { _tag: "Sure", id: ONE, match: { by: "quote", similarity: 1, confidence: "sure" } }
    ],
    [
      "a post posted as drafted: sure, by text",
      post({}),
      [candidate({ draft: { kind: "post", text: TEXT } })],
      new Set(),
      { _tag: "Sure", id: ONE, match: { by: "text", similarity: 1, confidence: "sure" } }
    ],
    [
      "a post half rewritten (0.6): unsure",
      post({ text: "Typed errors made our retries boring and quite calm" }),
      [candidate({ draft: { kind: "post", text: "Typed errors made our retries boring and very calm" } })],
      new Set(),
      { _tag: "Unsure", candidates: [{ id: ONE, similarity: 0.6 }] }
    ],
    [
      "a post as a reply: none",
      post({ replyTo: TARGET }),
      [candidate({ draft: { kind: "post", text: TEXT } })],
      new Set(),
      { _tag: "None" }
    ],
    [
      "two post suggestions alike: unsure with both, the closer first",
      post({}),
      [
        candidate({ id: TWO, draft: { kind: "post", text: "Typed errors made our retries boring in the best way" } }),
        candidate({ draft: { kind: "post", text: TEXT } })
      ],
      new Set(),
      { _tag: "Unsure", candidates: [{ id: ONE, similarity: 1 }, { id: TWO, similarity: 0.9 }] }
    ],
    [
      "a thread, part 1 posted as drafted: sure",
      post({}),
      [thread],
      new Set(),
      { _tag: "Sure", id: ONE, match: { by: "thread", similarity: 1, confidence: "sure" } }
    ],
    [
      "a thread, part 1 at 0.7 and the chain's first reply matching part 2: sure",
      post({ text: "Typed errors made our retries boring in the", chain: ["Here is how we got there step by step"] }),
      [thread],
      new Set(),
      { _tag: "Sure", id: ONE, match: { by: "thread", similarity: 0.7, confidence: "sure" } }
    ],
    [
      "a thread, part 1 at 0.7 and no chain: unsure",
      post({ text: "Typed errors made our retries boring in the" }),
      [thread],
      new Set(),
      { _tag: "Unsure", candidates: [{ id: ONE, similarity: 0.7 }] }
    ],
    [
      "an article whose title matches: sure, by text",
      post({ text: "", articleTitle: "Why typed errors make retries boring" }),
      [candidate({
        draft: { kind: "article", title: "Why typed errors make retries boring", parts: [{ text: "Body" }] }
      })],
      new Set(),
      { _tag: "Sure", id: ONE, match: { by: "text", similarity: 1, confidence: "sure" } }
    ],
    [
      "a video idea with its hook as the post's text: none",
      post({}),
      [candidate({ draft: { kind: "videoIdea", hook: TEXT, beats: ["One"] } })],
      new Set(),
      { _tag: "None" }
    ],
    [
      "a rejected pair: never offered again",
      post({}),
      [candidate({ draft: { kind: "post", text: TEXT } })],
      new Set([`${ONE} 100`]),
      { _tag: "None" }
    ],
    [
      "a suggestion made 31 days before the post: none",
      post({ at: 31 * DAY }),
      [candidate({ draft: { kind: "post", text: TEXT } })],
      new Set(),
      { _tag: "None" }
    ],
    [
      "a suggestion made 5 minutes after the post: still matches",
      post({ at: DAY }),
      [candidate({ draft: { kind: "post", text: TEXT }, createdAt: DAY + 5 * 60_000 })],
      new Set(),
      { _tag: "Sure", id: ONE, match: { by: "text", similarity: 1, confidence: "sure" } }
    ],
    [
      "two alike, one the owner said was posted: sure for that one",
      post({}),
      [
        candidate({ id: TWO, draft: { kind: "post", text: TEXT } }),
        candidate({ draft: { kind: "post", text: TEXT }, postedWithoutPost: true })
      ],
      new Set(),
      { _tag: "Sure", id: ONE, match: { by: "text", similarity: 1, confidence: "sure" } }
    ]
  ])("%s", (_name, own, candidates, rejected, expected) => {
    assert.deepStrictEqual(matchOf(own, candidates, rejected), expected)
  })
})
