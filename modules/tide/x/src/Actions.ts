/**
 * The user's own actions on X, read from the requests X's web app made for them: what each was about is in the
 * request's variables or form body (a like's response says only "Done"), and a new post or a followed person is in
 * the response.
 *
 * @since 0.0.1
 */
import type { XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import type { ActionKind } from "@envoyos/tide-domain/x/XAction"
import * as Predicate from "effect/Predicate"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import { type ParsedPost, parsePost } from "./Posts.ts"
import { RawTweet, RawUser } from "./Raw.ts"
import type { ParseFailure } from "./Responses.ts"
import { type ParsedUser, parseUser } from "./Users.ts"

/**
 * An action, with the post and person it was about, the text written (a post, a reply or a quote), the post it made,
 * and the person followed or unfollowed as X answered with them.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface XAction {
  readonly kind: ActionKind
  readonly postId: XPostId | null
  readonly personId: XUserId | null
  readonly text: string | null
  readonly created: ParsedPost | null
  readonly person: ParsedUser | null
}

/** What a request asked and X answered. */
export interface ActionResponse {
  readonly operation: string
  readonly variables?: Readonly<Record<string, unknown>> | undefined
  readonly requestBody?: unknown
  readonly body: unknown
}

const POST_ID = /^[0-9]{1,20}$/

const stringAt = (value: unknown, ...path: ReadonlyArray<string>): string | undefined => {
  let current = value
  for (const key of path) current = Predicate.hasProperty(current, key) ? current[key] : undefined
  return Predicate.isString(current) ? current : undefined
}

const postIdOf = (value: string | undefined) => value !== undefined && POST_ID.test(value) ? value as XPostId : null

// A post's id from its link: `https://x.com/<handle>/status/<id>`.
const postIdInUrl = (url: string | undefined) => postIdOf(url?.match(/\/status\/(\d+)/)?.[1])

const decodeTweet = Schema.decodeUnknownResult(RawTweet)
const decodeUser = Schema.decodeUnknownResult(RawUser)

// The post a `CreateTweet` answered with: `data.create_tweet.tweet_results.result` in X's older answers, camel-cased in
// case its newer ones follow its newer request names.
const createdResult = (body: unknown): unknown => {
  const data = Predicate.hasProperty(body, "data") ? body.data : undefined
  const created = Predicate.hasProperty(data, "create_tweet")
    ? data.create_tweet
    : Predicate.hasProperty(data, "createTweet")
    ? data.createTweet
    : undefined
  const results = Predicate.hasProperty(created, "tweet_results")
    ? created.tweet_results
    : Predicate.hasProperty(created, "tweetResults")
    ? created.tweetResults
    : undefined
  return Predicate.hasProperty(results, "result") ? results.result : undefined
}

const readCreated = (body: unknown): Result.Result<ParsedPost, string> | undefined => {
  const result = createdResult(body)
  if (result === undefined) return undefined
  return Result.flatMap(Result.mapError(decodeTweet(result), (issue) => issue.message), parsePost)
}

const createdPost = (body: unknown): ParsedPost | null => {
  const read = readCreated(body)
  return read === undefined ? null : Result.getOrNull(read)
}

// REST answers with a v1 user (flat, its id in `id_str`): read as X's `legacy` shape.
const restUser = (body: unknown): ParsedUser | null => {
  const id = stringAt(body, "id_str")
  if (id === undefined) return null
  const parsed = Result.flatMap(
    Result.mapError(decodeUser({ rest_id: id, legacy: body }), (issue) => issue.message),
    parseUser
  )
  return Result.getOrNull(parsed) ?? null
}

const action = (kind: ActionKind, fields: Partial<XAction> = {}): XAction => ({
  kind,
  postId: null,
  personId: null,
  text: null,
  created: null,
  person: null,
  ...fields
})

/**
 * The action a response records, if it is one. "Not interested" is read from the menu click, which names the post
 * (the feedback request carries only an opaque token).
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const actionOf = (response: ActionResponse): XAction | undefined => {
  const variables = response.variables ?? {}
  // X's current requests name the post `tweetId`; its older ones `tweet_id`.
  const tweetId = postIdOf(stringAt(variables, "tweet_id") ?? stringAt(variables, "tweetId"))
  switch (response.operation) {
    case "CreateTweet": {
      const created = createdPost(response.body)
      const replyTo = postIdOf(
        stringAt(variables, "reply", "in_reply_to_tweet_id") ?? stringAt(variables, "reply", "inReplyToTweetId")
      )
      const quoteOf = postIdInUrl(stringAt(variables, "attachment_url") ?? stringAt(variables, "attachmentUrl"))
      return action(replyTo !== null ? "reply" : quoteOf !== null ? "quote" : "post", {
        postId: replyTo ?? quoteOf,
        text: stringAt(variables, "tweet_text") ?? stringAt(variables, "tweetText") ?? null,
        created
      })
    }
    case "FavoriteTweet":
      return action("like", { postId: tweetId })
    case "UnfavoriteTweet":
      return action("unlike", { postId: tweetId })
    case "CreateRetweet":
      return action("repost", { postId: tweetId })
    case "DeleteRetweet":
      return action("unrepost", {
        postId: postIdOf(stringAt(variables, "source_tweet_id") ?? stringAt(variables, "sourceTweetId")) ?? tweetId
      })
    case "CreateBookmark":
      return action("bookmark", { postId: tweetId })
    case "DeleteBookmark":
      return action("unbookmark", { postId: tweetId })
    case "DeleteTweet":
      return action("deletePost", { postId: tweetId })
    case "CreateShareLink":
      return action("share", { postId: postIdInUrl(stringAt(variables, "url")) })
    case "/1.1/friendships/create.json":
    case "/1.1/friendships/destroy.json": {
      const person = restUser(response.body)
      if (person === null) return undefined
      // X answers with the person as they were before the request: whether the viewer follows them now is the action.
      const following = response.operation.includes("create")
      const relationship = { following, followedBy: person.relationship?.followedBy ?? false }
      return action(following ? "follow" : "unfollow", {
        personId: person.user.id,
        person: { ...person, relationship }
      })
    }
    default:
      return undefined
  }
}

// The actions about a post: each names it in its request.
const ABOUT_A_POST = new Set([
  "FavoriteTweet",
  "UnfavoriteTweet",
  "CreateRetweet",
  "DeleteRetweet",
  "CreateBookmark",
  "DeleteBookmark",
  "DeleteTweet",
  "CreateShareLink"
])

/**
 * What in an action's request or response tide couldn't read, so a renamed variable or a new answer shape is recorded
 * as a failure rather than dropped: a post action whose request names no post, a `CreateTweet` without its text, or a
 * post it made that no longer fits. `undefined` when the action reads, or `response` isn't an action.
 *
 * **Example** (A like whose request names the post in a way tide doesn't know)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { actionFailureOf } from "@envoyos/tide-x/Actions"
 *
 * const failure = actionFailureOf({ operation: "FavoriteTweet", variables: { postRestId: "1" }, body: {} })
 * assert.strictEqual(failure?.path, "variables")
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const actionFailureOf = (response: ActionResponse): ParseFailure | undefined => {
  const read = actionOf(response)
  if (read === undefined) return undefined
  const keys = Object.keys(response.variables ?? {}).sort().join(", ")
  if (ABOUT_A_POST.has(response.operation) && read.postId === null) {
    return { path: "variables", message: `no post id in the request (its variables: ${keys || "none"})` }
  }
  if (response.operation !== "CreateTweet") return undefined
  if (read.text === null) {
    return { path: "variables", message: `no text in the request (its variables: ${keys || "none"})` }
  }
  const created = readCreated(response.body)
  if (created === undefined || Result.isSuccess(created)) return undefined
  return { path: "data.create_tweet.tweet_results.result", message: created.failure }
}
