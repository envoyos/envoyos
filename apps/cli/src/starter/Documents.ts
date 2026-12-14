/**
 * Journal data, attachments and portable archives.
 * @stability unstable
 * @since 0.0.1
 */

/** @internal */
export const documentFiles = {
  "server/Journal.ts": `import { InstalledSession } from "@envoyos/runtime/Installed"
import { publish } from "@envoyos/runtime/Events"
import { observe } from "@envoyos/runtime/Telemetry"
import { project } from "@envoyos/runtime/Search"
import * as Sync from "@envoyos/runtime/Sync"
import { type Mutation, SyncRejected } from "@envoyos/sdk/Sync"
import { Effect, Option, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { randomUUID } from "node:crypto"
import { Body, type Entry, StorageUnavailable } from "../shared/Api.ts"

export const identity = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient
  const session = yield* Effect.serviceOption(InstalledSession)
  const [row] = yield* sql<{ id: string; server_device: string }>\`SELECT * FROM journal_identity\`
  return {
    installation: Option.isSome(session) ? session.value.installation : row.id,
    principal: Option.isSome(session) ? session.value.actor.id : "local",
    server: row.server_device
  }
})

export const entries = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient
  return yield* sql<Entry>\`SELECT * FROM entries ORDER BY "updatedAt" DESC,id\`
})

export const push = Effect.fn("Journal.push")(function*(principal: string, edit: typeof Mutation.Type) {
  const sql = yield* SqlClient.SqlClient
  if (edit.value === null) return yield* Sync.push("entry", principal, edit)
  const value = yield* Schema.decodeUnknownEffect(Body)(edit.value, { onExcessProperty: "error" }).pipe(
    Effect.mapError(() => new SyncRejected({ reason: "InvalidDocument" }))
  )
  if (value.attachment) {
    const found = yield* sql\`SELECT id FROM attachments WHERE metadata=\${JSON.stringify(value.attachment)}::jsonb\`
    if (!found.length) return yield* new SyncRejected({ reason: "InvalidDocument" })
  }
  const session = yield* Effect.serviceOption(InstalledSession)
  return yield* sql.withTransaction(Effect.gen(function*() {
    const result = yield* Sync.push("entry", principal, { ...edit, value })
    if (edit.base === 0 && result._tag === "Accepted" && Option.isSome(session) && session.value.actor.kind === "owner") {
      yield* sql\`INSERT INTO entry_events(id, revision, installation, authority)
        VALUES(\${edit.id}, \${result.revision}, \${session.value.installation}, \${session.value.revision}) ON CONFLICT DO NOTHING\`
    }
    return result
  })).pipe(observe("document.write"))
})

export const write = Effect.fn("Journal.write")(function*(id: string, base: number, value: typeof Body.Type | null) {
  const { server } = yield* identity
  yield* Sync.enroll("entry", "server", server)
  const result = yield* push("server", { device: server, operation: randomUUID(), id, base, value })
  if (result._tag === "Conflict") return yield* new SyncRejected({ reason: "InvalidDocument" })
  return result.revision
})

const flushEvents = Effect.fnUntraced(function*(session: typeof InstalledSession.Service) {
  const sql = yield* SqlClient.SqlClient
  const rows = yield* sql<{ id:string; revision:number }>\`
    SELECT id, revision::float8 AS revision FROM entry_events
    WHERE installation=\${session.installation} AND authority=\${session.revision} AND NOT published ORDER BY revision LIMIT 16\`
  for (const {id,revision} of rows) {
    yield* publish({ key:id, id, revision, name:"entry.created",version:1,fields:{} }).pipe(
      Effect.provideService(InstalledSession, session)
    )
    yield* sql\`UPDATE entry_events SET published=true WHERE id=\${id}\`
  }
}, Effect.timeout("2 seconds"), Effect.catch(() => Effect.logDebug("Journal events deferred")))

// A failed projection stays pending. A concurrent edit cannot be marked complete by an older request.
export const flush = Effect.gen(function*() {
  const session = yield* Effect.serviceOption(InstalledSession)
  if (Option.isNone(session) || session.value.actor.kind !== "owner") return
  const sql = yield* SqlClient.SqlClient
  yield* flushEvents(session.value)
  const rows = yield* sql<{ id: string; revision: number; value: typeof Body.Type | null }>\`
    SELECT id,revision::float8 AS revision,value FROM sync_heads WHERE stream='entry' AND projected IS DISTINCT FROM \${session.value.revision}
    ORDER BY revision LIMIT 16\`
  for (const { id, revision, value } of rows) {
    const indexed = yield* project({
      kind: "entry",
      id,
      revision,
      title: value?.title ?? "",
      text: value?.content.slice(0, 65536) ?? "",
      deleted: value === null,
      path: "/?entry=" + id
    }).pipe(Effect.provideService(InstalledSession, session.value))
    if (!indexed) break
    yield* sql\`UPDATE sync_heads SET projected=\${session.value.revision} WHERE stream='entry' AND id=\${id} AND revision=\${revision}\`
  }
}).pipe(Effect.catch(() => Effect.logWarning("Journal search projection deferred")))

export const unavailable = () => new StorageUnavailable()
`,
  "server/Attachments.ts": `import { InstalledSession } from "@envoyos/runtime/Installed"
import * as Storage from "@envoyos/runtime/Storage"
import type { StoredFile } from "@envoyos/sdk/Storage"
import { SyncRejected } from "@envoyos/sdk/Sync"
import { Clock, Config, Effect, Option } from "effect"
import { SqlClient } from "effect/sql"
import { createHash, randomUUID } from "node:crypto"
import type { Grant, Upload } from "../shared/Api.ts"

export const links = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient
  const now = yield* Clock.currentTimeMillis
  return yield* sql<typeof Grant.Type>\`
    SELECT l.id, a.metadata->>'name' AS name, l.expires_at::float8 AS "expiresAt"
    FROM attachment_links l JOIN attachments a ON a.id=l.attachment
    WHERE l.expires_at>\${now} ORDER BY l.expires_at DESC\`
})

export const share = Effect.fn("Files.share")(function*(id: string) {
  const sql = yield* SqlClient.SqlClient
  const session = yield* Effect.serviceOption(InstalledSession)
  const found = yield* sql\`SELECT id FROM entries WHERE attachment->>'id'=\${id} LIMIT 1\`
  if (!found.length || Option.isNone(session) || session.value.actor.kind !== "owner") {
    return yield* new SyncRejected({ reason: "InvalidDocument" })
  }
  const origin = (yield* Config.String("ENVOYOS_ISSUER")).replace("https://api.", "https://share.")
  const expiresAt = (yield* Clock.currentTimeMillis) + 86_400_000
  const grant = yield* Storage.share("entry", id, { expiresAt, live: false, actions: ["download"] }).pipe(
    Effect.provideService(InstalledSession, session.value)
  )
  yield* sql\`INSERT INTO attachment_links(id,attachment,expires_at)
    VALUES(\${grant.id},\${id},\${expiresAt})\`.pipe(Effect.onError(() =>
    Storage.revoke("entry", grant.id).pipe(
      Effect.provideService(InstalledSession, session.value),
      Effect.catch(() => Effect.logWarning("Could not revoke unpublished file link"))
    )
  ))
  return { url: origin + "/#" + grant.token }
})

export const unshare = Effect.fn("Files.unshare")(function*(id: string) {
  const sql = yield* SqlClient.SqlClient
  const session = yield* Effect.serviceOption(InstalledSession)
  const found = yield* sql\`SELECT id FROM attachment_links WHERE id=\${id}\`
  if (!found.length || Option.isNone(session) || session.value.actor.kind !== "owner") {
    return yield* new SyncRejected({ reason: "InvalidDocument" })
  }
  yield* Storage.revoke("entry", id).pipe(Effect.provideService(InstalledSession, session.value))
  yield* sql\`DELETE FROM attachment_links WHERE id=\${id}\`
})

type FileRow = { metadata: typeof StoredFile.Type; local_bytes: Buffer | null }

export const upload = Effect.fn("Files.upload")(function*({ key, name, mediaType, base64 }: typeof Upload.Type) {
  const sql = yield* SqlClient.SqlClient
  const session = yield* Effect.serviceOption(InstalledSession)
  const body = Buffer.from(base64, "base64")
  if (body.toString("base64") !== base64 || body.length > 1_048_576) {
    return yield* new SyncRejected({ reason: "InvalidDocument" })
  }
  const sha256 = createHash("sha256").update(body).digest("hex")
  const metadata = Option.isSome(session)
    ? yield* Storage.upload("entry", { key, name, mediaType, body }).pipe(
      Effect.provideService(InstalledSession, session.value)
    )
    : { id: randomUUID(), version: 1, name, mediaType, sha256, bytes: body.length }
  const [row] = yield* sql<FileRow>\`
    INSERT INTO attachments(id,retry_key,metadata,local_bytes)
    VALUES(\${metadata.id},\${key},\${JSON.stringify(metadata)}::jsonb,\${Option.isSome(session) ? null : body})
    ON CONFLICT(retry_key) DO UPDATE SET retry_key=excluded.retry_key RETURNING metadata\`
  if (row.metadata.sha256 !== sha256 || row.metadata.name !== name || row.metadata.mediaType !== mediaType) {
    return yield* new SyncRejected({ reason: "ReusedOperation" })
  }
  return row.metadata
})

export const download = Effect.fn("Files.download")(function*(id: string) {
  const sql = yield* SqlClient.SqlClient
  const session = yield* Effect.serviceOption(InstalledSession)
  const [row] = yield* sql<FileRow>\`SELECT metadata,local_bytes FROM attachments WHERE id=\${id}\`
  if (!row) return yield* new SyncRejected({ reason: "InvalidDocument" })
  const bytes = Option.isSome(session)
    ? yield* Storage.read("entry", id).pipe(Effect.provideService(InstalledSession, session.value))
    : row.local_bytes
  if (!bytes || createHash("sha256").update(bytes).digest("hex") !== row.metadata.sha256) {
    return yield* new SyncRejected({ reason: "InvalidDocument" })
  }
  const { name, mediaType, sha256 } = row.metadata
  return { id, name, mediaType, sha256, base64: Buffer.from(bytes).toString("base64") }
})
`,
  "server/Archive.ts": `import { pack, plan, restore } from "@envoyos/runtime/Portability"
import { ImportRejected } from "@envoyos/sdk/Portability"
import { StoredFile } from "@envoyos/sdk/Storage"
import { Effect, Schema } from "effect"
import { SqlClient } from "effect/sql"

import { application } from "../app.ts"
import { Body, Draft, type Transfer } from "../shared/Api.ts"
import { download, upload } from "./Attachments.ts"
import { entries, identity, write } from "./Journal.ts"

const content = Schema.Struct({ ...Draft.fields, updatedAt: Body.fields.updatedAt })

export const backup = Effect.gen(function*() {
  const { installation } = yield* identity
  const all = yield* entries
  const ids = new Set(all.flatMap(({ attachment }) => attachment ? [attachment.id] : []))
  return yield* pack({
    format: 1,
    application: application.id,
    installation,
    records: all.map(({ id, revision, attachment, title, content, updatedAt }) => ({
      origin: { installation, kind: "entry", id, revision, sensitivity: "private" },
      content: { title, content, updatedAt },
      attachments: attachment ? [attachment.id] : [],
      links: []
    })),
    objects: yield* Effect.forEach(ids, download)
  })
})

export const transfer = Effect.fn("Journal.import")(function*({ archive, review }: typeof Transfer.Type) {
  const sql = yield* SqlClient.SqlClient
  const { installation } = yield* identity
  const { records, objects } = archive.manifest
  if (
    records.some((row) => row.origin.kind !== "entry" || row.attachments.length > 1)
    || objects.some((file) => !Schema.is(StoredFile.fields.mediaType)(file.mediaType))
  ) {
    return yield* new ImportRejected({ reason: "InvalidContent" })
  }
  const values = yield* Effect.forEach(
    records,
    (row) =>
      Schema.decodeUnknownEffect(content)(row.content, { onExcessProperty: "error" }).pipe(
        Effect.mapError(() => new ImportRejected({ reason: "InvalidContent" }))
      )
  )
  return yield* sql.withTransaction(Effect.gen(function*() {
    yield* sql\`SELECT pg_advisory_xact_lock(hashtextextended('journal.import',0))\`
    const existing = yield* sql<{ id: string }>\`SELECT id FROM sync_heads WHERE stream='entry'\`
    const target = { installation, application: application.id, occupied: new Set(existing.map(({ id }) => id)) }
    const report = yield* plan(archive, target)
    // Journal has no link field. Never silently drop a relationship from a different app.
    if (records.some((record) => record.links.length)) {
      if (review !== null) return yield* new ImportRejected({ reason: "ReviewRequired" })
      return { ...report, conflicts: [...report.conflicts, "Journal cannot import linked records"] }
    }
    if (review === null) return report

    return yield* restore(
      archive,
      target,
      review,
      Effect.fnUntraced(function*(approved) {
        const files = new Map<string, typeof StoredFile.Type>()
        for (const file of objects) {
          const key = approved.records[records.findIndex((record) => record.attachments.includes(file.id))].id
          files.set(file.id, yield* upload({ ...file, key }))
        }
        for (const [index, row] of approved.records.entries()) {
          const attachment = files.get(records[index].attachments[0]) ?? null
          yield* write(row.id, 0, { ...values[index], attachment })
        }
        return approved
      })
    )
  }))
})
`
}
