import { assert, layer } from "@effect/vitest"
import { installations } from "@envoyos/applications/Schema"
import { sha256Base64Url, sha256Hex } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database, type Transaction } from "@envoyos/database/Database"
import { deviceAccess } from "@envoyos/identity/access/Devices"
import { guests, invitations, workspaceGrants } from "@envoyos/identity/access/Schema"
import { VaultService } from "@envoyos/identity/Credentials"
import { issueBootstrap } from "@envoyos/identity/passkeys/Owner"
import { applyPassword, provePassword } from "@envoyos/identity/passkeys/Password"
import { credentials, owner } from "@envoyos/identity/passkeys/Schema"
import { vault } from "@envoyos/identity/Schema"
import { login, resolve } from "@envoyos/identity/Sessions"
import { disconnect } from "@envoyos/integrations/connections/Disconnect"
import { discoverTargets } from "@envoyos/integrations/connections/Discovery"
import { connectToken } from "@envoyos/integrations/connections/Token"
import { create } from "@envoyos/integrations/webhooks/Endpoints"
import { deliver } from "@envoyos/integrations/webhooks/Outgoing"
import { deliveries } from "@envoyos/integrations/webhooks/Schema"
import { admit, release } from "@envoyos/recovery/restore/Isolation"
import { inspect, quarantine, reconcile, reviewConnection } from "@envoyos/recovery/restore/Quarantine"
import { isolation } from "@envoyos/recovery/Schema"
import { DeviceId, GuestId, InstallationId, ObjectId, ShareId } from "@envoyos/sdk/Identifiers"
import { shares } from "@envoyos/sharing/Schema"
import { redeemShare } from "@envoyos/sharing/shares/Redeem"
import type { Transact } from "@envoyos/sharing/shares/Resolution"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { StorageConfig } from "@envoyos/storage/StorageConfig"
import { blobs, objects, uploads } from "@envoyos/storage/uploads/Schema"
import * as Uploads from "@envoyos/storage/uploads/Uploads"
import { expectFailure } from "@envoyos/testing/Failures"
import { signal } from "@envoyos/workflows/Approvals"
import { begin, finish } from "@envoyos/workflows/Attempts"
import * as Machines from "@envoyos/workflows/Machines"
import { reserve } from "@envoyos/workflows/Queue"
import { get, submit } from "@envoyos/workflows/Runs"
import { and, eq, inArray, sql } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Clock, Effect, Redacted, Schema } from "effect"
import { FetchHttpClient } from "effect/http"
import type { SqlError } from "effect/sql/SqlError"
import { randomBytes, randomUUID } from "node:crypto"

import { replaceOwner } from "../../src/modules/recovery/Replacement.ts"
import { providerReceiver } from "../fixtures/IntegrationProviders.ts"
import { asRequest } from "../fixtures/Request.ts"
import { configured } from "../fixtures/ServerServices.ts"
import { TestFailure } from "../fixtures/TestFailure.ts"
import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.storage, { timeout: "90 seconds" })("Restored installation", (it) => {
  it.effect("invalidates stale access and never resends a message accepted beyond the recovery point", () =>
    Effect.gen(function*() {
      const { backup, runtime } = yield* Postgres
      const storage = yield* StorageProvider.pipe(Effect.provide(runtime))
      const storageConfig = yield* StorageConfig.pipe(Effect.provide(runtime))
      const provider = yield* providerReceiver("https://api.os.localhost/integrations/google/callback")
      const account = provider.owner.owner
      const actor = { id: account, kind: "owner", fresh: true } as const
      const apps = ["alpha"]
      const now = yield* Clock.currentTimeMillis
      const call = (tx: Transaction) => ({ tx, actor, apps, origin: "local", now, traceId: randomUUID() })
      const destination = "https://relay.example.test/notify"
      const approved = configured({ WEBHOOK_DESTINATIONS: destination })

      yield* Effect.gen(function*() {
        const db = yield* Database

        yield* db.insert(owner).values({ id: account, username: "previous", passwordHash: opaqueToken() })
        yield* db.insert(credentials).values({
          subject: account,
          id: randomUUID(),
          publicKey: opaqueToken(),
          counter: 0
        })

        const guest = GuestId.make(randomUUID())
        const id = randomUUID()
        const app = InstallationId.make(randomUUID())
        const expires = now + 60_000
        yield* db.insert(installations).values({
          id: app,
          slug: "family",
          origin: "https://family.example.org",
          publisher: "test",
          digest: randomUUID(),
          grants: [],
          status: "active",
          revision: 1,
          release: {
            version: "1.0.0",
            manifestDigest: "test",
            format: 1,
            issued: 0,
            image: "test",
            apiMajor: 1,
            schema: { min: 1, max: 1 },
            features: ["postgres"],
            manifest: {
              id: "family",
              profile: "data",
              name: "Family",
              description: "Family",
              version: "1.0.0",
              format: 1,
              capabilities: { required: [], optional: [] }
            }
          }
        })
        yield* db.insert(guests).values({ id: guest })
        yield* db.insert(invitations).values({
          id,
          app,
          owner: account,
          label: "Family",
          role: "reader",
          workspace: "family",
          guestId: guest,
          redeemUntil: expires,
          expires,
          confirmed: true
        })
        yield* db.insert(workspaceGrants).values({
          id,
          installation: app,
          guest,
          issuer: account,
          workspace: "family",
          actions: ["notes.read"],
          tester: false,
          expires,
          revision: 1
        })
        const cookie = yield* db.transaction((tx) => login(actor, undefined).pipe(asRequest(call(tx))))
        const link = ShareId.make(randomUUID())
        const token = opaqueToken()

        yield* db.insert(shares).values({
          id: link,
          app: "alpha",
          resourceId: randomUUID(),
          version: sha256Base64Url("sample"),
          audience: "link",
          actions: ["preview"],
          tokenDigest: sha256Base64Url(token),
          expiresAt: now + 60000
        })

        const steps: Transact<EffectDrizzleQueryError | SqlError> = (work) =>
          db.transaction((tx) => work(() => Effect.succeed("sample")).pipe(asRequest(call(tx))))
        const redeem = redeemShare(
          steps,
          { fragment: link + "." + token }
        )

        assert.isTrue(yield* Effect.isSuccess(redeem))

        const connect = (label: string, key: string) => connectToken(provider.owner, {
          origin: provider.origin,
          key: Redacted.make(key),
          label
        })
        const work = yield* connect("Work", provider.key)
        const personal = yield* connect("Personal", provider.otherKey)
        const webhook = yield* db.transaction((tx) =>
          create({
            direction: "outgoing",
            destination,
            app: "alpha",
            events: ["settings.updated"],
            key: Redacted.make("whsec_" + randomBytes(32).toString("base64")),
            label: "Receipt"
          }).pipe(asRequest(call(tx)))
        ).pipe(Effect.provide(approved))

        const command = () => submit({
          app: "alpha",
          owner: account,
          job: "demo.echo",
          key: randomUUID(),
          input: { message: "fixture" }
        })
        const sent = yield* command()

        yield* reserve(apps)
        yield* begin(sent.id, sent.generation, "fixture", apps)

        const uncertain = yield* command()
        const absent = yield* command()
        const objectId = ObjectId.make(randomUUID())
        const image = {
          id: objectId,
          owner: account,
          app: "alpha",
          bytes: 5,
          sha256: sha256Hex("image"),
          createdAt: now
        }

        yield* storage.put("primary", objectId, new TextEncoder().encode("image"))
        yield* db.insert(blobs).values({ ...image, location: "primary", key: objectId })
        yield* db.insert(objects).values({
          ...image,
          name: "image.png",
          mediaType: "image/png",
          rootId: objectId,
          version: 1,
          blobId: objectId
        })

        const checksum = yield* submit({
          app: "alpha",
          owner: account,
          job: "image.checksum",
          key: randomUUID(),
          input: { objectId }
        })

        yield* db.insert(deliveries).values({
          endpoint: webhook.id,
          event: randomUUID(),
          body: sent.key,
          due: now,
          created: now
        })

        const received: Array<string> = []
        const send = deliver((request) => Effect.sync(() => {
          received.push(request.body.toString())
          return { status: 202, retryAfter: undefined }
        }), apps).pipe(Effect.provide(approved))

        // Rolling back the database leaves the independent provider's receipt intact.
        const aborted = new TestFailure({ reason: "restore" })
        const rollback = yield* Effect.flip(db.transaction((tx) => Effect.gen(function*() {
          yield* send
          yield* finish(sent.id, sent.generation, { kind: "complete", output: {} }, apps)
          yield* tx.update(shares).set({ revokedAt: now }).where(eq(shares.id, link))
          yield* disconnect(provider.owner, personal.id)

          return yield* aborted
        })))

        assert.strictEqual(rollback, aborted)
        assert.deepStrictEqual(received, [sent.key])
        assert.strictEqual((yield* get(sent.id)).status, "running")
        assert.isTrue(yield* Effect.isSuccess(redeem))
        yield* quarantine().pipe(expectFailure({ _tag: "QuarantineError", reason: "NotIsolated" }))

        yield* admit(false)
        yield* admit(true).pipe(expectFailure({ _tag: "RecoveryError", reason: "Isolation" }))

        yield* db.execute(sql`set workspace.restored_from = 'prior-restore'`)
        yield* admit(false).pipe(expectFailure({ _tag: "RecoveryError", reason: "Isolation" }))

        yield* db.execute(sql`set workspace.isolated_restore = 'on'`)
        yield* db.insert(isolation).values({ id: "installation", phase: "sealed", point: randomUUID(), changed: now })

        yield* admit(false).pipe(expectFailure({ _tag: "RecoveryError", reason: "Isolation" }))
        yield* admit(true).pipe(expectFailure({ _tag: "RecoveryError", reason: "Isolation" }))

        const access = { app: "alpha", owner: account, principal: account, check: () => Effect.void }
        const transfer = yield* Uploads.start(access, {
          key: randomUUID(),
          name: "pending.bin",
          mediaType: "application/octet-stream",
          bytes: 6 * 1024 ** 2,
          sha256: sha256Hex("pending")
        })
        yield* db.update(uploads).set({ providerId: "original-bucket" }).where(eq(uploads.id, transfer.id))

        // Every vault service stays suspended until the owner reviews the restore, and so does an app's own key.
        const stored = [...VaultService.literals, "alpha"]
        yield* db.insert(vault).values(stored.map((service) => ({
          id: randomUUID(),
          owner: account,
          service,
          purpose: service === "alpha" ? "integration" : randomUUID(),
          version: "v1",
          ciphertext: opaqueToken()
        })))

        const result = yield* quarantine()

        assert.deepStrictEqual(
          yield* db.select({ service: vault.service }).from(vault).where(
            and(eq(vault.owner, account), inArray(vault.service, stored), eq(vault.suspended, false))
          ),
          []
        )
        const resumed = yield* Uploads.status(access, transfer.id)

        assert.deepStrictEqual(resumed.received, [])
        assert.strictEqual(resumed.state, "pending")

        const part = yield* Uploads.sign(access, transfer.id, 1)
        const uploadId = new URL(part.url).searchParams.get("uploadId")

        assert.isString(uploadId)
        assert.notStrictEqual(uploadId, "original-bucket")

        assert.deepStrictEqual(yield* quarantine(), result)
        assert.isUndefined(yield* db.transaction((tx) => resolve(cookie).pipe(asRequest(call(tx)))))
        assert.isTrue((yield* db.select().from(workspaceGrants).where(eq(workspaceGrants.id, id)))[0]?.revoked)
        assert.isTrue((yield* db.select().from(guests).where(eq(guests.id, guest)))[0]?.disabled)
        yield* redeem.pipe(expectFailure({ _tag: "Missing" }))
        yield* reviewConnection(work.id).pipe(expectFailure({ _tag: "QuarantineError", reason: "WrongPhase" }))
        assert.isFalse((yield* inspect()).ownerEnrolled)

        const [quarantined] = yield* db.select().from(owner)
        assert.isNull(quarantined.passwordHash)
        assert.isNull(quarantined.username)
        const secret = Redacted.value(yield* issueBootstrap())
        yield* db.update(isolation).set({ phase: "restored" })

        yield* admit(true)
        yield* admit(false).pipe(expectFailure({ _tag: "RecoveryError", reason: "Isolation" }))
        yield* release(result.point, 4).pipe(expectFailure({ _tag: "RecoveryError", reason: "Review" }))

        const restore = { mode: "restore", username: "restored", password: opaqueToken(), secret }
        const enroll = (input: unknown) =>
          provePassword(input).pipe(
            Effect.flatMap((proof) => db.transaction((tx) => applyPassword(proof).pipe(asRequest(call(tx)))))
          )
        yield* enroll({ ...restore, secret: opaqueToken() }).pipe(expectFailure({ _tag: "Unauthorized" }))
        yield* enroll({ ...restore, mode: "setup", workspaceName: "New" }).pipe(expectFailure({ _tag: "Unauthorized" }))
        yield* enroll(restore)
        yield* enroll(restore).pipe(expectFailure({ _tag: "Unauthorized" }))
        const report = yield* inspect()
        assert.isTrue(report.ownerEnrolled)

        assert.strictEqual(report.counts.accounts, 2)
        assert.strictEqual(report.counts.workflows, 4)
        assert.strictEqual(report.counts.webhooks, 1)
        assert.notInclude(JSON.stringify(report), provider.key)

        yield* reviewConnection(work.id)
        yield* discoverTargets(provider.owner, work.id, "project")

        yield* discoverTargets(provider.owner, personal.id, "project").pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Denied" })
        )

        const held = yield* get(uncertain.id)

        yield* signal(held.id, account, held.generation, "absent").pipe(
          expectFailure({ _tag: "JobError", reason: "Conflict" })
        )
        yield* reconcile(sent.id, held.key, "accepted", "other receipt").pipe(
          expectFailure({ _tag: "QuarantineError", reason: "Conflict" })
        )

        const receipt = randomUUID()
        const confirm = reconcile(sent.id, received[0], "accepted", receipt)
        const decision = yield* confirm

        assert.strictEqual(decision.status, "completed")
        assert.deepStrictEqual(yield* confirm, decision)
        yield* reconcile(sent.id, sent.key, "absent", receipt).pipe(
          expectFailure({ _tag: "QuarantineError", reason: "Conflict" })
        )

        yield* finish(sent.id, sent.generation, { kind: "uncertain" }, apps)
        yield* reconcile(absent.id, absent.key, "absent", randomUUID())
        yield* reconcile(checksum.id, checksum.key, "absent", randomUUID())
        yield* send

        assert.deepStrictEqual(received, [sent.key])
        assert.deepStrictEqual((yield* reserve(apps)).map((row) => row.id), [absent.id])
        assert.strictEqual((yield* get(checksum.id)).status, "waiting_capacity")
        const pair = yield* db.transaction((tx) =>
          deviceAccess("pair", { app: "alpha", kind: "worker", label: "Restored", actions: ["execute"] }).pipe(
            asRequest(call(tx))
          )
        ).pipe(
          Effect.flatMap(
            Schema.decodeUnknownEffect(Schema.Struct({ id: DeviceId, code: Schema.String, poll: Schema.String }))
          )
        )
        yield* db.transaction((tx) => deviceAccess("approve", pair).pipe(asRequest(call(tx))))
        const worker = yield* db.transaction((tx) => deviceAccess("poll", pair).pipe(asRequest(call(tx)))).pipe(
          Effect.flatMap(Schema.decodeUnknownEffect(Schema.Struct({ token: Schema.String })))
        )
        yield* db.transaction((tx) => Machines.configure(pair.id, ["image.checksum"], 1).pipe(asRequest(call(tx))))
        yield* db.transaction((tx) => Machines.heartbeat(worker.token, 1).pipe(asRequest(call(tx))))
        const lease = yield* db.transaction((tx) => Machines.claim(worker.token).pipe(asRequest(call(tx))))
        assert.equal(lease?.run, checksum.id)
        assert.strictEqual((yield* get(sent.id)).status, "completed")
        assert.strictEqual((yield* get(uncertain.id)).status, "reconciling")

        yield* release(result.point, (yield* inspect()).counts.workflows)
        const snapshot = sha256Hex(opaqueToken())
        const replacement = Redacted.make({ snapshot, username: "newowner", password: opaqueToken() })
        yield* replaceOwner(replacement).pipe(expectFailure({ _tag: "ReplacementError", reason: "WrongCluster" }))
        yield* db.execute(sql`select set_config('workspace.restored_from', ${snapshot}, false)`)
        yield* replaceOwner(replacement)
        yield* enroll({ mode: "login", username: restore.username, password: restore.password }).pipe(
          expectFailure({ _tag: "Unauthorized" })
        )
        yield* replaceOwner(replacement)
        yield* replaceOwner(Redacted.make({ ...Redacted.value(replacement), password: opaqueToken() })).pipe(
          expectFailure({ _tag: "Unauthorized" })
        )
      }).pipe(
        Effect.provideService(StorageProvider, storage),
        Effect.provideService(StorageConfig, storageConfig),
        Effect.provide([backup, provider.services])
      )
    }).pipe(Effect.provide(FetchHttpClient.layer)))
})
