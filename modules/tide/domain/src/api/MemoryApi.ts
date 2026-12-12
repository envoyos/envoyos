/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { Conflict, Forbidden, InvalidRequest, NotFound } from "../Errors.ts"
import { AccountId, MemoryId, XPostId, XUserId } from "../Ids.ts"
import { MemoryEvent } from "../memory/Events.ts"
import { MemoryChanges, MemoryEntry, MemoryField, MemoryInput, MemoryKind, MemoryScope } from "../memory/Memory.ts"
import { Page, PageQuery } from "../Page.ts"

/**
 * A memory entry with its history, oldest change first.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class MemoryDetail extends Schema.Class<MemoryDetail>("@envoyos/tide-domain/api/MemoryApi/MemoryDetail")({
  entry: MemoryEntry,
  events: Schema.Array(MemoryEvent)
}) {}

/**
 * The context agents read, as markdown, with its estimated tokens and each section's tokens and lines cut.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class ContextAnswer extends Schema.Class<ContextAnswer>("@envoyos/tide-domain/api/MemoryApi/ContextAnswer")({
  text: Schema.String,
  tokens: Schema.Int,
  sections: Schema.Array(Schema.Struct({ name: Schema.String, tokens: Schema.Int, cut: Schema.Int }))
}) {}

/**
 * One change in memory's history, with the entry it changed as it reads now.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class MemoryChange extends Schema.Class<MemoryChange>("@envoyos/tide-domain/api/MemoryApi/MemoryChange")({
  event: MemoryEvent,
  text: Schema.String,
  scope: MemoryScope,
  kind: MemoryKind,
  accountId: Schema.NullOr(AccountId)
}) {}

const id = { id: MemoryId }
const Why = Schema.Struct({
  why: Schema.optionalKey(Schema.String.check(Schema.isTrimmed(), Schema.isMinLength(1), Schema.isMaxLength(500)))
})

/**
 * Memory: what tide knows about the user, their accounts, people and posts. Listed (newest change first, active and
 * proposed unless `status` names others, as a comma list), read with its history, written by the owner (active),
 * edited, accepted (a proposal made active, or a proposal to retire carried out), rejected, retired and restored.
 * `history` lists every change, newest first, for one account's entries when `account` names it.
 * `context` is the document agents read, for an account and the people (`people`) and posts (`posts`) asked about,
 * each a comma list of at most 20 X ids. Reads take `read`, changes `write`. Another user's entry is `NotFound`; a
 * change its status doesn't allow is `Conflict { statusNotAllowed }`.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class MemoryApi extends HttpApiGroup.make("memory").add(
  HttpApiEndpoint.get("list", "/memory", {
    query: {
      scope: Schema.optionalKey(MemoryScope),
      account: Schema.optionalKey(AccountId),
      person: Schema.optionalKey(XUserId),
      post: Schema.optionalKey(XPostId),
      kind: Schema.optionalKey(MemoryKind),
      status: Schema.optionalKey(Schema.String),
      field: Schema.optionalKey(MemoryField),
      ...PageQuery
    },
    success: Page(MemoryEntry),
    error: [Forbidden, NotFound, InvalidRequest]
  }),
  HttpApiEndpoint.get("history", "/memory/history", {
    query: { account: Schema.optionalKey(AccountId), ...PageQuery },
    success: Page(MemoryChange),
    error: [Forbidden, NotFound, InvalidRequest]
  }),
  HttpApiEndpoint.get("context", "/memory/context", {
    query: {
      account: Schema.optionalKey(AccountId),
      people: Schema.optionalKey(Schema.String),
      posts: Schema.optionalKey(Schema.String)
    },
    success: ContextAnswer,
    error: [Forbidden, NotFound, InvalidRequest]
  }),
  HttpApiEndpoint.get("get", "/memory/:id", { params: id, success: MemoryDetail, error: [Forbidden, NotFound] }),
  HttpApiEndpoint.post("create", "/memory", {
    payload: MemoryInput,
    success: MemoryEntry,
    error: [Forbidden, NotFound, Conflict]
  }),
  HttpApiEndpoint.patch("update", "/memory/:id", {
    params: id,
    payload: MemoryChanges,
    success: MemoryEntry,
    error: [Forbidden, NotFound, Conflict, InvalidRequest]
  }),
  HttpApiEndpoint.post("accept", "/memory/:id/accept", {
    params: id,
    success: MemoryEntry,
    error: [Forbidden, NotFound, Conflict]
  }),
  HttpApiEndpoint.post("reject", "/memory/:id/reject", {
    params: id,
    payload: Why,
    success: MemoryEntry,
    error: [Forbidden, NotFound, Conflict]
  }),
  HttpApiEndpoint.post("retire", "/memory/:id/retire", {
    params: id,
    payload: Why,
    success: MemoryEntry,
    error: [Forbidden, NotFound, Conflict]
  }),
  HttpApiEndpoint.post("restore", "/memory/:id/restore", {
    params: id,
    success: MemoryEntry,
    error: [Forbidden, NotFound, Conflict]
  })
).middleware(Authentication) {}
