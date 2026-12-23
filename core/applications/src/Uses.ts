/**
 * What a release uses from other applications, what each provider offers, and how an install or update review shows
 * and checks both.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { CurrentTransaction } from "@envoyos/database/Database"
import type { Link, LinkRequest, ReviewedUse } from "@envoyos/protocol/Agent"
import { Invalid } from "@envoyos/sdk/Errors"
import type { InstallationId } from "@envoyos/sdk/Identifiers"
import { canonical, type Provided, type Use } from "@envoyos/sdk/Operations"
import { and, asc, eq, inArray, ne } from "drizzle-orm"
import { Effect } from "effect"

import { Conflict, type Installation } from "./Registry.ts"
import { appLinks, installations } from "./Schema.ts"

type Manifest = Installation["release"]["manifest"]

/**
 * The fields that identify one use of one provider.
 * @internal
 */
export type Target = Pick<Link, "provider" | "kind" | "name" | "version">

/**
 * A stable key for one use, unique per caller.
 * @internal
 */
export const key = (link: Target) => link.provider + " " + link.kind + " " + link.name + " " + link.version

/**
 * The name the owner sees for an installation.
 * @internal
 */
export const displayName = (row: Installation) => row.lockedName ?? row.name ?? row.release.manifest.name

/**
 * A provider counts as installed while its data and release are kept, even if the owner disabled it.
 * @internal
 */
export const installed = (row: Installation | undefined): row is Installation =>
  row !== undefined && (row.status === "active" || row.status === "disabled")

/**
 * The capability a caller needs for each kind of link.
 * @internal
 */
export const capabilities = {
  operation: "apps.call",
  events: "events.subscribe",
  search: "search.query",
  references: "references.resolve",
  files: "storage.objects.write"
} as const

// Every link one use declares, in manifest order, with the mode a new grant starts with.
const sections = (use: Use): ReadonlyArray<Link> => [
  ...(use.operations ?? []).map((item) => ({
    provider: use.app,
    kind: "operation" as const,
    name: item.name,
    version: item.version,
    mode: "allow" as const
  })),
  ...(use.events ?? []).map((item) => ({
    provider: use.app,
    kind: "events" as const,
    name: item.topic,
    version: item.version,
    mode: "allow" as const
  })),
  ...(use.search ?? []).map((name) => ({
    provider: use.app,
    kind: "search" as const,
    name,
    version: 0,
    mode: "allow" as const
  })),
  ...(use.references
    ? [{ provider: use.app, kind: "references" as const, name: "*", version: 0, mode: "allow" as const }]
    : []),
  ...(use.files ? [{ provider: use.app, kind: "files" as const, name: "*", version: 0, mode: "allow" as const }] : [])
]

/**
 * Every link a release declares in `uses`, in manifest order, beside the use that declares it.
 * @internal
 */
export const declared = (manifest: Manifest) =>
  (manifest.uses ?? []).flatMap((use) => sections(use).map((link) => ({ link, use })))

/**
 * The operation version a provider offers to other apps, if any.
 * @internal
 */
export const provided = (manifest: Manifest, link: Target): Provided | undefined =>
  link.kind === "operation"
    ? manifest.provides?.find((item) =>
      item.name === link.name && item.version === link.version && item.audiences.includes("apps")
    )
    : undefined

/**
 * Whether a provider's release offers a link: the operation version to apps, the event version, the searchable kind,
 * a resource kind that resolves references, or files it may hand over with `storage.objects.share`.
 * @internal
 */
export const offers = (manifest: Manifest, link: Target) => {
  switch (link.kind) {
    case "operation":
      return provided(manifest, link) !== undefined
    case "events":
      return manifest.events?.some((item) => item.name === link.name && item.version === link.version) ?? false
    case "search":
      return manifest.resources?.some((item) => item.name === link.name) ?? false
    case "references":
      return manifest.resources?.some((item) => item.resolve) ?? false
    case "files":
      return [...manifest.capabilities.required, ...manifest.capabilities.optional].includes("storage.objects.share")
  }
}

/**
 * The contract digest a grant pins, or `null` when the release does not provide the operation. Only operations have
 * one.
 * @internal
 */
export const contract = (manifest: Manifest, link: Target): string | null => {
  const operation = provided(manifest, link)
  const job = operation && manifest.jobs?.find((item) => item.name === operation.job)
  if (!operation || !job) return null

  // The same bytes `contractDigest` hashes, without its Digest service, since Core hashes synchronously.
  return sha256Hex(canonical([job.input, job.output, operation.risk]))
}

/**
 * The links a caller's plan grants: every link of a required use whose capability the plan grants, and each link the
 * owner chose, with the chosen mode. Fails with `Invalid` for a link the manifest does not declare, a link whose
 * capability the plan does not grant, a repeated link, `ask` on anything but an operation, or `paused`, which only the
 * app page sets. The result is sorted, so the plan hash does not depend on the order the owner chose in.
 * @internal
 */
export const select = Effect.fnUntraced(function*(
  manifest: Manifest,
  grants: ReadonlyArray<string>,
  chosen: ReadonlyArray<Link>
) {
  const uses = new Map(declared(manifest).map((entry) => [key(entry.link), entry]))
  const selected = new Map<string, Link>()

  for (const link of chosen) {
    const entry = uses.get(key(link))

    if (
      !entry || selected.has(key(link)) || !grants.includes(capabilities[link.kind]) ||
      (link.mode !== "allow" && link.kind !== "operation") || link.mode === "paused"
    ) return yield* new Invalid({ field: "links" })

    selected.set(key(link), link)
  }

  for (const { link, use } of uses.values()) {
    if (use.required && grants.includes(capabilities[link.kind]) && !selected.has(key(link))) {
      selected.set(key(link), link)
    }
  }

  return [...selected.values()].sort((left, right) => key(left) < key(right) ? -1 : 1)
})

/**
 * The links an update keeps when the owner makes no new choice: each declared link the caller holds and has not
 * revoked, with the mode the owner set, and each link of a required use the caller never held. A link the owner
 * revoked stays revoked and an optional link stays as the owner left it. A paused subscription plans as `allow`, and
 * `Links.grant` keeps the pause.
 * @internal
 */
export const carry = Effect.fnUntraced(function*(
  installation: InstallationId,
  manifest: Manifest,
  grants: ReadonlyArray<string>
) {
  const tx = yield* CurrentTransaction

  const rows = yield* tx.select().from(appLinks).where(eq(appLinks.caller, installation))
  const held = new Map(rows.map((row) => [key(row), row]))

  const chosen = declared(manifest).flatMap(({ link }): ReadonlyArray<Link> => {
    const row = held.get(key(link))
    if (!row || row.state === "revoked" || !grants.includes(capabilities[link.kind])) return []

    return [{ ...link, mode: row.mode === "paused" ? "allow" : row.mode }]
  })
  const links = yield* select(manifest, grants, chosen)

  return links.filter((link) => held.get(key(link))?.state !== "revoked")
})

/**
 * The installations, in any state, that hold each manifest id.
 * @internal
 */
export const providers = Effect.fnUntraced(function*(slugs: ReadonlyArray<string>) {
  const tx = yield* CurrentTransaction
  if (!slugs.length) return new Map<string, Installation>()

  const rows = yield* tx.select().from(installations).where(inArray(installations.slug, [...slugs]))

  return new Map(rows.map((row) => [row.slug, row]))
})

/**
 * What a plan shows about links and what it refuses. For the app as a caller, `uses` lists each declared use with
 * whether the plan selects it, whether its provider offers it now, the provider's publisher, and `previousPublisher`
 * when the caller's grant pins another one, so applying leaves that grant pending for the owner. For the app as a provider, `requests` lists the
 * pending links from installed callers, and `warnings` names each granted link the release stops serving. Fails with
 * `Invalid` when `confirm` names a request this release cannot confirm, and with `Conflict` when the release changes
 * the contract of an operation version a caller holds a grant for.
 * @internal
 */
export const review = Effect.fnUntraced(function*(input: {
  readonly installation: InstallationId
  readonly manifest: Manifest
  readonly publisher: string
  readonly links: ReadonlyArray<Link>
  readonly confirm: ReadonlyArray<string>
}) {
  const tx = yield* CurrentTransaction
  const { installation, manifest, publisher, links, confirm } = input

  const selected = new Map(links.map((link) => [key(link), link]))
  const found = yield* providers((manifest.uses ?? []).map((use) => use.app))
  const held = yield* tx.select().from(appLinks).where(eq(appLinks.caller, installation))
  const pinned = new Map(held.filter((row) => row.state === "granted").map((row) => [key(row), row.publisher]))

  const uses: Array<typeof ReviewedUse.Type> = declared(manifest).map(({ link, use }) => {
    const provider = found.get(link.provider)
    const operation = installed(provider) ? provided(provider.release.manifest, link) : undefined
    const previous = pinned.get(key(link))

    return {
      ...link,
      mode: selected.get(key(link))?.mode ?? link.mode,
      providerName: installed(provider) ? displayName(provider) : link.provider,
      purpose: use.purpose,
      required: use.required,
      selected: selected.has(key(link)),
      available: installed(provider) && offers(provider.release.manifest, link),
      ...installed(provider) && { publisher: provider.publisher },
      ...previous && installed(provider) && previous !== provider.publisher && { previousPublisher: previous },
      ...operation && {
        title: operation.title,
        risk: operation.risk,
        ...operation.approval && { approval: operation.approval }
      }
    }
  })

  const rows = yield* tx.select({ link: appLinks, caller: installations }).from(appLinks)
    .innerJoin(installations, eq(installations.id, appLinks.caller))
    .where(and(
      eq(appLinks.provider, manifest.id),
      ne(appLinks.caller, installation),
      ne(installations.status, "removed")
    ))
    .orderBy(asc(installations.slug), asc(appLinks.kind), asc(appLinks.name), asc(appLinks.version))

  const requests: Array<typeof LinkRequest.Type> = rows.filter(({ link }) => link.state === "pending").map((
    { link, caller }
  ) => {
    const operation = provided(manifest, link)

    return {
      id: link.id,
      caller: caller.slug,
      callerName: displayName(caller),
      kind: link.kind,
      name: link.name,
      version: link.version,
      callerPublisher: caller.publisher,
      purpose: caller.release.manifest.uses?.find((use) => use.app === manifest.id)?.purpose ?? "",
      confirmable: offers(manifest, link),
      ...operation && {
        title: operation.title,
        risk: operation.risk,
        ...operation.approval && { approval: operation.approval }
      }
    }
  })

  const confirmable = new Set(requests.filter((request) => request.confirmable).map((request) => request.id))
  if (new Set(confirm).size !== confirm.length || confirm.some((id) => !confirmable.has(id))) {
    return yield* new Invalid({ field: "confirm" })
  }

  const warnings: Array<string> = []
  for (const { link, caller } of rows) {
    if (link.state !== "granted" || link.kind !== "operation" || link.publisher !== publisher) continue

    const digest = contract(manifest, link)
    if (digest === null) {
      warnings.push(displayName(caller) + "'s calls to " + link.name + " v" + link.version + " will stop.")
    } else if (digest !== link.contract) {
      return yield* new Conflict({ detail: "Publish a new version of `" + manifest.id + "." + link.name + "`." })
    }
  }

  return { uses, requests, warnings }
})
