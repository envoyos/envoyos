/** Example accounts for the product pages: invented handles, each with its colour. */
import * as DateTime from "effect/DateTime"
import { Account, AccountOverview } from "../../examples/domain/accounts/Account.ts"
import { AccountId, UserId, XUserId } from "../../examples/domain/Ids.ts"
import type { AccountRef } from "../../examples/tide/account-avatar.tsx"

import { ago, hours, minutes } from "./x.ts"

const USER = UserId.make("user_01jf8zq3m27ab8c4d5e6f7g8h9")

const account = (id: string, handle: string, colour: string, verified: boolean) =>
  new Account({
    id: AccountId.make(`account_01jf8zq3m27ab8c4d5e6f7g8h${id}`),
    userId: USER,
    xUserId: XUserId.make(`98${id}`),
    handle,
    colour,
    role: "main",
    verifiedAt: verified ? DateTime.makeUnsafe("2026-11-02T10:00:00Z") : null,
    createdAt: DateTime.makeUnsafe("2026-11-01T10:00:00Z"),
    archivedAt: null
  })

const PERSONAL = account("1", "envoy_builds", "#2f6fed", true)
const PRODUCT = account("2", "namera_app", "#7c3aed", true)
const COMMUNITY = account("3", "bluechip_club", "#0b7a52", false)

export const AVATARS: Readonly<Record<string, string | null>> = {
  [PERSONAL.id]: "https://picsum.photos/id/1005/200/200",
  [PRODUCT.id]: "https://picsum.photos/id/1062/200/200",
  [COMMUNITY.id]: null
}

const NAMES: Readonly<Record<string, string>> = {
  [PERSONAL.id]: "Envoy",
  [PRODUCT.id]: "Namera"
}

const ref = (value: Account): AccountRef => ({
  id: value.id,
  handle: value.handle,
  colour: value.colour,
  avatarUrl: AVATARS[value.id] ?? null,
  name: NAMES[value.id] ?? null,
  verified: value.id === PERSONAL.id
})

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const ACCOUNTS = [PERSONAL, PRODUCT, COMMUNITY] as const

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const PERSONAL_REF = ref(PERSONAL)

/** @stability unstable */
export const PRODUCT_REF = ref(PRODUCT)

/** @stability unstable */
export const COMMUNITY_REF = ref(COMMUNITY)

/** @stability unstable */
export const REFS = [PERSONAL_REF, PRODUCT_REF, COMMUNITY_REF]

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const OVERVIEWS = [
  new AccountOverview({
    account: PERSONAL,
    followers: 4_812,
    followersWeekAgo: 4_749,
    lastCaptureAt: ago(minutes(12)),
    analyticsAt: ago(hours(20))
  }),
  new AccountOverview({
    account: PRODUCT,
    followers: 1_947,
    followersWeekAgo: 1_829,
    lastCaptureAt: ago(minutes(95)),
    analyticsAt: ago(hours(30))
  }),
  new AccountOverview({
    account: COMMUNITY,
    followers: 862,
    followersWeekAgo: 866,
    lastCaptureAt: ago(hours(48)),
    analyticsAt: null
  })
] as const
