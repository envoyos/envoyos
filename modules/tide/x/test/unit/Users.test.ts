import { assert, describe, it } from "@effect/vitest"
import type { XUserId } from "@envoyos/tide-domain/Ids"
import { RawUser } from "@envoyos/tide-x/Raw"
import { parseUser } from "@envoyos/tide-x/Users"
import * as DateTime from "effect/DateTime"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import { responseFixture } from "../utils/Fixtures.ts"

const merak = {
  rest_id: "2067542529097007104",
  core: { screen_name: "merak_fm", name: "merak.fm", created_at: "Thu Jun 18 09:40:15 +0000 2026" },
  avatar: { image_url: "https://pbs.twimg.com/profile_images/2102406648174141440/PMFDLkob_normal.jpg" },
  profile_bio: {
    description: "Talks with people who build, think, wonder, enjoy life, and go places.",
    entities: { url: { urls: [{ url: "https://t.co/abc", expanded_url: "https://www.merak.fm/", indices: [0, 23] }] } }
  },
  location: { location: "" },
  relationship_counts: { followers: 27, following: 76 },
  tweet_counts: { tweets: 65 },
  action_counts: { favorites_count: 221 },
  is_blue_verified: false,
  privacy: { protected: false },
  relationship_perspectives: { following: true, followed_by: true }
}

const decode = Schema.decodeUnknownSync(RawUser)

describe("parseUser", () => {
  it("a profile as X sends it since 2026-12-11: verified, joined and affiliate read where X moved them", () => {
    const body = responseFixture("UserByScreenName", 2, "current") as {
      data: { user_result_by_screen_name: { result: unknown } }
    }

    const parsed = Result.getOrThrow(parseUser(decode(body.data.user_result_by_screen_name.result)))

    assert.deepStrictEqual(
      parsed && { verified: parsed.user.verified, joinedAt: parsed.user.joinedAt, affiliate: parsed.user.affiliate },
      {
        verified: true,
        joinedAt: DateTime.makeUnsafe("2009-04-27T14:11:13.000Z"),
        affiliate: {
          label: "Ripple",
          imageUrl: "https://pbs.twimg.com/profile_images/1890459435207913472/MyH2IKhR_bigger.jpg",
          url: "https://x.com/Ripple"
        }
      }
    )
  })

  it("X's current shape: profile, counts and how they stand towards the account", () => {
    const parsed = Result.getOrThrow(parseUser(decode(merak)))

    assert.deepStrictEqual(parsed && { ...parsed.user, relationship: parsed.relationship }, {
      id: "2067542529097007104" as XUserId,
      handle: "merak_fm",
      name: "merak.fm",
      bio: "Talks with people who build, think, wonder, enjoy life, and go places.",
      location: null,
      website: "https://www.merak.fm/",
      avatarUrl: "https://pbs.twimg.com/profile_images/2102406648174141440/PMFDLkob_normal.jpg",
      bannerUrl: null,
      verified: false,
      verifiedType: null,
      affiliate: null,
      protected: false,
      joinedAt: DateTime.makeUnsafe("2026-06-18T09:40:15.000Z"),
      followers: 27,
      following: 76,
      posts: 65,
      likes: 221,
      pinnedPostIds: [],
      relationship: { following: true, followedBy: true }
    })
  })

  it("X's older shape (legacy): read the same way", () => {
    const parsed = Result.getOrThrow(parseUser(decode({
      rest_id: "587384800",
      legacy: {
        screen_name: "older",
        name: "Older",
        followers_count: 10,
        friends_count: 3,
        statuses_count: 7,
        following: false,
        followed_by: true
      }
    })))

    assert.deepStrictEqual(
      parsed &&
        [parsed.user.handle, parsed.user.followers, parsed.user.following, parsed.user.posts, parsed.relationship],
      ["older", 10, 3, 7, { following: false, followedBy: true }]
    )
  })

  it("a reference without a profile: nothing", () => {
    assert.deepStrictEqual(parseUser(decode({ rest_id: "587384800" })), Result.succeed(undefined))
  })

  it("without perspectives: no relationship", () => {
    const { relationship_perspectives: _, ...rest } = merak

    assert.strictEqual(Result.getOrThrow(parseUser(decode(rest)))?.relationship, null)
  })

  it("an affiliation: the organisation's name, badge and profile on x.com", () => {
    const parsed = Result.getOrThrow(parseUser(decode({
      ...merak,
      affiliates_highlighted_label: {
        label: {
          badge: { url: "https://pbs.twimg.com/profile_images/2110452337764413440/6WKZL9q3_bigger.jpg" },
          description: "Cloudflare",
          url: { url: "https://twitter.com/Cloudflare", urlType: "DeepLink" },
          userLabelDisplayType: "Badge",
          userLabelType: "BusinessLabel"
        }
      }
    })))

    assert.deepStrictEqual(parsed?.user.affiliate, {
      label: "Cloudflare",
      imageUrl: "https://pbs.twimg.com/profile_images/2110452337764413440/6WKZL9q3_bigger.jpg",
      url: "https://x.com/Cloudflare"
    })
  })

  it("X's empty label: no affiliation", () => {
    const parsed = Result.getOrThrow(parseUser(decode({ ...merak, affiliates_highlighted_label: {} })))

    assert.strictEqual(parsed?.user.affiliate, null)
  })
})

describe("parseUser, a slim copy", () => {
  it("a profile with only its handle and avatar (an analytics page's account): what it lacks is named unknown", () => {
    const parsed = parseUser({
      rest_id: "1000000000000000001",
      core: { screen_name: "sample123", name: "Morgan" },
      avatar: { image_url: "https://pbs.twimg.com/profile_images/1/a.jpg" }
    } as unknown as RawUser)

    assert.deepStrictEqual(Result.getOrThrow(parsed)?.unknown, [
      "followers",
      "following",
      "posts",
      "likes",
      "bio",
      "website",
      "location",
      "bannerUrl",
      "joinedAt",
      "pinnedPostIds"
    ])
  })
})
