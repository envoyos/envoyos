/**
 * Gmail access is always relative to the connected mailbox.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { empty, identifier, limit, title } from "../Contract.ts"
import { google } from "./Adapter.ts"

const mailbox = "/gmail/v1/users/me"

const modify = ["gmail.modify"]

const read = ["gmail.readonly", ...modify]

const compose = ["gmail.compose", ...modify]

const labels = ["gmail.labels", ...modify]

const message = Schema.Struct({ id: identifier })

const listing = Schema.Struct({ search: Schema.optionalKey(title), label: Schema.optionalKey(identifier), limit })

const readMessage = Schema.Struct({
  id: identifier,
  format: Schema.optionalKey(Schema.Literals(["metadata", "full", "minimal", "raw"]))
})

const content = Schema.Struct({
  to: Schema.NonEmptyString.check(Schema.isMaxLength(254), Schema.isPattern(/^[\w.+%-]+@[a-zA-Z0-9.-]+$/)),
  subject: title,
  text: Schema.NonEmptyString.check(Schema.isMaxLength(65536))
})

function encode(input: typeof content.Type) {
  const mime = [
    "To: " + input.to,
    "Subject: =?UTF-8?B?" + Buffer.from(input.subject).toString("base64") + "?=",
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(input.text).toString("base64").match(/.{1,76}/g)?.join("\r\n")
  ].join("\r\n")

  return { raw: Buffer.from(mime).toString("base64url") }
}

const collections = ["messages", "threads"] as const

/**
 * Drafts and sends use distinct permissions. Message removal moves mail to trash.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const mail = [
  google(
    "gmail",
    "gmail.profile",
    "Read mailbox address, size and current history marker.",
    "account",
    read,
    "read",
    empty,
    () => ({ path: mailbox + "/profile" })
  ),

  ...collections.flatMap((collection) => {
    const prefix = "gmail." + collection + "."
    const path = mailbox + "/" + collection

    return [
      google(
        "gmail",
        prefix + "list",
        "Search Gmail " + collection + " by query and label.",
        "account",
        read,
        "read",
        listing,
        (_, input) => ({ path, query: { q: input.search, labelIds: input.label, maxResults: input.limit } }),
        collection === "messages"
          ? Schema.Struct({ messages: Schema.optionalKey(Schema.Array(Schema.JsonObject)) })
          : Schema.Struct({ threads: Schema.optionalKey(Schema.Array(Schema.JsonObject)) }),
        true
      ),

      google(
        "gmail",
        prefix + "get",
        "Read one of the mailbox's " + collection + ".",
        "account",
        read,
        "read",
        readMessage,
        (_, input) => ({ path: path + "/" + input.id, query: { format: input.format } })
      ),

      google(
        "gmail",
        prefix + "modify",
        "Add or remove labels on " + collection + ".",
        "account",
        modify,
        "write",
        Schema.Struct({
          id: identifier,
          addLabelIds: Schema.Array(identifier),
          removeLabelIds: Schema.Array(identifier)
        }),
        (_, { id, ...body }) => ({ method: "POST", path: path + "/" + id + "/modify", body })
      ),

      google(
        "gmail",
        prefix + "trash",
        "Move one of the mailbox's " + collection + " to trash.",
        "account",
        modify,
        "delete",
        message,
        (_, input) => ({ method: "POST", path: path + "/" + input.id + "/trash" })
      ),

      google(
        "gmail",
        prefix + "restore",
        "Restore mail from trash.",
        "account",
        modify,
        "write",
        message,
        (_, input) => ({ method: "POST", path: path + "/" + input.id + "/untrash" })
      )
    ]
  }),

  google(
    "gmail",
    "gmail.labels.list",
    "List system and custom labels.",
    "account",
    ["gmail.labels", ...read],
    "read",
    empty,
    () => ({ path: mailbox + "/labels" })
  ),

  google(
    "gmail",
    "gmail.labels.get",
    "Read one label and its message counts.",
    "account",
    ["gmail.labels", ...read],
    "read",
    message,
    (_, input) => ({ path: mailbox + "/labels/" + input.id })
  ),

  google(
    "gmail",
    "gmail.labels.create",
    "Create a mailbox label.",
    "account",
    labels,
    "write",
    Schema.Struct({ name: title }),
    (_, body) => ({ method: "POST", path: mailbox + "/labels", body })
  ),

  google(
    "gmail",
    "gmail.labels.rename",
    "Rename a mailbox label.",
    "account",
    labels,
    "write",
    Schema.Struct({ id: identifier, name: title }),
    (_, { id, ...body }) => ({ method: "PATCH", path: mailbox + "/labels/" + id, body })
  ),

  google(
    "gmail",
    "gmail.labels.delete",
    "Delete a mailbox label.",
    "account",
    labels,
    "delete",
    message,
    (_, input) => ({ method: "DELETE", path: mailbox + "/labels/" + input.id })
  ),

  google(
    "gmail",
    "gmail.drafts.list",
    "List Gmail drafts.",
    "account",
    ["gmail.compose", ...read],
    "read",
    Schema.Struct({ limit }),
    (_, input) => ({ path: mailbox + "/drafts", query: { maxResults: input.limit } }),
    Schema.Struct({ drafts: Schema.optionalKey(Schema.Array(Schema.JsonObject)) }),
    true
  ),

  google(
    "gmail",
    "gmail.drafts.get",
    "Read one Gmail draft.",
    "account",
    ["gmail.compose", ...read],
    "read",
    readMessage,
    (_, input) => ({ path: mailbox + "/drafts/" + input.id, query: { format: input.format } })
  ),

  google(
    "gmail",
    "gmail.drafts.create",
    "Save a plain-text draft for review.",
    "account",
    compose,
    "write",
    content,
    (_, input) => ({ method: "POST", path: mailbox + "/drafts", body: { message: encode(input) } })
  ),

  google(
    "gmail",
    "gmail.drafts.delete",
    "Delete a saved draft.",
    "account",
    compose,
    "delete",
    message,
    (_, input) => ({ method: "DELETE", path: mailbox + "/drafts/" + input.id })
  ),

  google(
    "gmail",
    "gmail.messages.send",
    "Send an approved plain-text message to one recipient.",
    "account",
    ["gmail.send", ...compose],
    "publish",
    content,
    (_, input) => ({ method: "POST", path: mailbox + "/messages/send", body: encode(input) })
  ),

  google(
    "gmail",
    "gmail.history.list",
    "List changes after a mailbox history ID.",
    "account",
    read,
    "read",
    Schema.Struct({ startHistoryId: identifier, limit }),
    (_, input) => ({
      path: mailbox + "/history",
      query: { startHistoryId: input.startHistoryId, maxResults: input.limit }
    }),
    Schema.Struct({ history: Schema.optionalKey(Schema.Array(Schema.JsonObject)) }),
    true
  )
]
