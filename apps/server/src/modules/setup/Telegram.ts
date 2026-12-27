/**
 * Linking the owner's Telegram chat after the bot runs, and one test message to it.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NotificationsConfig } from "@envoyos/notifications/NotificationsConfig"
import * as Links from "@envoyos/notifications/TelegramLinks"
import { deliver } from "@envoyos/notifications/Transport"
import { Conflict, Invalid, Unavailable } from "@envoyos/sdk/Errors"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { absurd, Effect } from "effect"
import { randomUUID } from "node:crypto"

const missing = new Invalid({ detail: "No Telegram bot is running yet. Save the bot token and apply it first." })

/**
 * Issues the link that connects the owner's chat when they press Start. A linked chat answers `Conflict`.
 *
 * @internal
 */
export const linkChat = Effect.fnUntraced(function*(owner: OwnerId) {
  if (yield* Links.linked(owner)) return yield* new Conflict()

  const state = yield* Links.check(undefined)

  switch (state) {
    case "unconfigured":
      return yield* missing
    case "identity":
      return yield* new Invalid({ detail: "Telegram names another bot for this token. Enter the token again." })
    case "callback":
      // The server registers its webhook right after the restart.
      return yield* new Unavailable({
        detail: "Telegram has not confirmed the bot's address yet. Try again in a few seconds."
      })
    case "unavailable":
      return yield* new Unavailable({ detail: "Telegram did not answer. Try again in a moment." })
    case "chat":
    case "ready":
      return yield* new Conflict()
    case "unlinked":
      break
    default:
      return absurd<never>(state)
  }

  return (yield* Links.invite(owner)) ?? (yield* missing)
})

/**
 * Sends one message to the linked chat, outside the notification rules, so quiet hours or a muted category cannot hide
 * the result.
 *
 * @internal
 */
export const sendTest = Effect.fnUntraced(function*(owner: OwnerId) {
  const link = yield* Links.linked(owner)
  if (!link) {
    return yield* new Invalid({ detail: "No Telegram chat is linked yet. Open the link and press Start." })
  }

  const { name } = yield* NotificationsConfig
  const chat = link.chatId.split("/")[0]
  const { outcome } = yield* deliver(
    { kind: "telegram", chat },
    { text: name + " is connected. Notifications arrive in this chat." },
    randomUUID()
  )

  if (outcome === "accepted") return { sent: true as const }
  if (outcome === "rejected") {
    return yield* new Invalid({
      detail: "Telegram refused the message. Unblock the bot in Telegram, press Start and try again."
    })
  }

  return yield* new Unavailable({ detail: "Telegram did not confirm the message. Try again in a moment." })
})
