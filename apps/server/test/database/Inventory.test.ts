import { assert, layer } from "@effect/vitest"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { type CurrentTransaction, Database } from "@envoyos/database/Database"
import { devices, invitations } from "@envoyos/identity/access/Schema"
import type { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { events, families, sessions, vault } from "@envoyos/identity/Schema"
import { endSession, recordUse } from "@envoyos/identity/SessionActivity"
import { DeviceId, OwnerId, ShareId } from "@envoyos/sdk/Identifiers"
import { shares } from "@envoyos/sharing/Schema"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"

import {
  accessAudit,
  accessCredentials,
  accessDevices,
  accessGuests,
  accessSessions,
  accessShares
} from "../../src/modules/system/AccessInventory.ts"
import { asRequest, type RequestValues } from "../fixtures/Request.ts"
import { TestFailure } from "../fixtures/TestFailure.ts"
import { Postgres } from "../setup/Postgres.ts"

type AccessList = (before: string | undefined) => Effect.Effect<
  { readonly items: ReadonlyArray<{ readonly id: string }>; readonly next: string | null },
  { readonly _tag: string },
  CurrentActor | CurrentTransaction | RequestContext
>

const lists: ReadonlyArray<readonly [string, AccessList]> = [
  ["sessions", accessSessions],
  ["devices", accessDevices],
  ["guests", accessGuests],
  ["credentials", accessCredentials],
  ["shares", accessShares],
  ["audit", accessAudit]
]

type Seeded = { readonly call: RequestValues; readonly owner: OwnerId; readonly expected: ReadonlyArray<string> }

/** Seeds 101 rows with tied timestamps into every section's table, runs `use`, then rolls the rows back. */
const seeded = Effect.fnUntraced(function*<A, E, R>(use: (seeded: Seeded) => Effect.Effect<A, E, R>) {
  const { runtime } = yield* Postgres
  const owner = OwnerId.make(randomUUID())
  const rows = Array.from({ length: 101 }, (_, index) => ({
    id: randomUUID(),
    createdAt: Math.floor(index / 3) + 1
  }))
  const expected = rows.toSorted((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id)).map((row) => row.id)

  const abort = new TestFailure({ reason: "rollback" })
  const rollback = yield* Effect.flip(
    Effect.flatMap(Database, (db) =>
      db.transaction((tx) =>
        Effect.gen(function*() {
          const call = {
            tx,
            actor: { id: owner, kind: "owner", fresh: true } as const,
            now: 100,
            apps: ["alpha"],
            traceId: randomUUID(),
            origin: "https://os.localhost"
          }
          yield* tx.insert(events).values(rows.map(({ id, createdAt }) => ({
            id,
            actor: owner,
            action: "share.create",
            target: id,
            decision: "allow",
            trace: call.traceId,
            at: createdAt
          })))
          yield* tx.insert(families).values(rows.map(({ id, createdAt }) => ({
            id,
            digest: id,
            kind: "owner" as const,
            subject: owner,
            verified: createdAt,
            expires: 200
          })))
          yield* tx.insert(devices).values(rows.map(({ id, createdAt }) => ({
            id: DeviceId.make(id),
            owner,
            label: id,
            kind: "worker" as const,
            app: "alpha",
            actions: [],
            nextPoll: 0,
            pairUntil: createdAt + 600000
          })))
          yield* tx.insert(invitations).values(rows.map((row) => ({
            ...row,
            owner,
            label: row.id,
            app: "alpha",
            role: "reader" as const,
            workspace: "demo",
            redeemUntil: 100,
            expires: 200
          })))
          yield* tx.insert(vault).values(rows.map((row) => ({
            ...row,
            owner,
            service: "test",
            purpose: "test",
            version: "1",
            ciphertext: "test"
          })))
          yield* tx.insert(shares).values(rows.map((row) => ({
            ...row,
            id: ShareId.make(row.id),
            app: "alpha",
            resourceId: row.id,
            version: "private",
            audience: "link" as const,
            actions: ["preview" as const, "comment" as const],
            resourceType: "document" as const,
            resourceName: "notes",
            revision: "a".repeat(64),
            snapshot: "private",
            passwordHash: "private",
            passphraseRequired: true,
            tokenDigest: "private",
            installationRevision: 1,
            expiresAt: 200
          })))

          yield* use({ call, owner, expected })
          return yield* abort
        })
      )).pipe(Effect.provide(runtime))
  )
  assert.strictEqual(rollback, abort)
})

layer(Postgres.layer, { timeout: "90 seconds" })("Access inventory", (it) => {
  it.effect.each(lists)(
    "pages %s newest first through the next cursor without dropping tied timestamps and refuses an unknown cursor",
    ([, list]) =>
      seeded(({ call, expected }) =>
        Effect.gen(function*() {
          const first = yield* list(undefined).pipe(asRequest(call))
          const second = yield* list(first.next ?? undefined).pipe(asRequest(call))
          const last = yield* list(second.next ?? undefined).pipe(asRequest(call))

          assert.deepStrictEqual([first.items.length, second.items.length, last.items.length], [50, 50, 1])
          assert.deepStrictEqual([first.next, second.next, last.next], [expected[49], expected[99], null])
          assert.deepStrictEqual([...first.items, ...second.items, ...last.items].map((item) => item.id), expected)
          const unknown = yield* list(randomUUID()).pipe(asRequest(call), expectFailure({ _tag: "Invalid" }))
          assert.include(unknown, { field: "before" })
        })
      )
  )

  it.effect("marks the browser that asks, names it once it is used and signs another one out", () =>
    seeded(({ call, owner, expected }) =>
      Effect.gen(function*() {
        const [here, other] = [expected[50]!, expected[0]!]
        yield* call.tx.insert(sessions).values({
          digest: sha256Base64Url("token"),
          family: here,
          host: "os.localhost",
          app: "system"
        })

        yield* recordUse("token", "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0) Version/19.0 Safari/604.1").pipe(
          asRequest(call)
        )
        yield* endSession(owner, other).pipe(asRequest(call))
        yield* endSession(owner, other).pipe(asRequest(call), expectFailure({ _tag: "Missing" }))
        const { items } = yield* accessSessions(undefined, "token").pipe(asRequest(call))

        assert.include(items[0], { id: here, browser: "Safari on iPhone", current: true, lastUse: call.now })
        assert.isFalse(items.slice(1).some((item) => item.current || item.id === other))
      })
    ))

  it.effect("lists a share with its public terms and no private fields", () =>
    seeded(({ call, expected }) =>
      Effect.gen(function*() {
        const { items: [share] } = yield* accessShares(undefined).pipe(asRequest(call))

        assert.include(share, {
          resourceId: expected[0],
          publishedRevision: "aaaaaaaaaaaa",
          passphraseRequired: true,
          status: "Unavailable"
        })
        assert.notInclude(JSON.stringify(share), "private")
      })
    ))

  it.effect("shows a share event with the share's public terms and no private fields", () =>
    seeded(({ call, owner, expected }) =>
      Effect.gen(function*() {
        const { items: [event] } = yield* accessAudit(undefined).pipe(asRequest(call))

        assert.include(event, {
          resourceId: expected[0],
          publishedRevision: "aaaaaaaaaaaa",
          passphraseRequired: true,
          target: expected[0],
          actor: owner
        })
        assert.notInclude(JSON.stringify(event), "private")
      })
    ))
})
