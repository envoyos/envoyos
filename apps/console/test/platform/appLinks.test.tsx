/**
 * Tests what Console shows about links between apps: their status, the links a permission change stops, and what an
 * update review keeps and names.
 */
import { assert, it } from "@effect/vitest"
import { Result } from "effect"
import { renderToStaticMarkup } from "react-dom/server"

import { InstallOptions } from "../../src/features/platform/components/InstallOptions.tsx"
import { TrustReview } from "../../src/features/platform/components/TrustReview.tsx"
import { choiceRequest, holdsChoices, installChoices } from "../../src/features/platform/model/installChoices.ts"
import { stoppedLinks } from "../../src/features/platform/model/links.ts"
import { hostRequest } from "../../src/preview/actions/host.ts"
import { castOf } from "../../src/preview/cast.ts"
import { shownLink } from "../../src/preview/world/links.ts"
import { platform } from "../../src/preview/world/platform.ts"
import { makeWorld, type World } from "../../src/preview/world/World.ts"

const now = Date.UTC(2026, 11, 22, 9)

it("shows a granted link as blocked once the apps switch is off for either app", () => {
  const world = platform(castOf("household"), now)
  const link = world.links.find((row) => row.caller.slug === "journal" && row.name === "find_person")
  if (!link) return assert.fail("Journal has no link to Tide")

  const tide = world.installed.find((app) => app.slug === "tide")
  const off = (app: string | undefined) => ({
    ...world,
    workloads: world.workloads.map((workload) => workload.app === app ? { ...workload, blocked: ["apps"] } : workload)
  })

  assert.strictEqual(shownLink(link, world).status, "granted")
  assert.strictEqual(shownLink(link, off(link.caller.id)).status, "blocked")
  assert.strictEqual(shownLink(link, off(tide?.id)).status, "blocked")
})

it("names the allowed links a permission change stops", () => {
  const world = platform(castOf("household"), now)
  const journal = world.installed.find((app) => app.slug === "journal")
  const uses = world.links.filter((link) => link.caller.id === journal?.id)
  const grants = journal?.grants.filter((grant) => grant !== "apps.call") ?? []

  assert.deepStrictEqual(
    stoppedLinks(uses, grants).map((link) => link.name),
    uses.filter((link) => link.kind === "operation" && link.status === "granted").map((link) => link.name)
  )
  assert.isAbove(stoppedLinks(uses, grants).length, 0)
  assert.deepStrictEqual(stoppedLinks(uses, journal?.grants ?? []), [])
})

// Journal's review of an update, with `edit` applied to the world first.
const journalReview = (edit: (world: World) => World = (world) => world) => {
  const start = makeWorld(castOf("household"), now)
  const host = start.platform.host
  const candidate = host?.updates?.items[0]
  if (!host?.updates || !candidate) throw new Error("The household has no update waiting")

  const world = edit({
    ...start,
    platform: {
      ...start.platform,
      host: { ...host, updates: { ...host.updates, items: [{ ...candidate, slug: "journal" }] } }
    }
  })
  const outcome = hostRequest(world, "receipt", { action: "review", source: "journal", grants: [], label: "journal" })
  const review = Result.isSuccess(outcome) ? outcome.success.world.platform.host?.review : undefined
  if (!review) throw new Error("Journal has no review")

  return review
}

it("an update review that names no links keeps the modes the owner holds", () => {
  const review = journalReview((world) => ({
    ...world,
    platform: {
      ...world.platform,
      links: world.platform.links.map((link) =>
        link.caller.slug === "journal" && link.name === "find_person" ? { ...link, mode: "ask" } : link
      )
    }
  }))

  assert.strictEqual(review.uses.find((use) => use.name === "find_person")?.mode, "ask")
})

it("the review names each provider's publisher, a publisher change, and what each use may do", () => {
  const review = journalReview()
  const previous = "sha256:" + "0".repeat(64)
  const plan = {
    ...review,
    uses: review.uses.map((use) => use.provider === "tide" ? { ...use, previousPublisher: previous } : use)
  }

  const text = renderToStaticMarkup(
    <>
      <InstallOptions plan={plan} choices={installChoices(plan)} change={() => {}} />
      <TrustReview plan={plan} />
    </>
  )

  assert.include(text, "Publisher " + plan.uses.find((use) => use.provider === "tide")?.publisher)
  assert.include(text, "The publisher changed from " + previous)
  assert.include(text, "Reads data")
  assert.include(text, "Changes data. Asks you each time")
})

it("a plan holds the owner's choices only after the host reviews them again", () => {
  const start = makeWorld(castOf("household"), now)
  const review = (world: World, request: Parameters<typeof hostRequest>[2]) => {
    const outcome = hostRequest(world, "receipt", request)
    const next = Result.isSuccess(outcome) ? outcome.success.world : world
    const plan = next.platform.host?.review
    if (!plan) throw new Error("The host reviewed nothing")

    return { world: next, plan }
  }

  const first = review(start, { action: "review", source: "recipes", grants: [], label: "" })
  const [request] = first.plan.requests
  const choices = { ...installChoices(first.plan), grants: ["intelligence.use"], confirm: request ? [request.id] : [] }
  assert.isFalse(holdsChoices(first.plan, choices))

  const second = review(first.world, choiceRequest(first.plan, choices))
  assert.strictEqual(second.plan.digest, first.plan.digest)
  assert.isTrue(holdsChoices(second.plan, choices))
})
