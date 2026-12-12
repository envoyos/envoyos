import { assert, describe, it } from "@effect/vitest"
import type { XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import { parsePost } from "@envoyos/tide-x/Posts"
import * as DateTime from "effect/DateTime"
import * as Result from "effect/Result"
import { postFixture } from "../utils/Fixtures.ts"

const parse = (raw: ReturnType<typeof postFixture>) => Result.getOrThrow(parsePost(raw))

describe("parsePost", () => {
  it("a long post: the full note's text, not X's cut", () => {
    const { post } = parse(postFixture("long"))

    assert.deepStrictEqual(
      { isLong: post.isLong, length: [...post.text].length, start: post.text.slice(0, 54), range: post.displayRange },
      { isLong: true, length: 1725, start: "Personal Update: I'm looking for a new role in crypto.", range: [0, 1725] }
    )
  })

  it("an article: title, preview, cover and when it was published", () => {
    const { post } = parse(postFixture("article"))

    assert.deepStrictEqual(
      { ...post.article, previewText: post.article?.previewText?.slice(0, 46) },
      {
        id: "2123991777585647616",
        title: "How to Make Claude Design Like a Real Studio",
        previewText: "claude can build almost anything now. ask it f",
        coverUrl: "https://pbs.twimg.com/media/HXnvoUTXQAAls9v.jpg",
        publishedAt: DateTime.makeUnsafe("2026-11-21T22:32:13.000Z"),
        text: null
      }
    )
  })

  it("a poll: choices, votes, end and whether final", () => {
    const { post } = parse(postFixture("poll"))

    assert.deepStrictEqual(post.poll, {
      choices: [{ label: "Yes", votes: 1101 }, { label: "No", votes: 1435 }],
      endsAt: DateTime.makeUnsafe("2026-12-09T04:10:08.000Z"),
      final: true
    })
  })

  it("a link card: its expanded link, words and largest image", () => {
    const { post } = parse(postFixture("card"))

    assert.deepStrictEqual(post.card, {
      kind: "summary_large_image",
      url: "https://wedgie.dev",
      title: "Give yourself a wedgie.",
      description: "A pocket computer with a crypto chip. Three off-the-shelf parts. MIT everything.",
      domain: "wedgie.dev",
      image: {
        url: "https://pbs.twimg.com/card_img/2128861730038333440/FTCZcbAV?format=jpg&name=800x419",
        width: 800,
        height: 419,
        altText: "A wedgie: a white 3D-printed pocket computer asking to sign a Safe transaction that sends 250 USDC."
      }
    })
  })

  it("photos: X's URL and the original's size", () => {
    const { post } = parse(postFixture("photos"))

    assert.deepStrictEqual(
      post.media.map((media) => media.kind === "photo" ? [media.url, media.width, media.height] : []),
      [
        ["https://pbs.twimg.com/media/HZACRcLbIAAQm3O.jpg", 2400, 1350]
      ]
    )
  })

  it("a video: poster, length and every variant", () => {
    const { post } = parse(postFixture("video"))
    const [video] = post.media

    assert.deepStrictEqual(
      video?.kind === "video" && {
        posterUrl: video.posterUrl,
        durationMs: video.durationMs,
        kinds: video.variants.map((variant) => variant.contentType)
      },
      {
        posterUrl: "https://pbs.twimg.com/amplify_video_thumb/2130353612706447360/img/sALyNbkfonwGpqC9.jpg",
        durationMs: 14833,
        kinds: ["application/x-mpegURL", "video/mp4", "video/mp4", "video/mp4", "video/mp4"]
      }
    )
  })

  it("a GIF: one looping MP4 and its poster", () => {
    const { post } = parse(postFixture("gif"))

    assert.deepStrictEqual(
      post.media.map((media) => [media.kind, media.kind === "photo" ? null : media.variants.length]),
      [
        ["gif", 1]
      ]
    )
  })

  it("a quote, a repost and a reply point at their posts", () => {
    assert.strictEqual(parse(postFixture("quote")).post.quoteOf, "2130349892216475852")
    assert.strictEqual(parse(postFixture("repost")).post.repostOf, "2130015447437221971")
    assert.deepStrictEqual(parse(postFixture("reply")).post.replyTo, {
      postId: "2130516088366739643" as XPostId,
      userId: "1319144790345371648" as XUserId,
      handle: "tg_cryptos"
    })
  })

  it("a reply's shown text starts after the mentions it opens with", () => {
    const { post } = parse(postFixture("reply"))

    assert.deepStrictEqual(post.displayRange, [12, 119])
  })

  it("counts, views from X's string, and the date", () => {
    const { post } = parse(postFixture("poll"))

    assert.deepStrictEqual(
      { counts: post.counts, createdAt: post.createdAt },
      {
        counts: { views: 80401, likes: 116, replies: 11, reposts: 1, quotes: 0, bookmarks: 9 },
        createdAt: DateTime.makeUnsafe("2026-12-08T04:10:09.000Z")
      }
    )
  })

  it("an edited post: every version's id", () => {
    const raw = postFixture("photos")

    const { post } = parse({ ...raw, edit_control: { edit_tweet_ids: ["2130205132935885000", raw.rest_id] } })

    assert.deepStrictEqual<ReadonlyArray<string>>(post.editIds, ["2130205132935885000", "2130205132935885028"])
  })

  it("a post never edited has no versions", () => {
    assert.deepStrictEqual(parse(postFixture("photos")).post.editIds, [])
  })

  it("a community note's text", () => {
    const { post } = parse({
      ...postFixture("photos"),
      birdwatch_pivot: { subtitle: { text: "Readers added context." } }
    })

    assert.strictEqual(post.communityNote, "Readers added context.")
  })

  it("what the account that saw it did: liked, bookmarked, reposted", () => {
    const raw = postFixture("photos")

    const { state } = parse({ ...raw, legacy: { ...raw.legacy, favorited: true, bookmarked: false, retweeted: true } })

    assert.deepStrictEqual(state, { liked: true, bookmarked: false, reposted: true })
  })

  it("a mention X couldn't resolve has no id", () => {
    const raw = postFixture("reply")

    const { post } = parse({
      ...raw,
      legacy: {
        ...raw.legacy,
        entities: { user_mentions: [{ screen_name: "someone", id_str: "", indices: [0, 8] }] }
      }
    })

    assert.deepStrictEqual(post.entities.mentions, [{ handle: "someone", xUserId: null, indices: [0, 8] }])
  })

  it("a date X didn't format: fails, with the date", () => {
    const raw = postFixture("photos")

    const result = parsePost({ ...raw, legacy: { ...raw.legacy, created_at: "yesterday" } })

    assert.deepStrictEqual(result, Result.fail("created_at isn't a date: yesterday"))
  })
})

describe("parsePost, X's current shape (details, counts, media_entities2)", () => {
  it("a post with photos: text, author, date, counts, views and each photo", () => {
    const { post, state } = parse(postFixture("photos", "current"))

    assert.deepStrictEqual(
      {
        id: post.id,
        authorId: post.authorId,
        start: post.text.slice(0, 63),
        displayRange: post.displayRange,
        createdAt: post.createdAt,
        conversationId: post.conversationId,
        lang: post.lang,
        counts: post.counts,
        media: post.media,
        state
      },
      {
        id: "2131046287994724486" as XPostId,
        authorId: "1500166468851412998" as XUserId,
        start: "This is one of the largest frozen Bitcoin addresses in history:",
        displayRange: [0, 1004],
        createdAt: DateTime.makeUnsafe("2026-12-10T15:20:02.000Z"),
        conversationId: "2131046287994724486" as XPostId,
        lang: "en",
        counts: { views: 45933, likes: 199, replies: 12, reposts: 17, quotes: 0, bookmarks: 69 },
        media: [
          {
            kind: "photo",
            mediaKey: "3_2131046281816440832",
            url: "https://pbs.twimg.com/media/HZL_TXOWAAAHGrc.jpg",
            width: 1320,
            height: 1052,
            altText: null
          },
          {
            kind: "photo",
            mediaKey: "3_2131046281812267008",
            url: "https://pbs.twimg.com/media/HZL_TXNWUAA7f3k.jpg",
            width: 1200,
            height: 1200,
            altText: null
          }
        ],
        state: { liked: false, bookmarked: false, reposted: false }
      }
    )
  })

  it("a long post: the full note's text, not X's cut", () => {
    const { post } = parse(postFixture("long", "current"))

    assert.deepStrictEqual(
      { isLong: post.isLong, length: [...post.text].length, range: post.displayRange },
      { isLong: true, length: 1004, range: [0, 1004] }
    )
  })

  it("a video: its key, poster, size, length and every variant", () => {
    const [video] = parse(postFixture("video", "current")).post.media

    assert.deepStrictEqual(
      video?.kind === "video" && {
        mediaKey: video.mediaKey,
        posterUrl: video.posterUrl,
        size: [video.width, video.height],
        durationMs: video.durationMs,
        kinds: video.variants.map((variant) => variant.contentType)
      },
      {
        mediaKey: "13_2131011415334916096",
        posterUrl: "https://pbs.twimg.com/amplify_video_thumb/2131011415334916096/img/-sNQLSCIRhS9IaOw.jpg",
        size: [2560, 1440],
        durationMs: 94001,
        kinds: ["application/x-mpegURL", "video/mp4", "video/mp4", "video/mp4", "video/mp4"]
      }
    )
  })

  it("a GIF: its key and one looping MP4", () => {
    const { post } = parse(postFixture("gif", "current"))

    assert.deepStrictEqual(
      post.media.map((media) => [media.kind, media.mediaKey, media.kind === "photo" ? null : media.variants.length]),
      [["gif", "16_2131090795629608960", 1]]
    )
  })

  it("a quote, a repost and a reply point at their posts", () => {
    assert.strictEqual(parse(postFixture("quote", "current")).post.quoteOf, "2130967339881361563")
    assert.strictEqual(parse(postFixture("repost", "current")).post.repostOf, "2131019245681050075")
    assert.deepStrictEqual(parse(postFixture("reply", "current")).post.replyTo, {
      postId: "2130782963428380987" as XPostId,
      userId: "1749276256741253120" as XUserId,
      handle: "First_Ledger"
    })
  })

  it("a reply: its mention, and its shown text after it", () => {
    const { post } = parse(postFixture("reply", "current"))

    assert.deepStrictEqual(
      { mentions: post.entities.mentions, displayRange: post.displayRange },
      {
        mentions: [{ handle: "First_Ledger", xUserId: "1749276256741253120" as XUserId, indices: [0, 13] }],
        displayRange: [14, 34]
      }
    )
  })

  it("a link card: its expanded link, words and largest image", () => {
    const { post } = parse(postFixture("card", "current"))

    assert.deepStrictEqual(post.card, {
      kind: "summary_large_image",
      url: "https://github.com/lgalabru/solana-slh-dsa",
      title: "GitHub - lgalabru/solana-slh-dsa: ⚠️ Experiment - SLH-DSA (FIPS 205) verifier as a Solana program,...",
      description:
        "⚠️ Experiment - SLH-DSA (FIPS 205) verifier as a Solana program, written in Lean - lgalabru/solana-slh-dsa",
      domain: "github.com",
      image: {
        url: "https://pbs.twimg.com/card_img/2131137158865960960/hyEaEWDW?format=jpg&name=800x419",
        width: 800,
        height: 419,
        altText: null
      }
    })
  })

  it("an article: its id, title and cover", () => {
    const { article } = parse(postFixture("article", "current")).post

    assert.deepStrictEqual(
      { id: article?.id, title: article?.title, coverUrl: article?.coverUrl },
      {
        id: "2128891782574571522",
        title: "I gave an AI agent $50 and four rules. Then I tried to make it break them.",
        coverUrl: "https://pbs.twimg.com/media/HYtaRqlaAAARvWA.jpg"
      }
    )
  })

  it("an edited post: every version's id", () => {
    assert.deepStrictEqual<ReadonlyArray<string>>(parse(postFixture("edited", "current")).post.editIds, [
      "2131272053475209359",
      "2131272890414678199"
    ])
  })

  it("a community note's text", () => {
    assert.strictEqual(
      parse(postFixture("note", "current")).post.communityNote?.slice(0, 40),
      "Le \"lien direct\" mène d'abord à tivollem"
    )
  })

  it("a post a notification points at has no date: the one in its id", () => {
    const raw = postFixture("reply", "current")
    const { created_at_ms: _, ...details } = raw.details!

    const { post } = parse({ ...raw, details })

    assert.deepStrictEqual(post.createdAt, DateTime.makeUnsafe("2026-12-10T05:41:58.000Z"))
  })

  it("a post with no counts: fails", () => {
    const { counts: _, ...raw } = postFixture("photos", "current")

    assert.deepStrictEqual(parsePost(raw), Result.fail("no counts in counts or legacy"))
  })
})
