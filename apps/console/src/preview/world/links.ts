/**
 * Connections between the cast's apps: what each catalog app declares it uses from other apps, and the links the
 * owner granted. Uses name catalog slugs, so a review, an install and the app page agree on the same rows.
 * @stability unstable
 * @since 0.0.1
 */
import type { AppLink, Installed } from "@envoyos/api/Installations"
import type { Link, ReviewedUse } from "@envoyos/protocol/Agent"

import { linkGrants } from "../../features/platform/model/links.ts"
import { previewId } from "../ids.ts"
import type { Run } from "./execution.ts"
import { catalogApps, publisherDigest } from "./host.ts"

type Row = typeof AppLink.Type

/**
 * One use a catalog app's release declares, with the provider's operation title and risk where it has one.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type DeclaredUse = Omit<typeof ReviewedUse.Type, "providerName" | "selected" | "available" | "mode">

/**
 * What each catalog app uses from other apps. Tide needs Drive and may search Photos. Journal needs Tide's people,
 * receives Tide's person updates and may log meals in Recipes, which asks the owner on every call.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const usesOf: Readonly<Record<string, ReadonlyArray<DeclaredUse>>> = {
  tide: [
    {
      provider: "drive",
      kind: "operation",
      name: "save_file",
      version: 1,
      purpose: "Attach exported reports to Drive",
      required: true,
      title: "Save a file",
      risk: "write"
    },
    { provider: "photos", kind: "search", name: "album", version: 0, purpose: "Find albums of people", required: false }
  ],
  journal: [
    {
      provider: "tide",
      kind: "operation",
      name: "find_person",
      version: 1,
      purpose: "Link entries to people",
      required: true,
      title: "Find a person",
      risk: "read"
    },
    {
      provider: "tide",
      kind: "events",
      name: "person.updated",
      version: 1,
      purpose: "Update entries when a person changes",
      required: true
    },
    {
      provider: "recipes",
      kind: "operation",
      name: "add_meal",
      version: 1,
      purpose: "Log meals from entries",
      required: false,
      title: "Add a meal",
      risk: "write",
      approval: "always"
    }
  ]
}

const key = (link: Pick<Link, "provider" | "kind" | "name" | "version">) =>
  [link.provider, link.kind, link.name, link.version].join(" ")

const providerName = (slug: string, installed: ReadonlyArray<typeof Installed.Type>) =>
  installed.find((app) => app.slug === slug)?.name ?? catalogApps.find((app) => app.slug === slug)?.name ?? slug

/**
 * The links an install of `caller` grants: its required uses, and the optional ones `chosen` names, with the chosen
 * mode. A use of an installed provider is granted, any other waits as pending.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const linksOf = (
  caller: typeof Installed.Type,
  installed: ReadonlyArray<typeof Installed.Type>,
  chosen: ReadonlyArray<Link>,
  now: number,
  first: number
): ReadonlyArray<Row> => {
  const picked = new Map(chosen.map((link) => [key(link), link]))

  return (usesOf[caller.slug] ?? []).filter((use) => use.required || picked.has(key(use))).map((use, index) => {
    const granted = installed.some((app) => app.slug === use.provider && app.status === "active")
    const { required: _required, ...declared } = use

    return {
      ...declared,
      id: previewId("link", first + index),
      caller: { id: caller.id, slug: caller.slug, name: caller.name },
      provider: {
        slug: use.provider,
        name: providerName(use.provider, installed),
        installed: installed.some((app) => app.slug === use.provider)
      },
      mode: picked.get(key(use))?.mode ?? "allow",
      status: granted ? "granted" : "pending",
      revision: 1,
      grantedAt: granted ? now : null,
      revokedAt: null
    }
  })
}

/**
 * Each declared use of `slug` as its review shows it.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const reviewedUses = (
  slug: string,
  installed: ReadonlyArray<typeof Installed.Type>,
  chosen: ReadonlyArray<Link>
): ReadonlyArray<typeof ReviewedUse.Type> => {
  const picked = new Map(chosen.map((link) => [key(link), link]))

  return (usesOf[slug] ?? []).map((use) => ({
    ...use,
    providerName: providerName(use.provider, installed),
    selected: use.required || picked.has(key(use)),
    available: installed.some((app) => app.slug === use.provider && app.status === "active"),
    ...installed.some((app) => app.slug === use.provider) && { publisher: publisherDigest },
    mode: picked.get(key(use))?.mode ?? "allow"
  }))
}

/**
 * A link as its app page lists it now, as Core's `Links.views` derives it. A granted link is blocked when the apps
 * kill switch is on for either app or the caller lost the grant its kind needs, and unavailable when the provider
 * is not running. A link to a provider that is not installed has no operation title, risk or approval.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const shownLink = (
  link: Row,
  platform: {
    readonly installed: ReadonlyArray<typeof Installed.Type>
    readonly workloads: ReadonlyArray<{ readonly app: string; readonly blocked: ReadonlyArray<string> }>
  }
): Row => {
  const provider = platform.installed.find((app) => app.slug === link.provider.slug)
  const caller = platform.installed.find((app) => app.id === link.caller.id)
  const running = provider?.status === "active" && provider.healthy
  const stopped = (app: string | undefined) =>
    platform.workloads.some((workload) => workload.app === app && workload.blocked.includes("apps"))
  const refused = stopped(link.caller.id) || stopped(provider?.id) ||
    !(caller?.grants.includes(linkGrants[link.kind]) ?? false)
  // Without the provider's manifest the server knows only the link's own fields, and names the provider by its id.
  const { title: _title, risk: _risk, approval: _approval, ...declared } = link
  const shown = provider ? link : declared

  return {
    ...shown,
    provider: { ...link.provider, installed: !!provider, name: provider?.name ?? link.provider.slug },
    status: link.status !== "granted" ? link.status : refused ? "blocked" : running ? "granted" : "unavailable"
  }
}

/**
 * The job a preview app runs for each delivery of `topic`. Production names it in the app's manifest.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const deliveryJob = (caller: string, topic: string) => caller + "." + topic

/**
 * An event subscription with its deliveries, as the caller's app page lists it: the delivery runs that completed,
 * and the failed ones the owner has not retried yet, newest first and at most 20.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const withDeliveries = (link: Row, runs: ReadonlyArray<Run>): Row => {
  if (link.kind !== "events") return link

  const job = deliveryJob(link.caller.slug, link.name)
  const own = runs.filter((run) => run.app === link.caller.id && run.job === job)
  const failed = own.filter((run) =>
    (run.status === "failed" || run.status === "timed_out") && !runs.some((other) => other.parent === run.id)
  ).sort((left, right) => right.updated - left.updated).slice(0, 20)

  return {
    ...link,
    deliveries: {
      delivered: own.filter((run) => run.status === "completed").length,
      failed: failed.map((run) => ({ run: run.id, at: run.updated }))
    }
  }
}
