// People for service-level tests of what tide keeps of a person: a full profile, changed field by field where needed.
import type { XUserId } from "@envoyos/tide-domain/Ids"
import { XUser } from "@envoyos/tide-domain/x/XUser"
import * as DateTime from "effect/DateTime"

/** `@someone`, with a bio, an avatar and 500 followers. */
export const fullPerson = (fields: Partial<XUser> = {}): XUser =>
  XUser.make({
    id: "7" as XUserId,
    handle: "someone",
    name: "Someone",
    bio: "Builds things",
    location: "Pune",
    website: "https://example.com",
    avatarUrl: "https://pbs.twimg.com/profile_images/1/a.jpg",
    bannerUrl: null,
    verified: false,
    verifiedType: null,
    affiliate: null,
    protected: false,
    joinedAt: DateTime.makeUnsafe(Date.UTC(2020, 0, 1)),
    followers: 500,
    following: 120,
    posts: 900,
    likes: 3000,
    pinnedPostIds: [],
    ...fields
  })
