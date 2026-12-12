import * as Schema from "effect/Schema"
import { HomeOrder, HomeTab } from "./home.ts"

/** `show` as older links wrote it: articles and media became Long form, as did the long form that opened Threads. */
const OldTab = Schema.Union([
  Schema.Literal("articles").transform("long"),
  Schema.Literal("media").transform("long"),
  Schema.Literal("long-form").transform("long")
])

/** Home's search params: which tab (All without one), and the order (priority without one). */
export const HomeSearch = Schema.Struct({
  show: Schema.optionalKey(Schema.Union([HomeTab, OldTab])),
  order: Schema.optionalKey(HomeOrder)
})

export type HomeSearch = typeof HomeSearch.Type
