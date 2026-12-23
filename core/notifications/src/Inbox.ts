/**
 * Persist grouped owner alerts and their channel work in the source transaction.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database, type Transaction } from "@envoyos/database/Database"
import type { Envelope } from "@envoyos/events/Events"
import { publish } from "@envoyos/events/Outbox"
import { owner as account } from "@envoyos/identity/passkeys/Schema"
import { executions } from "@envoyos/integrations/Schema"
import { Notification } from "@envoyos/protocol/Notifications"
import { Invalid, Missing } from "@envoyos/sdk/Errors"
import { type OwnerId, ReceiptId } from "@envoyos/sdk/Identifiers"
import { and, count, desc, eq, isNotNull, isNull, lt, ne, or, sql } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { choose, due, rulesFor } from "./Preferences.ts"
import { channels, deliveries, inbox, occurrences, receipts } from "./Schema.ts"
import { currentBot } from "./TelegramLinks.ts"

/**
 * An identical deduplication key returns the original item. Grouped occurrences reopen a read item. A grouped
 * platform alert that is still unread records the occurrence and mutes its channel deliveries.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const send = Effect.fn("Notifications.send")(
  function*(tx: Transaction, owner: OwnerId, input: Notification, parent?: Envelope) {
    const content = yield* Schema.decodeUnknownEffect(Notification, { onExcessProperty: "error" })(input)
    const { app, category, dedupe } = content
    const at = yield* Clock.currentTimeMillis
    const groupKey = content.group === undefined ? "single:" + dedupe : "group:" + content.group
    const lock = JSON.stringify([owner, app, dedupe])

    yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${lock},0))`)

    const [prior] = yield* tx.select({ id: occurrences.item, occurrence: occurrences.id, recordedAt: occurrences.at })
      .from(occurrences).where(
        and(eq(occurrences.owner, owner), eq(occurrences.app, app), eq(occurrences.dedupe, dedupe))
      )

    if (prior) return prior

    let repeat = false
    if (content.platform === true && content.group !== undefined) {
      // Different occurrences can race before the first inbox row exists.
      const group = JSON.stringify([owner, app, category, groupKey])
      yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${group},0))`)
      const [current] = yield* tx.select({ read: inbox.read }).from(inbox).where(and(
        eq(inbox.owner, owner),
        eq(inbox.app, app),
        eq(inbox.category, category),
        eq(inbox.groupKey, groupKey)
      )).for("update")
      repeat = current?.read === null
    }

    const [item] = yield* tx.insert(inbox).values({ owner, app, category, groupKey, content, updated: at })
      .onConflictDoUpdate({
        target: [inbox.owner, inbox.app, inbox.category, inbox.groupKey],
        set: { content, updated: at, read: null, count: sql`${inbox.count}+1` }
      }).returning()

    const [occurrence] = yield* tx.insert(occurrences).values({ owner, app, dedupe, item: item.id, at, content })
      .returning()

    const rule = choose(yield* rulesFor(tx, owner), content)
    const destinations = yield* tx.select().from(channels).where(
      and(
        eq(channels.owner, owner),
        isNotNull(channels.verified),
        isNull(channels.disabled),
        or(ne(channels.kind, "telegram"), yield* currentBot)
      )
    )

    for (const channel of destinations) {
      const deliverAt = due(rule, channel.kind, content.urgency, at, at)

      yield* tx.insert(deliveries).values({
        channel: channel.id,
        occurrence: occurrence.id,
        due: deliverAt ?? at,
        state: deliverAt === null || repeat ? "muted" : "pending",
        reason: repeat ?
          "Grouped with an unread alert" :
          deliverAt === null ?
          "Disabled by delivery rule" :
          deliverAt > at
          ? rule.digest ? "Scheduled digest" : "Quiet hours"
          : "Ready",
        updated: at
      })
    }

    yield* publish(tx, {
      app: "system",
      name: item.count === 1 ? "notification.created" : "notification.updated",
      id: item.id,
      ...parent && { parent }
    })

    return { id: item.id, occurrence: occurrence.id, recordedAt: at }
  }
)

const alerts = {
  "workflow.run.failed": {
    category: "workflow",
    title: "Workflow failed",
    summary: "Open the workflow to review the failure.",
    type: "run"
  },
  "workflow.approval.requested": {
    category: "approval",
    title: "Approval requested",
    summary: "Review the proposed action before it runs.",
    type: "approval"
  },
  "integration.failed": {
    category: "integration",
    title: "Integration failed",
    summary: "Open the execution to review the failure.",
    type: "execution"
  },
  "integration.approval": {
    category: "approval",
    title: "Integration approval requested",
    summary: "Review the proposed execution before it runs.",
    type: "execution"
  }
} as const

/**
 * Projects events into the installation owner's inbox, without exposing job inputs.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const enqueue = Effect.fn("Notifications.enqueue")(function*(tx: Transaction, event: Envelope) {
  if (!Object.hasOwn(alerts, event.name)) return yield* new Invalid()

  const [owner] = yield* tx.select({ id: account.id }).from(account)

  if (!owner) return yield* new Missing()

  const { type, ...alert } = alerts[event.name as keyof typeof alerts]

  // Syncs retry every minute. Group failures by binding and operation so an outage raises one alert.
  const [execution] = event.name === "integration.failed" && Schema.is(ReceiptId)(event.resourceId)
    ? yield* tx.select({ binding: executions.binding, operation: executions.operation }).from(executions).where(
      eq(executions.id, event.resourceId)
    )
    : []

  yield* send(tx, owner.id, {
    ...alert,
    app: event.app,
    platform: true,
    urgency: "high",
    dedupe: event.id,
    ...execution && {
      group: "integration." + sha256Base64Url(JSON.stringify([execution.binding, execution.operation]))
    },
    resource: { type, id: event.resourceId }
  }, event)
})

/**
 * Tests the same routing path as a real alert. No policy or verification checks are bypassed.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const test = Effect.fn("Notifications.test")(function*(owner: OwnerId) {
  const db = yield* Database

  return yield* db.transaction((tx) =>
    send(tx, owner, {
      app: "system",
      category: "test",
      urgency: "normal",
      dedupe: randomUUID(),
      title: "Test notification",
      summary: "Your inbox is ready."
    })
  )
})

/**
 * The filters an inbox read accepts. `before` is a notification ID from an earlier page.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface InboxQuery {
  readonly app?: string
  readonly category?: string
  readonly before?: string
  readonly unread?: string
}

const pageSize = 50

/**
 * Filters by source and category and returns the newest 50. Pass the last ID as `before` to read the next ones.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const list = Effect.fn("Notifications.list")(function*(owner: OwnerId, query: InboxQuery = {}) {
  return yield* read(owner, query, pageSize)
})

/**
 * Filters like `list`. `next` is the cursor for the following page, or `null` on the last page.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const page = Effect.fn("Notifications.page")(function*(owner: OwnerId, query: InboxQuery = {}) {
  const rows = yield* read(owner, query, pageSize + 1)
  const items = rows.slice(0, pageSize)

  return { items, next: rows.length > pageSize ? items[items.length - 1]!.id : null }
})

const decodeContent = Schema.decodeUnknownEffect(Notification)

// Stored content is decoded on every read, so a field a later release adds gets its schema default and a row that no
// longer decodes fails `SchemaError`.
const decoded = <Row extends { readonly content: unknown }>(rows: ReadonlyArray<Row>) =>
  Effect.forEach(rows, (row) => Effect.map(decodeContent(row.content), (content) => ({ ...row, content })))

const read = Effect.fnUntraced(
  function*(owner: OwnerId, query: InboxQuery, limit: number) {
    const db = yield* Database
    const scope = eq(inbox.owner, owner)

    const [cursor] = query.before ? yield* db.select().from(inbox).where(and(scope, eq(inbox.id, query.before))) : []

    if (!cursor && query.before) return yield* new Missing()

    const rows = yield* db.select({
      id: inbox.id,
      content: inbox.content,
      updated: inbox.updated,
      count: inbox.count,
      read: inbox.read
    }).from(inbox).where(
      and(
        scope,
        query.app ? eq(inbox.app, query.app) : undefined,
        query.category ? eq(inbox.category, query.category) : undefined,
        query.unread === "true" ? isNull(inbox.read) : undefined,
        cursor
          ? or(lt(inbox.updated, cursor.updated), and(eq(inbox.updated, cursor.updated), lt(inbox.id, cursor.id)))
          : undefined
      )
    ).orderBy(desc(inbox.updated), desc(inbox.id)).limit(limit)

    return yield* decoded(rows)
  }
)

/**
 * Returns occurrence and delivery history with a safe action path into the authenticated system API.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const inspect = Effect.fn("Notifications.inspect")(function*(owner: OwnerId, id: string) {
  const db = yield* Database

  const [stored] = yield* db.select().from(inbox).where(and(eq(inbox.owner, owner), eq(inbox.id, id)))

  if (!stored) return yield* new Missing()

  const [item] = yield* decoded([stored])

  const actions = {
    approval: { label: "Review approval", path: "/system/approvals/" },
    run: { label: "Open workflow", path: "/system/runs/" },
    execution: { label: "Open execution", path: "/system/executions/" }
  }

  const resource = item.content.resource
  const action = resource
    ? {
      label: actions[resource.type].label,
      path: actions[resource.type].path + resource.id
    }
    : null

  const rows = yield* db.select({
    id: occurrences.id,
    at: occurrences.at,
    content: occurrences.content,
    channel: deliveries.channel,
    label: channels.label,
    reason: deliveries.reason,
    state: deliveries.state,
    due: deliveries.due,
    attempts: deliveries.attempts,
    status: deliveries.status,
    batch: deliveries.batch,
    started: receipts.started,
    finished: receipts.finished
  }).from(occurrences).leftJoin(deliveries, eq(deliveries.occurrence, occurrences.id)).leftJoin(
    channels,
    eq(deliveries.channel, channels.id)
  ).leftJoin(
    receipts,
    eq(deliveries.batch, receipts.batch)
  ).where(and(eq(occurrences.item, id), eq(occurrences.owner, owner))).orderBy(
    desc(occurrences.at),
    desc(occurrences.id),
    sql`${deliveries.state} = 'muted'`,
    deliveries.id
  ).limit(100)
  const history = yield* decoded(rows)

  return { id, action, history }
})

/**
 * Counts unread groups rather than individual delivery attempts, optionally for one category.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const unread = Effect.fn("Notifications.unread")(function*(owner: OwnerId, category?: string) {
  const db = yield* Database
  const [total] = yield* db.select({ count: count() }).from(inbox).where(
    and(eq(inbox.owner, owner), isNull(inbox.read), category ? eq(inbox.category, category) : undefined)
  )

  return total
})

/**
 * Marks one item or the entire inbox read. Only a state change emits a live update.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const markRead = Effect.fn("Notifications.markRead")(function*(tx: Transaction, owner: OwnerId, id?: string) {
  const read = yield* Clock.currentTimeMillis
  const rows = yield* tx.update(inbox).set({ read }).where(
    and(eq(inbox.owner, owner), isNull(inbox.read), id ? eq(inbox.id, id) : undefined)
  ).returning({ id: inbox.id })

  if (rows.length) yield* publish(tx, { app: "system", name: "notification.updated", id: id ?? "all" })

  return { count: rows.length }
})
