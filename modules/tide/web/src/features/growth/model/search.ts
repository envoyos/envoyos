import * as Schema from "effect/Schema"

/** Overview's search params: the range in days, 7 unless 30 or 90. */
export const GrowthSearch = Schema.Struct({
  account: Schema.optionalKey(Schema.String),
  days: Schema.optionalKey(Schema.Literals([7, 30, 90]))
})

export type GrowthSearch = typeof GrowthSearch.Type

/**
 * Posts, What works and Audience: which of the accounts in scope they show, left out for the first. Any text: an id
 * that isn't one of the accounts in scope (stale, or mistyped) shows the first, never an error.
 */
export const PostsSearch = Schema.Struct({
  account: Schema.optionalKey(Schema.String)
})

export type PostsSearch = typeof PostsSearch.Type

/** What works' search params: the account (as `PostsSearch`), and 90 for about three months instead of four weeks. */
export const WhatWorksSearch = Schema.Struct({
  account: Schema.optionalKey(Schema.String),
  days: Schema.optionalKey(Schema.Literal(90))
})

export type WhatWorksSearch = typeof WhatWorksSearch.Type

/**
 * Niche's search params: the account (as `PostsSearch`) and over how many days its mix is read (left out for 7). Any
 * number: one the toggle doesn't offer reads as the default week.
 */
export const NicheSearch = Schema.Struct({
  account: Schema.optionalKey(Schema.String),
  days: Schema.optionalKey(Schema.Finite)
})

export type NicheSearch = typeof NicheSearch.Type
