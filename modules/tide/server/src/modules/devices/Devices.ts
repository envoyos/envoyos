import { devices as platformDevices } from "@envoyos/identity/access/Schema"
import { digest } from "@envoyos/identity/Contract"
import type { Scope } from "@envoyos/tide-domain/Auth"
import { Device, NewDevice } from "@envoyos/tide-domain/devices/Device"
import { Pairing, PAIRING_MINUTES, type PairingCode, pairingCodeFrom } from "@envoyos/tide-domain/devices/Pairing"
import { Conflict, NotFound } from "@envoyos/tide-domain/Errors"
import { LiveEvent } from "@envoyos/tide-domain/events/LiveEvent"
import type { DeviceId, UserId } from "@envoyos/tide-domain/Ids"
import { and, count, desc, eq, gt, isNull, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { randomBytes } from "node:crypto"
import { fromString, toUUID, typeid } from "typeid-js"
import { Database, type Transaction } from "../../platform/db/Database.ts"
import { AuditLog, type Client } from "../audit/AuditLog.ts"
import { LiveEvents } from "../events/LiveEvents.ts"
import { users } from "../users/tables.ts"
import { devicePairings, devices } from "./tables.ts"

/**
 * How many live (unrevoked) devices a user may have.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const DEVICE_LIMIT = 20

const grants = alias(platformDevices, "tide_grants")
const grantId = (id: DeviceId) => toUUID(fromString(id, "device"))
const principal = (userId: UserId) => toUUID(fromString(userId, "user"))
const matches = and(
  eq(grants.id, devices.id),
  eq(grants.kind, "device"),
  eq(grants.app, "tide"),
  eq(grants.owner, sql`${devices.userId}::text`),
  isNull(grants.resource)
)
const active = (now: DateTime.Utc) =>
  and(
    isNull(devices.revokedAt),
    eq(grants.revoked, false),
    gt(grants.expires, DateTime.toEpochMillis(now))
  )

const toDevice = (row: typeof devices.$inferSelect, expires?: number | null, inactive?: boolean) =>
  new Device({
    id: row.id as DeviceId,
    userId: row.userId as UserId,
    name: row.name,
    scopes: row.scopes,
    createdAt: row.createdAt,
    lastUsedAt: row.lastUsedAt,
    revokedAt: row.revokedAt,
    ...(expires == null ? {} : { expiresAt: DateTime.makeUnsafe(expires) }),
    ...(inactive === undefined ? {} : { inactive })
  })

/**
 * A live device token, as the API knows its caller.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface LiveDevice {
  readonly userId: UserId
  readonly id: DeviceId
  readonly name: string
  readonly scopes: ReadonlyArray<Scope>
}

/**
 * Device tokens: the extension, agents and phones calling for a user.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Devices extends Context.Service<Devices, {
  /** A new device with `scopes`, and its token (`tide_…`), shown this once. */
  readonly create: (userId: UserId, input: {
    readonly name: string
    readonly scopes: ReadonlyArray<Scope>
  }, client: Client) => Effect.Effect<NewDevice, Conflict>
  /** A one-time code for a new device with `scopes`, valid for 10 minutes. */
  readonly pairing: (userId: UserId, input: {
    readonly name: string
    readonly scopes: ReadonlyArray<Scope>
  }) => Effect.Effect<Pairing>
  /**
   * Redeems a code: makes its device and returns the token once. A code unknown, used or run out is `NotFound` alike,
   * so a guess learns nothing.
   */
  readonly pair: (code: PairingCode, client: Client) => Effect.Effect<NewDevice, NotFound | Conflict>
  /** The user's devices, newest first, revoked ones too. */
  readonly list: (userId: UserId) => Effect.Effect<ReadonlyArray<Device>>
  readonly rename: (userId: UserId, id: DeviceId, name: string, client: Client) => Effect.Effect<Device, NotFound>
  /** Revokes one of the user's live devices: its token stops working at once. */
  readonly revoke: (userId: UserId, id: DeviceId, client: Client) => Effect.Effect<void, NotFound>
  /** The live device behind `token`; marks it used, at most once a minute. */
  readonly live: (token: string) => Effect.Effect<Option.Option<LiveDevice>>
}>()("@envoyos/tide-server/Devices") {
  static readonly layer = Layer.effect(
    Devices,
    Effect.gen(function*() {
      const db = yield* Database
      const audit = yield* AuditLog
      const events = yield* LiveEvents
      const owned = (userId: UserId, id: DeviceId) =>
        and(eq(devices.userId, userId as `user_${string}`), eq(devices.id, id as `device_${string}`))

      const grant = (userId: UserId, id: DeviceId) =>
        and(
          eq(platformDevices.id, grantId(id)),
          eq(platformDevices.owner, principal(userId)),
          eq(platformDevices.app, "tide")
        )

      // A new device and its token, with the user's row locked so two at once can't pass the limit together;
      // `undefined` at the limit.
      const insert = Effect.fnUntraced(function*(
        tx: Transaction,
        userId: UserId,
        input: {
          readonly name: string
          readonly scopes: ReadonlyArray<Scope>
        },
        client: Client,
        summary: string
      ) {
        const token = `tide_${randomBytes(32).toString("base64url")}`
        yield* tx.select({ id: users.id }).from(users).where(eq(users.id, userId as `user_${string}`)).for("update")
        const now = yield* DateTime.now
        const [live] = yield* tx.select({ n: count() }).from(devices).innerJoin(grants, matches).where(
          and(eq(devices.userId, userId as `user_${string}`), active(now))
        )
        if ((live?.n ?? 0) >= DEVICE_LIMIT) return undefined
        const [row] = yield* tx.insert(devices).values({
          userId: userId as `user_${string}`,
          id: typeid("device").toString() as `device_${string}`,
          name: input.name,
          scopes: [...input.scopes],
          createdAt: now
        }).returning()
        const expires = DateTime.toEpochMillis(DateTime.add(now, { days: 30 }))
        yield* tx.insert(platformDevices).values({
          id: grantId(row!.id as DeviceId),
          owner: principal(userId),
          kind: "device",
          label: input.name,
          app: "tide",
          actions: input.scopes.map((scope) => "tide:" + scope),
          tokenDigest: digest(token),
          pairUntil: DateTime.toEpochMillis(now),
          nextPoll: DateTime.toEpochMillis(now),
          expires
        })
        yield* audit.record(tx, {
          userId,
          kind: "deviceCreated",
          summary: `${summary} ${input.name} (${input.scopes.join(", ")})`,
          client
        })
        return new NewDevice({ device: toDevice(row!, expires, false), token })
      })

      const create = Effect.fn("Devices.create")(function*(userId: UserId, input: {
        readonly name: string
        readonly scopes: ReadonlyArray<Scope>
      }, client: Client) {
        const made = yield* db.transaction((tx) => insert(tx, userId, input, client, "Created the device")).pipe(
          Effect.orDie
        )
        if (made === undefined) return yield* new Conflict({ reason: "deviceLimit" })
        return made
      })

      const pairing = Effect.fn("Devices.pairing")(function*(userId: UserId, input: {
        readonly name: string
        readonly scopes: ReadonlyArray<Scope>
      }) {
        const now = yield* DateTime.now
        const code = pairingCodeFrom(randomBytes(5))
        const expiresAt = DateTime.add(now, { minutes: PAIRING_MINUTES })
        yield* db.insert(devicePairings).values({
          userId: userId as `user_${string}`,
          id: typeid("pairing").toString() as `pairing_${string}`,
          codeHash: digest(code),
          name: input.name,
          scopes: [...input.scopes],
          expiresAt,
          createdAt: now
        }).pipe(Effect.orDie)
        return new Pairing({ code, expiresAt })
      })

      const pair = Effect.fn("Devices.pair")(function*(code: PairingCode, client: Client) {
        const now = yield* DateTime.now
        const made = yield* db.transaction(Effect.fnUntraced(function*(tx) {
          // Claimed by the update itself, so a code used twice at once makes one device.
          const [claimed] = yield* tx.update(devicePairings).set({ usedAt: now }).where(and(
            eq(devicePairings.codeHash, digest(code)),
            isNull(devicePairings.usedAt),
            gt(devicePairings.expiresAt, now)
          )).returning()
          if (claimed === undefined) return "unknown" as const
          const userId = claimed.userId as UserId
          const device = yield* insert(tx, userId, claimed, client, "Paired the device")
          if (device === undefined) return "limit" as const
          yield* tx.update(devicePairings).set({ deviceId: device.device.id as `device_${string}` }).where(
            and(eq(devicePairings.userId, claimed.userId), eq(devicePairings.id, claimed.id))
          )
          return device
        })).pipe(Effect.orDie)
        if (made === "unknown") return yield* new NotFound({ resource: "pairing", id: code })
        if (made === "limit") return yield* new Conflict({ reason: "deviceLimit" })
        yield* events.publish(made.device.userId, LiveEvent.cases.DevicePaired.make({}))
        return made
      })

      const list = Effect.fn("Devices.list")(function*(userId: UserId) {
        const now = DateTime.toEpochMillis(yield* DateTime.now)
        const rows = yield* db.select({ device: devices, expires: grants.expires, revoked: grants.revoked })
          .from(devices).innerJoin(grants, matches).where(eq(devices.userId, userId as `user_${string}`))
          .orderBy(desc(devices.id))
        return rows.map(({ device, expires, revoked }) =>
          toDevice(device, expires, revoked || device.revokedAt !== null || expires === null || expires <= now)
        )
      }, Effect.orDie)

      const rename = Effect.fn("Devices.rename")(function*(userId: UserId, id: DeviceId, name: string, client: Client) {
        const row = yield* db.transaction(Effect.fnUntraced(function*(tx) {
          const [before] = yield* tx.select({ name: devices.name }).from(devices).where(owned(userId, id))
          if (before === undefined) return undefined
          const [row] = yield* tx.update(devices).set({ name }).where(owned(userId, id)).returning()
          yield* tx.update(platformDevices).set({ label: name }).where(grant(userId, id))
          yield* audit.record(tx, {
            userId,
            kind: "deviceRenamed",
            summary: `Renamed the device ${before.name} to ${name}`,
            client
          })
          return row
        })).pipe(Effect.orDie)
        if (row === undefined) return yield* new NotFound({ resource: "device", id })
        return toDevice(row)
      })

      const revoke = Effect.fn("Devices.revoke")(function*(userId: UserId, id: DeviceId, client: Client) {
        const now = yield* DateTime.now
        const revoked = yield* db.transaction(Effect.fnUntraced(function*(tx) {
          const revoked = yield* tx.update(devices).set({ revokedAt: now })
            .where(and(owned(userId, id), isNull(devices.revokedAt))).returning({ name: devices.name })
          for (const device of revoked) {
            yield* tx.update(platformDevices).set({ revoked: true, tokenDigest: null }).where(grant(userId, id))
            yield* audit.record(tx, {
              userId,
              kind: "deviceRevoked",
              summary: `Revoked the device ${device.name}`,
              client
            })
          }
          return revoked.length
        })).pipe(Effect.orDie)
        if (revoked === 0) return yield* new NotFound({ resource: "device", id })
      })

      const live = Effect.fn("Devices.live")(function*(token: string) {
        const now = yield* DateTime.now
        const [match] = yield* db.select({ device: devices, actions: grants.actions })
          .from(devices).innerJoin(grants, matches)
          .where(and(eq(grants.tokenDigest, digest(token)), active(now)))
        if (!match) return Option.none<LiveDevice>()

        const row = match.device
        const scopes = row.scopes.filter((scope) => scope !== "admin" && match.actions.includes("tide:" + scope))
        if (scopes.length === 0) return Option.none<LiveDevice>()

        // At most one write a minute per device: every request reads it.
        if (row.lastUsedAt === null || DateTime.isLessThan(row.lastUsedAt, DateTime.subtract(now, { minutes: 1 }))) {
          yield* db.transaction((tx) => Effect.gen(function*() {
            yield* tx.update(devices).set({ lastUsedAt: now }).where(owned(row.userId as UserId, row.id as DeviceId))
            yield* tx.update(platformDevices).set({ lastUse: DateTime.toEpochMillis(now) })
              .where(grant(row.userId as UserId, row.id as DeviceId))
          }))
        }
        return Option.some({ userId: row.userId as UserId, id: row.id as DeviceId, name: row.name, scopes })
      }, Effect.orDie)

      return Devices.of({ create, pairing, pair, list, rename, revoke, live })
    })
  )
}
