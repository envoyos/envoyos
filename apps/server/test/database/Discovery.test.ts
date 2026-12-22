import { assert, layer } from "@effect/vitest"
import { installations } from "@envoyos/applications/Schema"
import { TelegramConfig } from "@envoyos/notifications/telegram/TelegramConfig"
import { eq } from "drizzle-orm"
import { Effect } from "effect"

import { availability } from "../../src/modules/identity/Discovery.ts"
import { installedContext } from "../fixtures/Installation.ts"
import { asRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.layer, { timeout: "90 seconds" })("Capability discovery", (it) => {
  it.effect("reports an unknown platform capability as unavailable even when the owner granted it", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const { db, installation, request } = yield* installedContext
        const declared = ["jobs.cancel", "storage.objects.rename", "entries.read", "events.publish"]
        const app = {
          ...installation,
          grants: declared,
          release: {
            ...installation.release,
            manifest: {
              ...installation.release.manifest,
              capabilities: { required: installation.release.manifest.capabilities.required, optional: declared }
            }
          }
        }

        yield* db.update(installations).set(app).where(eq(installations.id, app.id))

        const discover = (operation: string) =>
          db.transaction((tx) => availability(app, operation, "entry").pipe(asRequest({ ...request, tx })))

        assert.deepStrictEqual(yield* discover("jobs.cancel"), { _tag: "Unavailable" })
        assert.deepStrictEqual(yield* discover("storage.objects.rename"), { _tag: "Unavailable" })
        assert.deepStrictEqual(yield* discover("entries.read"), { _tag: "Available" })
        assert.deepStrictEqual(yield* discover("events.publish"), { _tag: "Available" })
      }).pipe(Effect.provide([runtime, TelegramConfig.layer]))
    }))
})
