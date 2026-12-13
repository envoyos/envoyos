import {
  type AskSurface,
  Conversation,
  ConversationThread,
  Message,
  type MessagePart,
  type Subject
} from "@envoyos/tide-domain/ask/Conversation"
import { type InvalidRequest, NotFound } from "@envoyos/tide-domain/Errors"
import type { AccountId, ConversationId, MessageId, UserId, XPostId } from "@envoyos/tide-domain/Ids"
import type { TokenUsage } from "@envoyos/tide-domain/models/Prices"
import { and, asc, desc, eq, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { fromString, toUUID, typeid } from "typeid-js"
import { Database } from "../../platform/db/Database.ts"
import { before, cursorOf, DEFAULT_PAGE_SIZE, type Page, pageOf } from "../../platform/db/Keyset.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { suggestions } from "../suggestions/tables.ts"
import { telegramThreads } from "../telegram/tables.ts"
import { conversationMessages, conversations } from "./tables.ts"

interface ConversationQuery {
  readonly pageSize?: number | undefined
  readonly pageToken?: string | undefined
  readonly source?: "outsideX" | "extension"
  readonly account?: AccountId
  readonly post?: XPostId
}

type Row = typeof conversations.$inferSelect
type MessageRow = typeof conversationMessages.$inferSelect

const toConversation = (row: Row) =>
  new Conversation({
    id: row.id as ConversationId,
    surface: row.surface,
    accountId: row.accountId as AccountId | null,
    subject: row.subject,
    intent: row.intent,
    title: row.title,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt
  })

const toMessage = (row: MessageRow) =>
  new Message({
    id: row.id as MessageId,
    role: row.role,
    parts: row.parts,
    model: row.model,
    untrusted: row.untrusted,
    interrupted: row.interrupted,
    createdAt: row.createdAt
  })

/**
 * A message to add: its parts, and for a model round its model, usage and how it ended.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface NewMessage {
  readonly id?: MessageId | undefined
  readonly role: "user" | "assistant"
  readonly parts: ReadonlyArray<MessagePart>
  readonly model?: string | undefined
  readonly usage?: TokenUsage | undefined
  readonly untrusted?: boolean | undefined
  readonly interrupted?: boolean | undefined
}

/**
 * The user's conversations with Ask tide and their messages, as tide stored them (never as a client sends them):
 * started about an account and a subject, listed newest first, read whole, added to, named and deleted.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Conversations extends Context.Service<Conversations, {
  readonly start: (userId: UserId, input: {
    readonly surface: AskSurface
    readonly account?: AccountId | undefined
    readonly subject?: Subject | undefined
    readonly intent?: "repurpose" | undefined
  }) => Effect.Effect<Conversation, NotFound>
  readonly list: (
    userId: UserId,
    query: ConversationQuery
  ) => Effect.Effect<Page<Conversation>, InvalidRequest>
  /** One of the user's conversations; another user's is `NotFound`. */
  readonly get: (userId: UserId, id: ConversationId) => Effect.Effect<Conversation, NotFound>
  readonly thread: (userId: UserId, id: ConversationId) => Effect.Effect<ConversationThread, NotFound>
  readonly append: (userId: UserId, id: ConversationId, message: NewMessage) => Effect.Effect<Message>
  readonly setTitle: (userId: UserId, id: ConversationId, title: string) => Effect.Effect<void>
  readonly setAccount: (userId: UserId, id: ConversationId, account: AccountId) => Effect.Effect<void>
  /** Deletes a conversation and its messages; suggestions kept from it stay, no longer pointing at it. */
  readonly delete: (userId: UserId, id: ConversationId) => Effect.Effect<void, NotFound>
}>()("@envoyos/tide-server/Conversations") {
  static readonly layer = Layer.effect(
    Conversations,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts
      const owner = (userId: UserId) => userId as `user_${string}`
      const ownedBy = (userId: UserId, id: ConversationId) =>
        and(eq(conversations.userId, owner(userId)), eq(conversations.id, id as `conversation_${string}`))

      const start = Effect.fn("Conversations.start")(function*(userId: UserId, input: {
        readonly surface: AskSurface
        readonly account?: AccountId | undefined
        readonly subject?: Subject | undefined
        readonly intent?: "repurpose" | undefined
      }) {
        if (input.account !== undefined) yield* accounts.get(userId, input.account)
        const now = yield* DateTime.now
        const [row] = yield* db.insert(conversations).values({
          userId: owner(userId),
          id: typeid("conversation").toString() as `conversation_${string}`,
          surface: input.surface,
          accountId: (input.account ?? null) as `account_${string}` | null,
          subject: input.subject ?? null,
          intent: input.intent ?? null,
          title: null,
          createdAt: now,
          updatedAt: now
        }).returning().pipe(Effect.orDie)
        return toConversation(row!)
      })

      const list = Effect.fn("Conversations.list")(function*(
        userId: UserId,
        query: ConversationQuery
      ) {
        const cursor = yield* cursorOf(query.pageToken)
        const size = query.pageSize ?? DEFAULT_PAGE_SIZE
        const key = sql<string>`${conversations.id}::text`
        const rows = yield* db.select().from(conversations).where(and(
          eq(conversations.userId, owner(userId)),
          query.source === "outsideX" ?
            sql`${conversations.surface} <> 'extension'` :
            query.source === "extension"
            ? eq(conversations.surface, "extension")
            : undefined,
          query.account ? eq(conversations.accountId, query.account as `account_${string}`) : undefined,
          query.post
            ? sql`${conversations.subject}->>'_tag' = 'Post' and ${conversations.subject}->>'postId' = ${query.post}`
            : undefined,
          before(conversations.updatedAt, key, cursor)
        )).orderBy(desc(conversations.updatedAt), desc(key)).limit(size + 1).pipe(Effect.orDie)
        return pageOf(
          rows,
          size,
          (row) => ({ at: row.updatedAt.epochMilliseconds, key: toUUID(fromString(row.id, "conversation")) }),
          (page) => page.map(toConversation)
        )
      })

      const get = Effect.fn("Conversations.get")(function*(userId: UserId, id: ConversationId) {
        const [row] = yield* db.select().from(conversations).where(ownedBy(userId, id)).pipe(Effect.orDie)
        if (row === undefined) return yield* new NotFound({ resource: "conversation", id })
        return toConversation(row)
      })

      const thread = Effect.fn("Conversations.thread")(function*(userId: UserId, id: ConversationId) {
        const conversation = yield* get(userId, id)
        const rows = yield* db.select().from(conversationMessages).where(and(
          eq(conversationMessages.userId, owner(userId)),
          eq(conversationMessages.conversationId, id as `conversation_${string}`)
        )).orderBy(asc(conversationMessages.createdAt), asc(conversationMessages.id)).pipe(Effect.orDie)
        return new ConversationThread({ conversation, messages: rows.map(toMessage) })
      })

      const append = Effect.fn("Conversations.append")(
        function*(userId: UserId, id: ConversationId, message: NewMessage) {
          const now = yield* DateTime.now
          const [row] = yield* db.transaction(Effect.fnUntraced(function*(tx) {
            yield* tx.update(conversations).set({ updatedAt: now }).where(ownedBy(userId, id))
            return yield* tx.insert(conversationMessages).values({
              userId: owner(userId),
              conversationId: id as `conversation_${string}`,
              id: (message.id ?? typeid("message").toString()) as `message_${string}`,
              role: message.role,
              parts: message.parts,
              model: message.model ?? null,
              usage: message.usage ?? null,
              untrusted: message.untrusted ?? false,
              interrupted: message.interrupted ?? false,
              createdAt: now
            }).returning()
          })).pipe(Effect.orDie)
          return toMessage(row!)
        }
      )

      const setTitle = Effect.fn("Conversations.setTitle")(
        function*(userId: UserId, id: ConversationId, title: string) {
          yield* db.update(conversations).set({ title }).where(ownedBy(userId, id)).pipe(Effect.orDie)
        }
      )

      const setAccount = Effect.fn("Conversations.setAccount")(
        function*(userId: UserId, id: ConversationId, account: AccountId) {
          yield* db.update(conversations).set({ accountId: account as `account_${string}` }).where(ownedBy(userId, id))
            .pipe(Effect.orDie)
        }
      )

      const remove = Effect.fn("Conversations.delete")(function*(userId: UserId, id: ConversationId) {
        yield* get(userId, id)
        yield* db.transaction(Effect.fnUntraced(function*(tx) {
          yield* tx.update(suggestions).set({ conversationId: null }).where(and(
            eq(suggestions.userId, owner(userId)),
            eq(suggestions.conversationId, id as `conversation_${string}`)
          ))
          yield* tx.update(telegramThreads).set({ conversationId: null }).where(and(
            eq(telegramThreads.userId, owner(userId)),
            eq(telegramThreads.conversationId, id as `conversation_${string}`)
          ))
          yield* tx.delete(conversations).where(ownedBy(userId, id))
        })).pipe(Effect.orDie)
      })

      return Conversations.of({ start, list, get, thread, append, setTitle, setAccount, delete: remove })
    })
  )
}
