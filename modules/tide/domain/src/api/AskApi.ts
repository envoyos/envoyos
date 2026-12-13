/**
 * @since 0.0.1
 */
import * as AgUiSchema from "effect/ai/AgUiSchema"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import * as Schema from "effect/Schema"
import { AskSurface, Conversation, ConversationThread, Subject } from "../ask/Conversation.ts"
import { Authentication } from "../Auth.ts"
import { Conflict, Forbidden, InvalidRequest, ModelsOff, NotFound, OverBudget } from "../Errors.ts"
import { AccountId, ConversationId, MediaId, XPostId } from "../Ids.ts"
import { Page, PageQuery } from "../Page.ts"
import { Draft } from "../suggestions/Draft.ts"
import { Suggestion } from "../suggestions/Suggestion.ts"
import { MediaUpload } from "./SuggestionsApi.ts"

/**
 * One note "Check with tide" gives on a draft: the issue, the line it is on, and what to do instead.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DraftNote = Schema.Struct({
  issue: Schema.String,
  line: Schema.NullOr(Schema.String),
  suggestion: Schema.String
}).annotate({ identifier: "@envoyos/tide-domain/api/AskApi/DraftNote" })

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type DraftNote = typeof DraftNote.Type

/**
 * What keeping an angle made: the kept suggestion, and with `open`, the X link that opens the composer with its text.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class KeptAngle extends Schema.Class<KeptAngle>("@envoyos/tide-domain/api/AskApi/KeptAngle")({
  suggestion: Suggestion,
  intentUrl: Schema.NullOr(Schema.String)
}) {}

const conversation = { id: ConversationId }

/**
 * Ask tide: conversations (listed newest first, started about a post, a link, a screenshot or text, read and
 * deleted), a turn run over AG-UI (`threadId` is the conversation; a spent budget or no key answers in words), the
 * angles it showed kept as suggestions (`open` adds X's intent link), screenshots uploaded for a subject, and
 * "Check with tide" on a draft. Reads need `read`; turns, keeps, screenshots and checks need `ask` (a session, or the
 * paired extension).
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class AskApi extends HttpApiGroup.make("ask").add(
  HttpApiEndpoint.get("conversations", "/ask/conversations", {
    query: {
      ...PageQuery,
      source: Schema.optionalKey(Schema.Literals(["outsideX", "extension"])),
      account: Schema.optionalKey(AccountId),
      post: Schema.optionalKey(XPostId)
    },
    success: Page(Conversation),
    error: [Forbidden, InvalidRequest]
  }),
  HttpApiEndpoint.post("start", "/ask/conversations", {
    payload: Schema.Struct({
      surface: AskSurface,
      account: Schema.optionalKey(AccountId),
      subject: Schema.optionalKey(Subject),
      intent: Schema.optionalKey(Schema.Literal("repurpose"))
    }),
    success: Conversation,
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.get("thread", "/ask/conversations/:id", {
    params: conversation,
    success: ConversationThread,
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.delete("delete", "/ask/conversations/:id", {
    params: conversation,
    success: HttpApiSchema.NoContent,
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.post("run", "/ask/run", {
    payload: AgUiSchema.RunAgentInput,
    success: HttpApiSchema.WithHeaders(
      HttpApiSchema.StreamSse({ data: AgUiSchema.Event, keepAlive: "15 seconds" }),
      { "cache-control": Schema.Literals(["no-cache", "no-store"]) }
    ),
    error: [HttpApiError.BadRequest, Forbidden, NotFound]
  }),
  HttpApiEndpoint.post("cancel", "/ask/runs/:id/cancel", {
    params: { id: Schema.String },
    success: HttpApiSchema.NoContent,
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.post("keepAngle", "/ask/conversations/:id/angles/:angleId/keep", {
    params: { ...conversation, angleId: Schema.String },
    payload: Schema.Struct({
      open: Schema.Boolean,
      edited: Schema.optionalKey(Draft),
      account: Schema.optionalKey(AccountId)
    }),
    success: KeptAngle,
    error: [Forbidden, NotFound, Conflict, InvalidRequest]
  }),
  HttpApiEndpoint.post("uploadScreenshot", "/ask/screenshots", {
    payload: Schema.Struct({
      contentType: Schema.Literals(["image/png", "image/jpeg", "image/webp"]),
      bytes: Schema.Int
    }),
    success: MediaUpload,
    error: [Forbidden, Conflict, InvalidRequest]
  }),
  HttpApiEndpoint.post("confirmScreenshot", "/ask/screenshots/:mediaId/confirm", {
    params: { mediaId: MediaId },
    success: HttpApiSchema.NoContent,
    error: [Forbidden, NotFound, InvalidRequest]
  }),
  HttpApiEndpoint.post("check", "/ask/check", {
    payload: Schema.Struct({ account: AccountId, draft: Draft }),
    success: Schema.Array(DraftNote),
    error: [Forbidden, NotFound, OverBudget, ModelsOff]
  })
).middleware(Authentication) {}
