import { assert, layer } from "@effect/vitest"
import { decide, guestGrant } from "@envoyos/applications/Access"
import { execute } from "@envoyos/applications/Deployment"
import { change, inventory, listActive, requireCredential } from "@envoyos/applications/Registry"
import { signingBytes } from "@envoyos/applications/Release"
import { history, installations } from "@envoyos/applications/Schema"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { CurrentTransaction, Database } from "@envoyos/database/Database"
import { invitationAccess, invite } from "@envoyos/identity/access/Invitations"
import { guests, invitations, workspaceGrants } from "@envoyos/identity/access/Schema"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { owner as ownerTable } from "@envoyos/identity/passkeys/Schema"
import { events, families, sessions as appSessions } from "@envoyos/identity/Schema"
import { invite as emailInvite, verifyInvite } from "@envoyos/notifications/Invitations"
import { GuestId, InstallationId, ObjectId, OwnerId, type PrincipalId } from "@envoyos/sdk/Identifiers"
import { lookup, retireStorage } from "@envoyos/storage/Objects"
import { blobs, nativeObjects, objects, uploads } from "@envoyos/storage/uploads/Schema"
import { expectFailure } from "@envoyos/testing/Failures"
import { pendingWork } from "@envoyos/workflows/Runs"
import { schedules } from "@envoyos/workflows/scheduling/Schema"
import { type Run, runs } from "@envoyos/workflows/Schema"
import { and, eq, inArray } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { generateKeyPairSync, randomUUID, sign } from "node:crypto"

import { setup } from "../../src/modules/agents/Http.ts"
import { homeApps } from "../../src/modules/system/Dashboard.ts"
import { serviceUsage } from "../../src/modules/workspace/ServiceUsage.ts"
import { changeQuota, changeSchedule, workloads } from "../../src/modules/workspace/Workloads.ts"
import { installedContext } from "../fixtures/Installation.ts"
import { asMigrator } from "../fixtures/Migrator.ts"
import { receiver } from "../fixtures/NotificationReceiver.ts"
import { asRequest, inRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"
import { exerciseConfiguration } from "./HostConfiguration.ts"
import { exerciseSession } from "./InstalledSession.ts"
import { exerciseOwnerFailures } from "./OwnerFailures.ts"
import { exerciseReleaseFreshness } from "./ReleaseChanges.ts"

const desktop = {
  shortcuts: [{ id: "entries", name: "Entries", path: "/entries?sort=new#recent" }],
  commands: [{ id: "new", name: "New entry", path: "/new" }],
  widgets: [
    { id: "drafts", name: "Drafts", path: "/drafts", text: "Resume writing" },
    { id: "version", name: "Release", path: "/about", kind: "metric", value: "1.0", caption: "Stable" },
    { id: "size", name: "Download size", path: "/about", kind: "trend", value: "14 MB", points: [20, 23, 14] },
    { id: "formats", name: "Formats", path: "/import", kind: "list", rows: [{ label: "Text", value: "Markdown" }] },
    {
      id: "create",
      name: "Create",
      path: "/new",
      kind: "shortcuts",
      links: [{ id: "note", name: "Note", path: "/new?type=note" }]
    }
  ]
} as const

function publisher(slug: string, background = false) {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519")
  return (version: string, utility = false) => {
    const manifest = utility ?
      {
        format: 1,
        id: slug,
        profile: "static",
        name: slug,
        description: "Test utility",
        version,
        surfaces: ["web"],
        capabilities: { required: [], optional: [] }
      } :
      {
        format: 1,
        id: slug,
        profile: "data",
        name: slug,
        description: "Test application",
        version,
        surfaces: ["web", "api"],
        desktop,
        dashboard: [{ name: "Entry reads", display: "counter", metric: "traces", operation: "read" }],
        resources: [{ name: "entry", label: "Entry" }],
        connections: [{
          slot: "inbox",
          provider: "google",
          kind: "account",
          purpose: "Read unread messages and prepare drafts for review",
          required: true,
          multiple: false,
          scope: "user",
          operations: ["google.gmail.messages.list", "google.gmail.messages.get"],
          optionalOperations: ["google.gmail.drafts.create"]
        }],
        agents: [{ name: "assistant", description: "Draft a summary", instructions: "Summarize the task" }],
        notifications: ["review"],
        intelligence: [{
          role: "summary",
          title: "Summarize",
          modes: ["text", "structured"],
          streaming: true,
          tools: false
        }],
        capabilities: {
          required: ["entries.read"],
          optional: [
            "services.background",
            "entries.write",
            "search.index",
            "intelligence.use",
            "connections.list",
            "connections.execute",
            "notifications.send",
            "agents.run",
            "sharing.documents"
          ]
        },
        database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true },
        access: { actions: ["entries.read", "entries.write"], tester: true }
      }
    const descriptor = JSON.stringify({
      manifest,
      manifestDigest: sha256Hex(JSON.stringify(manifest)),
      image: "ghcr.io/demo/" + slug + "@sha256:" + "a".repeat(64),
      apiMajor: 1,
      schema: { min: 1, max: 1 },
      features: utility ? ["http"] : ["http", "postgres", "sessions"],
      version
    })
    return {
      signed: {
        descriptor,
        publicKey: publicKey.export({ type: "spki", format: "der" }).toString("base64url"),
        signature: sign(null, signingBytes(descriptor), privateKey).toString("base64url")
      },
      origin: "https://" + slug + ".os.localhost",
      grants: utility ? [] : [
        "entries.read",
        "search.index",
        "intelligence.use",
        "connections.list",
        "connections.execute",
        "notifications.send",
        "agents.run",
        "sharing.documents",
        ...(background ? ["services.background"] : [])
      ]
    }
  }
}
const approval = Schema.decodeUnknownEffect(
  Schema.Struct({ id: InstallationId, publisher: Schema.String, hash: Schema.String })
)
const operationId = Schema.decodeUnknownEffect(Schema.Struct({ operation: Schema.String }))
const secret = Schema.decodeUnknownEffect(Schema.Struct({ credential: Schema.String }))

layer(Postgres.layer, { timeout: "90 seconds" })("Application deployment", (it) => {
  it.effect("keeps host secrets out of owner responses and audit rows and rejects revoked sessions", () =>
    exerciseConfiguration)

  it.effect("requires a fresh sign-in to change the release but not to cancel one", () => exerciseReleaseFreshness)

  it.effect("answers an unknown application as missing and asks a stale owner to sign in again", () =>
    exerciseOwnerFailures)

  it.effect("isolates releases and preserves the running version through a failed update", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      // The case reads the whole catalog and enrolls its own owner, so it starts without the apps and the owner other
      // cases left.
      yield* asMigrator(Effect.gen(function*() {
        const db = yield* Database

        yield* db.delete(installations)
        yield* db.delete(ownerTable)
      }))
      yield* Effect.gen(function*() {
        const db = yield* Database
        const actor = { id: OwnerId.make(randomUUID()), kind: "owner", fresh: true } as const
        const transaction = <A, E, R>(work: Effect.Effect<A, E, R>) =>
          db.transaction((tx) => inRequest(tx, actor)(work))
        const at = (now: number) => Effect.updateService(RequestContext, (request) => ({ ...request, now }))
        const anonymous = Effect.provideService(CurrentActor, undefined)
        let cleanupPending = false
        const run = (body: unknown) =>
          transaction(execute("os.localhost", body, () => Effect.succeed(cleanupPending), retireStorage, pendingWork))
        const install = Effect.fnUntraced(function*(release: ReturnType<ReturnType<typeof publisher>>) {
          const plan = yield* run({ action: "plan", ...release }).pipe(Effect.flatMap(approval))
          const apply = { ...release, ...plan, action: "apply", credential: randomUUID() }
          yield* run({ ...apply, grants: ["entries.read", "entries.write"] }).pipe(expectFailure({ _tag: "Conflict" }))
          const { operation } = yield* run(apply).pipe(Effect.flatMap(operationId))
          assert.deepStrictEqual(yield* run(apply).pipe(Effect.flatMap(operationId)), { operation })
          yield* run({ action: "activate", operation }).pipe(expectFailure({ _tag: "Conflict" }))
          const enroll = { action: "enroll", id: plan.id, token: apply.credential }
          const { credential } = yield* run(enroll).pipe(Effect.flatMap(secret))
          yield* run(enroll).pipe(expectFailure({ _tag: "Conflict" }))
          for (const step of [1, 2, 3]) yield* run({ action: "progress", operation, step })
          yield* run({ action: "activate", operation })
          yield* run(apply).pipe(expectFailure({ _tag: "Conflict" }))
          return { id: plan.id, credential, apply }
        })
        const utility = publisher("utility")
        const tool = utility("1.0.0", true)
        const cancel = Effect.fnUntraced(function*() {
          const plan = yield* run({ action: "plan", ...tool }).pipe(Effect.flatMap(approval))
          const request = { ...tool, ...plan, action: "apply", credential: randomUUID() }
          const { operation } = yield* run(request).pipe(Effect.flatMap(operationId))

          yield* run({ action: "fail", operation })
          return plan.id
        })
        const abandoned = yield* cancel()
        assert.deepStrictEqual(yield* run({ action: "list" }), [])

        const { id, hash, publisher: fingerprint } = yield* run({ action: "plan", ...tool }).pipe(
          Effect.flatMap(approval)
        )
        assert.notStrictEqual(id, abandoned)
        const token = randomUUID()
        const { operation: staticOperation } = yield* run({
          action: "apply",
          ...tool,
          id,
          hash,
          publisher: fingerprint,
          credential: token
        })
          .pipe(Effect.flatMap(operationId))
        yield* run({ action: "enroll", id, token }).pipe(expectFailure({ _tag: "Invalid" }))
        for (const step of [1, 2, 3]) yield* run({ action: "progress", operation: staticOperation, step })
        yield* run({ action: "activate", operation: staticOperation })

        assert.deepStrictEqual((yield* transaction(homeApps())).map((app) => app.origin), [tool.origin])
        yield* transaction(requireCredential(id, token)).pipe(expectFailure({ _tag: "Unauthorized" }))
        yield* run({ action: "plan", ...utility("2.0.0") }).pipe(expectFailure({ _tag: "Conflict" }))
        yield* run({ action: "disable", slug: "utility", revision: 1 })
        assert.deepStrictEqual(yield* transaction(homeApps()), [])
        yield* run({ action: "enable", slug: "utility", revision: 2 })
        yield* run({ action: "disable", slug: "utility", revision: 3 })
        yield* run({ action: "remove", slug: "utility", revision: 4 })
        assert.strictEqual(yield* cancel(), id)
        yield* run({ action: "purge", id, slug: "utility", revision: 5 })

        const journal = publisher("journal", true)
        const release = journal("1.0.0")
        yield* run({ action: "plan", ...release, origin: "https://api.os.localhost" }).pipe(
          expectFailure({ _tag: "Invalid" })
        )
        yield* run({ action: "plan", ...release, grants: [] }).pipe(expectFailure({ _tag: "Invalid" }))
        yield* run({
          action: "plan",
          ...release,
          signed: { ...release.signed, descriptor: release.signed.descriptor + " " }
        }).pipe(expectFailure({ _tag: "ReleaseError", reason: "Signature" }))
        const first = yield* install(release)
        const tasks = publisher("tasks")
        const second = yield* install(tasks("1.0.0"))

        const queuedRun = (app: string, status: Run["status"], due: number) => ({
          app,
          job: "demo.echo",
          principal: actor.id,
          key: randomUUID(),
          digest: "digest",
          input: {},
          status,
          created: 1000,
          updated: 1000,
          deadline: 900000,
          due
        })
        const seeded = yield* db.insert(runs).values([
          queuedRun(first.id, "running", 5000),
          queuedRun(second.id, "queued", 9000),
          queuedRun(second.id, "retrying", 7000),
          queuedRun(second.id, "completed", 1000)
        ]).returning({ id: runs.id })
        const listed = yield* run({ action: "list" }).pipe(
          Effect.flatMap(Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({
            id: Schema.String,
            work: Schema.Struct({ busy: Schema.Boolean, wakeAt: Schema.NullOr(Schema.Number) })
          }))))
        )
        assert.deepStrictEqual(
          listed.map(({ id, work }) => [id, work]).sort(),
          [
            [first.id, { busy: true, wakeAt: null }],
            [second.id, { busy: false, wakeAt: 7000 }]
          ].sort()
        )
        yield* db.delete(runs).where(inArray(runs.id, seeded.map((row) => row.id)))
        yield* transaction(requireCredential(first.id, second.credential)).pipe(
          expectFailure({ _tag: "Unauthorized" })
        )
        yield* run({ action: "health", slug: "tasks", healthy: false, revision: 1 })
        assert.deepStrictEqual(yield* transaction(homeApps()), [{
          id: "journal",
          name: "journal",
          host: "journal.os.localhost",
          origin: "https://journal.os.localhost",
          desktop
        }])
        yield* transaction(requireCredential(second.id, second.credential)).pipe(
          expectFailure({ _tag: "Unauthorized" })
        )
        yield* run({ action: "health", slug: "tasks", healthy: true, revision: 1 })
        const recovered = yield* transaction(requireCredential(second.id, second.credential))
        assert.strictEqual(recovered.revision, 1)
        const update = journal("1.1.0")
        const plan = yield* run({ action: "plan", ...update }).pipe(Effect.flatMap(approval))
        const { operation } = yield* run({ action: "apply", ...update, ...plan, credential: randomUUID() }).pipe(
          Effect.flatMap(operationId)
        )
        yield* run({ action: "fail", operation })
        const read = { operation: "entries.read", resource: "entry" }
        const lastUsed = Effect.map(transaction(inventory()), (rows) => rows.find((r) => r.id === first.id)?.lastUsed)
        yield* transaction(Effect.gen(function*() {
          const row = yield* requireCredential(first.id, first.credential)
          assert.strictEqual(row.release.version, "1.0.0")
          assert.strictEqual((yield* decide(row, read)).decision, "allow")
          assert.strictEqual((yield* decide(row, read).pipe(at(61234))).decision, "allow")
          assert.strictEqual(
            (yield* decide(row, { operation: "entries.write", resource: "entry" })).decision,
            "deny"
          )
        }))
        assert.strictEqual(yield* lastUsed, 1234)

        // Allowed decisions leave no evidence rows, so only the denial is recorded.
        const recorded = yield* db.select({ outcome: history.outcome }).from(history).where(
          and(eq(history.installation, first.id), eq(history.action, "access"))
        )
        const audited = yield* db.select({ decision: events.decision }).from(events).where(
          and(eq(events.target, first.id), eq(events.action, "installation.access"))
        )
        assert.deepStrictEqual(recorded, [{ outcome: "deny" }])
        assert.deepStrictEqual(audited, [{ decision: "deny" }])

        yield* transaction(Effect.flatMap(
          requireCredential(first.id, first.credential),
          (row) => decide(row, read).pipe(at(61235))
        ))
        assert.strictEqual(yield* lastUsed, 61235)
        const rows = yield* transaction(inventory())
        assert.deepStrictEqual(rows.find((r) => r.id === first.id)?.dashboard, [
          { name: "Entry reads", display: "counter", metric: "traces", operation: "read" }
        ])
        const options = yield* transaction(setup())
        assert.deepStrictEqual(options.find((item) => item.id === first.id)?.templates, [
          { name: "assistant", description: "Draft a summary", instructions: "Summarize the task" }
        ])
        yield* transaction(setup().pipe(anonymous)).pipe(expectFailure({ _tag: "Unauthorized" }))

        const sessions = yield* exerciseSession(db, first, second)
        assert.isFalse(JSON.stringify(rows).includes(first.credential))
        yield* run({ action: "lock", slug: "journal", name: "Private", revision: 1 })
        yield* transaction(change(first.id, { action: "reset", revision: 2 })).pipe(
          expectFailure({ _tag: "Forbidden" })
        )
        yield* run({ action: "disable", slug: "journal", revision: 1 }).pipe(expectFailure({ _tag: "Conflict" }))
        yield* run({ action: "disable", slug: "journal", revision: 2 })
        yield* transaction(requireCredential(first.id, first.credential)).pipe(
          expectFailure({ _tag: "Unauthorized" })
        )
        assert.deepStrictEqual((yield* transaction(listActive())).map((r) => r.id), [second.id])
        yield* sessions.disabled
        yield* run({ action: "enable", slug: "journal", revision: 3 })
        assert.strictEqual(
          (yield* transaction(requireCredential(first.id, first.credential))).revision,
          4
        )
        yield* sessions.reenabled
        const moved = yield* install({ ...tasks("1.1.0"), origin: "https://todo.os.localhost" })
        assert.strictEqual(moved.id, second.id)
        yield* transaction(requireCredential(second.id, second.credential)).pipe(
          expectFailure({ _tag: "Unauthorized" })
        )
        const before = yield* serviceUsage(false)
        assert.deepStrictEqual(before.dependents("Models"), ["journal", "tasks"])
        assert.deepStrictEqual(before.dependents("Object storage"), [])
        const edited = yield* transaction(
          change(moved.id, { action: "grants", revision: 2, grants: ["entries.read", "entries.write"] })
        )
        assert.deepStrictEqual((yield* transaction(setup())).map((item) => item.id), [first.id])
        const after = yield* serviceUsage(false)
        assert.deepStrictEqual(after.dependents("Models"), ["journal"])
        assert.deepStrictEqual(after.dependents("Inbox"), ["journal"])
        assert.strictEqual(edited.origin, "https://todo.os.localhost")
        const decision = yield* transaction(decide(edited, { operation: "entries.write", resource: "entry" }, true))
        assert.strictEqual(decision.decision, "allow")
        assert.isNull((yield* transaction(inventory())).find((r) => r.id === moved.id)?.lastUsed)

        yield* transaction(Effect.gen(function*() {
          const visitor = { kind: "guest" as const, id: GuestId.make(randomUUID()), fresh: true }
          const owner = Effect.updateService(RequestContext, (request) => ({ ...request, installed: [edited] }))
          const guest = <A, E, R>(self: Effect.Effect<A, E, R>) =>
            self.pipe(owner, Effect.provideService(CurrentActor, visitor))
          const read = { operation: "entries.read", resource: "entry" }
          const write = { operation: "entries.write", resource: "entry" }
          const input = {
            app: "tasks",
            role: "contributor",
            days: 0,
            workspace: "family",
            actions: [read.operation, write.operation],
            redeemHours: 1,
            label: "Guest"
          }
          const issue = Effect.fnUntraced(function*(role: string, days: number) {
            const issued = yield* invite({ ...input, role, days }).pipe(owner)
            yield* invitationAccess("claim", { invitation: issued.invitation }).pipe(guest)
            yield* invitationAccess("confirm", { id: issued.id, guestId: randomUUID() }).pipe(owner).pipe(
              expectFailure({ _tag: "Invalid" })
            )
            yield* invitationAccess("confirm", { id: issued.id, guestId: visitor.id }).pipe(owner)
            return issued
          })
          yield* invite({ ...input, role: "tester" }).pipe(owner).pipe(expectFailure({ _tag: "Invalid" }))
          yield* invite({ ...input, role: "reader" }).pipe(owner).pipe(expectFailure({ _tag: "Invalid" }))
          yield* invite({ ...input, actions: [read.operation, "intelligence.use"] }).pipe(owner).pipe(
            expectFailure({ _tag: "Invalid" })
          )
          yield* invite({ ...input, workspace: "test-private" }).pipe(owner).pipe(expectFailure({ _tag: "Invalid" }))
          const shared = yield* issue("contributor", 0)
          assert.strictEqual((yield* decide(edited, write).pipe(guest)).decision, "allow")
          const change = { id: shared.id, actions: [read.operation], revision: 1 }
          yield* invitationAccess("narrow", change).pipe(owner)
          yield* invitationAccess("narrow", change).pipe(owner).pipe(expectFailure({ _tag: "Conflict" }))
          assert.strictEqual((yield* decide(edited, write).pipe(guest)).decision, "deny")
          assert.strictEqual((yield* decide(edited, read).pipe(guest)).decision, "allow")
          yield* invitationAccess("cancel", { id: shared.id }).pipe(owner)
          assert.strictEqual((yield* decide(edited, read).pipe(guest)).decision, "deny")

          const temporary = yield* issue("tester", 7)
          const sandbox = yield* guestGrant(edited).pipe(guest)
          assert.strictEqual(sandbox?.workspace, "test-" + temporary.id)
          assert.strictEqual((yield* decide(edited, write).pipe(guest)).decision, "allow")
          assert.strictEqual((yield* decide(edited, read).pipe(at(temporary.expires), guest)).decision, "deny")
          yield* invitationAccess("disable", { guestId: visitor.id }).pipe(owner)
          assert.isUndefined(yield* guestGrant(edited).pipe(guest))
        }))

        yield* Effect.gen(function*() {
          const { mail, services } = yield* receiver
          const installed = <A, E, R>(work: Effect.Effect<A, E, R>) =>
            db.transaction((tx) => inRequest(tx, actor, { installed: [edited] })(work))
          // The vault key lives in the layer, so one build must serve the invite and both verifications.
          const verified = yield* Effect.gen(function*() {
            yield* installed(emailInvite({
              email: "guest@example.com",
              app: "tasks",
              role: "contributor",
              days: 0,
              workspace: "family",
              actions: ["entries.read"],
              redeemHours: 1,
              label: "Mailed guest"
            })).pipe(Effect.flatten)
            const link = mail[0]?.match(/#invite=([\w-]{43})/)?.[1] ?? ""
            yield* installed(verifyInvite({ link }).pipe(anonymous)).pipe(Effect.flatten)
            const code = mail[1]?.match(/\b[0-9]{8}\b/)?.[0] ?? ""
            return yield* installed(verifyInvite({ link, code }).pipe(anonymous)).pipe(
              Effect.flatten
            )
          }).pipe(Effect.provide(services))
          assert.isTrue("verified" in verified && verified.verified)
          assert.isString("invitation" in verified ? verified.invitation : undefined)
        }).pipe(Effect.scoped)

        const file = Effect.fnUntraced(function*(app: string, owner: PrincipalId) {
          const id = ObjectId.make(randomUUID())
          const contents = { app, owner, bytes: 10, sha256: sha256Hex("test"), createdAt: 1 }
          const metadata = { ...contents, name: "note.txt", mediaType: "text/plain" }

          yield* db.insert(blobs).values({ ...contents, id, location: "local", key: randomUUID() })
          yield* db.insert(objects).values({ ...metadata, id, rootId: id, version: 1, blobId: id })

          return transaction(Effect.gen(function*() {
            const tx = yield* CurrentTransaction
            const { now } = yield* RequestContext
            return yield* lookup(tx, { app, owner }, id, now)
          }))
        })

        const retained = yield* file(first.id, actor.id)
        const peer = yield* file(second.id, actor.id)
        const guest = GuestId.make(randomUUID())
        const guestFile = yield* file(first.id, guest)
        const transfer = randomUUID()

        yield* db.insert(nativeObjects).values([
          { app: first.id, owner: guest, key: "notes/1", bytes: 4, reservedAt: 0 },
          { app: second.id, owner: actor.id, key: "notes/1", bytes: 4, reservedAt: 0 }
        ])

        yield* db.insert(uploads).values({
          id: transfer,
          app: first.id,
          owner: actor.id,
          principal: actor.id,
          name: "draft.txt",
          bytes: 5,
          sha256: sha256Hex("draft"),
          mediaType: "text/plain",
          objectId: ObjectId.make(randomUUID()),
          keyDigest: randomUUID(),
          requestDigest: randomUUID(),
          temporary: false,
          location: "local",
          key: randomUUID(),
          partSize: 5,
          createdAt: 1,
          expiresAt: 5000,
          state: "pending"
        })

        const guestId = GuestId.make(randomUUID())
        const invitation = randomUUID()
        const guestFamily = randomUUID()
        const guestSession = randomUUID()

        yield* db.insert(guests).values({ id: guestId })
        yield* db.insert(invitations).values({
          id: invitation,
          owner: actor.id,
          label: "Reader",
          app: first.id,
          role: "reader",
          workspace: "family",
          guestId,
          redeemUntil: 5000,
          expires: 5000
        })
        yield* db.insert(workspaceGrants).values({
          id: invitation,
          issuer: actor.id,
          guest: guestId,
          installation: first.id,
          workspace: "demo",
          actions: ["entries.read"],
          tester: false,
          expires: 5000,
          revision: 1
        })
        yield* db.insert(families).values({
          id: guestFamily,
          digest: randomUUID(),
          subject: randomUUID(),
          kind: "guest",
          verified: 1,
          expires: 5000
        })
        yield* db.insert(appSessions).values({
          digest: guestSession,
          family: guestFamily,
          host: "journal.os.localhost",
          app: first.id,
          workspaceGrant: invitation
        })

        yield* run({ action: "disable", slug: "journal", revision: 4 })
        yield* run({ action: "remove", slug: "journal", revision: 5 })
        const restored = yield* install(release)

        assert.isDefined(yield* retained)
        assert.strictEqual(restored.id, first.id)
        assert.notStrictEqual(restored.credential, first.credential)

        yield* run({ action: "disable", slug: "journal", revision: 7 })
        yield* run({ action: "remove", slug: "journal", revision: 8 })
        cleanupPending = true
        assert.containsSubset(yield* run({ action: "doctor", slug: "journal" }), { cleanupPending: true })
        yield* run({ action: "purge", id: first.id, slug: "journal", revision: 9 }).pipe(
          expectFailure({ _tag: "Conflict" })
        )
        cleanupPending = false
        yield* run({ action: "purge", id: second.id, slug: "journal", revision: 9 }).pipe(
          expectFailure({ _tag: "Conflict" })
        )
        assert.isDefined(yield* retained)

        yield* run({ action: "purge", id: first.id, slug: "journal", revision: 9 })
        const [upload] = yield* db.select().from(uploads).where(eq(uploads.id, transfer))
        const retired = yield* db.select({ owner: blobs.owner }).from(blobs).where(eq(blobs.deletedAt, 1234))
        const native = yield* db.select({ app: nativeObjects.app }).from(nativeObjects)

        assert.isUndefined(yield* retained)
        assert.isUndefined(yield* guestFile)
        assert.isDefined(yield* peer)
        assert.sameMembers(retired.map(({ owner }) => owner), [actor.id, guest])
        assert.deepStrictEqual(native, [{ app: second.id }])
        assert.strictEqual(upload.state, "aborted")
        assert.deepStrictEqual(
          yield* db.select({ id: workspaceGrants.id }).from(workspaceGrants).where(
            eq(workspaceGrants.installation, first.id)
          ),
          []
        )
        assert.deepStrictEqual(
          yield* db.select({ digest: appSessions.digest }).from(appSessions).where(
            eq(appSessions.digest, guestSession)
          ),
          []
        )

        yield* run(first.apply).pipe(expectFailure({ _tag: "Conflict" }))
        assert.notStrictEqual((yield* install(release)).id, first.id)
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("workload controls work for an installed app with fixtures off", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const { db, actor, installation, request } = yield* installedContext
        const schedule = randomUUID()
        yield* db.insert(schedules).values({
          id: schedule,
          owner: actor.id,
          app: installation.id,
          job: "entries.digest",
          input: {},
          rule: { kind: "cron", expression: "0 3 * * *", timezone: "UTC" },
          misfire: "skip",
          catchUpLimit: 1,
          allowOverlap: false,
          nextAt: 86_400_000
        })
        const transaction = <A, E, R>(work: Effect.Effect<A, E, R>) =>
          db.transaction((tx) => asRequest({ ...request, tx })(work))

        const controls = transaction(workloads()).pipe(
          Effect.map((rows) => rows.find((row) => row.app === installation.id))
        )

        const listed = yield* controls
        assert.isDefined(listed)
        assert.deepStrictEqual(listed.schedules, [{
          id: schedule,
          name: "entries.digest",
          revision: 1,
          paused: false,
          nextRun: 86_400_000
        }])

        const paused = yield* transaction(
          changeSchedule({ app: installation.id, id: schedule, revision: 1, paused: true })
        )
        assert.deepStrictEqual(paused, { app: installation.id, id: schedule, revision: 2, paused: true })
        assert.include((yield* controls)?.schedules[0], { paused: true, revision: 2 })

        const limit = yield* transaction(
          changeQuota({ app: installation.id, previous: listed.storage.limit, limit: 1_000 })
        )
        assert.strictEqual(limit.limit, 1_000)
      }).pipe(Effect.provide(runtime))
    }))
})
