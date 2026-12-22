/**
 * Provider-independent archive construction and deterministic import planning.
 * @stability unstable
 * @since 0.0.1
 */
import { Archive, ImportRejected, type Manifest, Report } from "@envoyos/sdk/Portability"
import { Reference } from "@envoyos/sdk/Resource"
import { Effect, Schema } from "effect"
import { createHash } from "node:crypto"

const hash = (input: unknown) =>
  createHash("sha256").update(
    JSON.stringify(input, (_, value) =>
      value && typeof value === "object" && !Array.isArray(value)
        ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]]))
        : value)
  ).digest("hex")

const validate = Effect.fnUntraced(function*(archive: typeof Archive.Type) {
  yield* Schema.decodeUnknownEffect(Archive)(archive, { onExcessProperty: "error" }).pipe(
    Effect.mapError(() => new ImportRejected({ reason: "Integrity" }))
  )
  if (hash(archive.manifest) !== archive.sha256) {
    return yield* new ImportRejected({ reason: "Integrity" })
  }
  let bytesRequired = 0
  for (const file of archive.manifest.objects) {
    const bytes = Buffer.from(file.base64, "base64")
    bytesRequired += bytes.length
    if (
      bytes.toString("base64") !== file.base64 || bytes.length > 1_048_576 ||
      createHash("sha256").update(bytes).digest("hex") !== file.sha256
    ) {
      return yield* new ImportRejected({ reason: "Integrity" })
    }
  }

  return bytesRequired
})

/**
 * Pass only allowlisted domain fields. Verify each object against its published checksum.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pack = Effect.fn("Portability.pack")(function*(manifest: typeof Manifest.Type) {
  const archive = { manifest, sha256: hash(manifest) }
  yield* validate(archive)
  return archive
})

const key = (ref: Reference) => JSON.stringify([ref.installation, ref.kind, ref.id])

/**
 * Map records before resolving links so cycles are supported. Never copy a foreign grant or silently
 * bind an unresolved external ID. Supply only separately authorized foreign replacements.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const plan = Effect.fn("Portability.plan")(function*(archive: typeof Archive.Type, target: {
  application: string
  installation: string
  occupied: ReadonlySet<string>
  availableBytes: number
  allowImport: boolean
  accepts: (kind: string, content: Schema.Json) => boolean
  replacements?: ReadonlyArray<{ from: Reference; to: Reference }>
}) {
  const bytesRequired = yield* validate(archive)
  const { manifest } = archive
  const conflicts: Array<string> = []

  if (!Schema.is(Reference.fields.installation)(target.installation)) {
    return yield* new ImportRejected({ reason: "InvalidContent" })
  }

  if (target.allowImport !== true) conflicts.push("Import denied")
  if (!Number.isSafeInteger(target.availableBytes) || target.availableBytes < bytesRequired) {
    conflicts.push("Insufficient storage")
  }
  if (manifest.application !== target.application) conflicts.push("Wrong application")

  const objects = new Set(manifest.objects.map((file) => file.id))
  if (objects.size !== manifest.objects.length) conflicts.push("Duplicate attachment IDs")

  const mapped = new Map<string, Reference>()
  const revisions = new Map<string, number>()
  const referenced = new Set<string>()
  for (const { origin, content, attachments } of manifest.records) {
    if (!target.accepts(origin.kind, content)) conflicts.push("Unsupported record " + origin.id)
    if (origin.installation !== manifest.installation || mapped.has(key(origin))) {
      conflicts.push("Invalid or duplicate origin " + origin.id)
    }
    const hex = hash([target.installation, manifest.application, key(origin)])
    const id = [hex.slice(0, 8), hex.slice(8, 12), "8" + hex.slice(13, 16), "8" + hex.slice(17, 20), hex.slice(20, 32)]
      .join("-")

    if (target.occupied.has(id)) conflicts.push("Already present " + origin.id)
    revisions.set(key(origin), origin.revision)
    mapped.set(key(origin), { ...origin, installation: target.installation, id, revision: 1 })
    for (const attachment of attachments) {
      referenced.add(attachment)
      if (!objects.has(attachment)) conflicts.push("Missing attachment " + attachment)
    }
  }

  for (const id of objects) if (!referenced.has(id)) conflicts.push("Unreferenced attachment " + id)

  const records = manifest.records.map(({ origin, links }) => ({
    origin,
    id: mapped.get(key(origin))!.id,
    links: links.flatMap((link) => {
      const local = revisions.get(key(link.target)) === link.target.revision ? mapped.get(key(link.target)) : undefined
      const replacement = local ??
        target.replacements?.find(({ from }) =>
          key(from) === key(link.target) && from.revision === link.target.revision
        )?.to

      if (!replacement) {
        conflicts.push("Unresolved " + link.relation + " link to " + link.target.id)
        return []
      }

      return [{ relation: link.relation, target: replacement }]
    })
  }))

  const review = hash([archive.sha256, target.installation, records, conflicts])

  return yield* Schema.decodeUnknownEffect(Report, { onExcessProperty: "error" })({
    destination: target.installation,
    review,
    records,
    conflicts,
    bytesRequired
  }).pipe(Effect.mapError(() => new ImportRejected({ reason: "InvalidContent" })))
})

/**
 * Recompute the plan in the destination transaction before invoking domain writes.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const restore = Effect.fn("Portability.restore")(function*<A, E, R>(
  archive: typeof Archive.Type,
  target: Parameters<typeof plan>[1],
  review: string,
  apply: (report: typeof Report.Type) => Effect.Effect<A, E, R>
) {
  const report = yield* plan(archive, target)
  if (report.conflicts.length || review !== report.review) {
    return yield* new ImportRejected({ reason: "ReviewRequired" })
  }
  return yield* apply(report)
})
