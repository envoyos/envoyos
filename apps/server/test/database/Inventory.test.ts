import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { devices, invitations } from "@envoyos/identity/access/Schema"
import { events, families, vault } from "@envoyos/identity/Schema"
import { DeviceId, OwnerId, ShareId } from "@envoyos/sdk/Identifiers"
import { shares } from "@envoyos/sharing/Schema"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"

import { accessInventory } from "../../src/modules/system/AccessInventory.ts"
import { asRequest, type RequestValues } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

type Seeded = { readonly call: RequestValues; readonly owner: OwnerId; readonly expected: ReadonlyArray<string> }

/** Seeds 101 rows with tied timestamps into every section's table, runs `use`, then rolls the rows back. */
const seeded = <A, E, R>(use: (seeded: Seeded) => Effect.Effect<A, E, R>) =>
  Effect.gen(function*() {
    const { runtime } = yield* Postgres
    const owner = OwnerId.make(randomUUID())
    const rows = Array.from({ length: 101 }, (_, index) => ({
      id: randomUUID(),
      createdAt: Math.floor(index / 3) + 1
    }))
    const expected = rows.toSorted((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id)).map((row) => row.id)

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
            return yield* Effect.fail("rollback" as const)
          })
        )).pipe(Effect.provide(runtime))
    )
    assert.strictEqual(rollback, "rollback")
  })

layer(Postgres.layer, { timeout: "90 seconds" })("Access inventory", (it) => {
  it.effect.each(["sessions", "devices", "guests", "credentials", "shares", "audit"] as const)(
    "pages %s newest first without dropping tied timestamps across page boundaries",
    (section) =>
      seeded(({ call, expected }) =>
        Effect.gen(function*() {
          const first = yield* accessInventory(section).pipe(asRequest(call))
          const second = yield* accessInventory(section, first.at(-1)?.id).pipe(asRequest(call))
          const last = yield* accessInventory(section, second.at(-1)?.id).pipe(asRequest(call))

          assert.deepStrictEqual([first.length, second.length, last.length], [50, 50, 1])
          assert.deepStrictEqual([...first, ...second, ...last].map((item) => item.id), expected)
        })
      )
  )

  it.effect("lists a share with its public terms and no private fields", () =>
    seeded(({ call, expected }) =>
      Effect.gen(function*() {
        const [share] = yield* accessInventory("shares").pipe(asRequest(call))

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
        const [event] = yield* accessInventory("audit").pipe(asRequest(call))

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
