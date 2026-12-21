import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { devices, invitations } from "@envoyos/identity/access/Schema"
import { events, families, vault } from "@envoyos/identity/Schema"
import { DeviceId, OwnerId, ShareId } from "@envoyos/sdk/Identifiers"
import { shares } from "@envoyos/sharing/Schema"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"

import { accessInventory } from "../../src/modules/system/AccessInventory.ts"
import { asRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.layer, { timeout: "90 seconds" })("Access inventory", (it) => {
  it.effect("pages newest first without dropping tied timestamps across page boundaries", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        const owner = OwnerId.make(randomUUID())
        const rows = Array.from({ length: 101 }, (_, index) => ({
          id: randomUUID(),
          createdAt: Math.floor(index / 3) + 1
        }))
        const expected = rows.toSorted((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id)).map((row) =>
          row.id
        )

        yield* db.transaction((tx) => Effect.gen(function*() {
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

          for (const section of ["sessions", "devices", "guests", "credentials", "shares", "audit"] as const) {
            const first = yield* accessInventory(section).pipe(asRequest(call))
            const second = yield* accessInventory(section, first.at(-1)?.id).pipe(asRequest(call))
            const last = yield* accessInventory(section, second.at(-1)?.id).pipe(asRequest(call))

            assert.deepStrictEqual([first.length, second.length, last.length], [50, 50, 1], section)
            assert.deepStrictEqual([...first, ...second, ...last].map((item) => item.id), expected, section)

            if (section === "shares" || section === "audit") {
              assert.include(first[0], {
                resourceId: expected[0],
                publishedRevision: "aaaaaaaaaaaa",
                passphraseRequired: true
              })
              assert.notInclude(JSON.stringify(first), "private")
              if (section === "shares") assert.include(first[0], { status: "Unavailable" })
              else assert.include(first[0], { target: expected[0], actor: owner })
            }
          }
        }))
      }).pipe(Effect.provide(runtime))
    }))
})
