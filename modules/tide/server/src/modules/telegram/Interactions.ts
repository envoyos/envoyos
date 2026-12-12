import * as ChatInteraction from "effect/chat/ChatInteraction"
import * as Schema from "effect/Schema"

// A button whose value is the id of an action kept by `TelegramActions`; its label is given where it is sent.
const action = <const Id extends string>(id: Id) => ChatInteraction.button(id, { label: id, value: Schema.String })

/**
 * One button per kind of action, by its two-letter id (`ACTION_BUTTONS`): every press goes through the same path, the
 * action's row deciding what it does.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const ActionButtons = {
  wa: action("wa"),
  wk: action("wk"),
  ws: action("ws"),
  sb: action("sb"),
  rp: action("rp"),
  rl: action("rl"),
  rt: action("rt"),
  rs: action("rs"),
  my: action("my"),
  mn: action("mn"),
  lu: action("lu"),
  ma: action("ma"),
  mr: action("mr"),
  au: action("au"),
  ak: action("ak"),
  an: action("an"),
  ba: action("ba"),
  br: action("br")
} as const

/**
 * The bot's commands, as Telegram's menu lists them.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const Commands = [
  ChatInteraction.command("start", { description: "Link this chat with the link from tide" }),
  ChatInteraction.command("home", { description: "Today per account, with a link to Suggestions" }),
  ChatInteraction.command("ask", { description: "Start a new conversation" }),
  ChatInteraction.command("waiting", { description: "People waiting for an answer" }),
  ChatInteraction.command("memory", { description: "Memory proposals to accept or reject" }),
  ChatInteraction.command("pause", { description: "Quiet for a while: /pause 2h, /pause off" }),
  ChatInteraction.command("spend", { description: "Today's and the month's AI spend" }),
  ChatInteraction.command("help", { description: "What this bot can do" }),
  ChatInteraction.command("unlink", { description: "Stop messages to this chat" })
] as const

/**
 * Everything a chat can tap or type to the bot.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const BotInteractions = ChatInteraction.group(...Object.values(ActionButtons), ...Commands)
