/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { Conflict, Forbidden, Unavailable } from "../Errors.ts"

/**
 * A one-time link that opens tide's bot in Telegram and links that chat: valid for 15 minutes, used once.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class TelegramLinkCode
  extends Schema.Class<TelegramLinkCode>("@envoyos/tide-domain/api/TelegramApi/TelegramLinkCode")({
    url: Schema.String,
    expiresAt: Schema.DateTimeUtc
  })
{}

/**
 * The chat the user's messages go to, when one is linked.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class TelegramLink extends Schema.Class<TelegramLink>("@envoyos/tide-domain/api/TelegramApi/TelegramLink")({
  name: Schema.NullOr(Schema.String),
  linkedAt: Schema.DateTimeUtc
}) {}

/**
 * Linking a Telegram chat, for the web app's settings page (a browser session only), and sending it a test message
 * (past quiet hours, pauses and caps; `Conflict`, `telegramNotLinked` with no chat linked). `Unavailable` when the
 * server has no bot or Telegram is down.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class TelegramApi extends HttpApiGroup.make("telegram").add(
  HttpApiEndpoint.post("linkCode", "/telegram/link", { success: TelegramLinkCode, error: [Forbidden, Unavailable] }),
  HttpApiEndpoint.get("link", "/telegram/link", { success: Schema.NullOr(TelegramLink), error: Forbidden }),
  HttpApiEndpoint.delete("unlink", "/telegram/link", { success: HttpApiSchema.NoContent, error: Forbidden }),
  HttpApiEndpoint.post("test", "/telegram/test", {
    success: HttpApiSchema.NoContent,
    error: [Forbidden, Conflict, Unavailable]
  })
).middleware(Authentication) {}
