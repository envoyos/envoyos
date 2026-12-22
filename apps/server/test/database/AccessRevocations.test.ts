import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { sql } from "drizzle-orm"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"

import { wakes } from "../fixtures/Wakes.ts"
import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.layer, { timeout: "90 seconds" })("Access revocations", (it) => {
  it.effect("notifies each changed installation once per transaction", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        const installation = randomUUID()
        const owner = randomUUID()
        const guest = randomUUID()
        const family = randomUUID()
        const grants = [randomUUID(), randomUUID()]

        yield* db.execute(sql`insert into core.installations
          (id, slug, origin, publisher, digest, release, revision, status, grants, healthy)
          values (${installation}, 'journal', 'https://journal.os.localhost', 'publisher', 'digest',
            '{"manifest":{}}'::jsonb, 1, 'active', '["entries.read"]'::jsonb, true)`)
        yield* db.execute(sql`insert into core.guests (id) values (${guest})`)
        for (const id of grants) {
          yield* db.execute(sql`insert into core.invitations
            (id, owner, label, app, role, workspace, redeem_until, expires)
            values (${id}, ${owner}, 'Guest', 'journal', 'reader', 'family', 1, 4102444800000)`)
          yield* db.execute(sql`insert into core.workspace_grants
            (id, issuer, guest, installation, workspace, actions, tester, expires, revision)
            values (${id}, ${owner}, ${guest}, ${installation}, 'family', '{entries.read}', false, 4102444800000, 1)`)
        }
        yield* db.execute(sql`insert into core.session_families (id, digest, subject, kind, verified, expires_at)
          values (${family}, ${randomUUID()}, ${guest}, 'guest', 1, 4102444800000)`)
        yield* db.execute(sql`insert into core.app_sessions (digest, family, host, app)
          values (${randomUUID()}, ${family}, 'journal.os.localhost', ${"installed:" + installation + ":1"})`)

        const access = "access:" + installation
        // Other tasks also wake on these changes, for example `worker:<installation>` on a grant change.
        const received = (change: Effect.Effect<unknown, unknown, Database>) =>
          Effect.map(
            wakes(change),
            (payloads) => payloads.filter((payload) => payload.startsWith("access:") || payload === "session").sort()
          )

        assert.deepStrictEqual(
          yield* received(
            db.execute(sql`update core.workspace_grants set revoked = true where installation = ${installation}`)
          ),
          [access]
        )
        assert.deepStrictEqual(
          yield* received(
            db.execute(sql`update core.installations set grants = '[]'::jsonb where id = ${installation}`)
          ),
          [access]
        )
        assert.deepStrictEqual(
          yield* received(db.execute(sql`update core.guests set disabled = true where id = ${guest}`)),
          [access]
        )
        assert.deepStrictEqual(
          yield* received(db.execute(sql`delete from core.session_families where id = ${family}`)),
          [access, "session"]
        )
      }).pipe(Effect.scoped, Effect.provide(runtime))
    }))
})
