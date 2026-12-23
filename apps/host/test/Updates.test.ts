/**
 * Tests app release feeds, maintenance windows, grant review, which updates wait for the owner and maintenance tick
 * failures.
 */
import { NodeHttpClient, NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { platformVersion } from "@envoyos/protocol/Version"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, Fiber, FileSystem } from "effect"
import { TestClock } from "effect/testing"
import { generateKeyPairSync } from "node:crypto"
import process from "node:process"

import type { OperatorHost } from "../src/AppOperator.ts"
import { signRelease } from "../src/AppRelease.ts"
import { authenticate, compatible, inWindow, permits } from "../src/Feed.ts"
import { HostStateInvalid } from "../src/HostError.ts"
import { keepTicking } from "../src/Ticks.ts"
import { holdReason, linkHold, maintenance, permissionChanges } from "../src/Updates.ts"

it.effect("binds the release feed to the installed publisher, app, tag and signed platform limits", () =>
  Effect.gen(function*() {
    const key = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString()
    const manifest = {
      format: 1,
      id: "journal",
      profile: "data",
      name: "Journal",
      description: "Private notes",
      version: "1.2.0",
      surfaces: ["web", "api"],
      capabilities: { required: ["entries.read"], optional: [] },
      database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true }
    } as const
    const { signed, publisher } = yield* signRelease(
      manifest,
      "ghcr.io/example/journal@sha256:" + "f".repeat(64),
      1,
      2,
      key,
      { platform: { minimum: "1.0.0", maximum: "1.2.0" }, notes: "New search" }
    )
    const source = JSON.stringify(signed)
    const { release } = yield* authenticate(source, "journal", publisher, "1.2.0")
    assert.isTrue(compatible(release, "1.0.0"))
    assert.isTrue(compatible(release, "1.2.0"))
    assert.isFalse(compatible(release, "1.0.0-beta.1"))
    assert.isFalse(compatible(release, "1.2.1"))
    for (const attempt of [
      authenticate(source, "journal", "0".repeat(64), "1.2.0"),
      authenticate(source, "example", publisher, "1.2.0"),
      authenticate(source, "journal", publisher, "1.3.0")
    ]) yield* attempt.pipe(expectFailure({ _tag: "ReleaseRejected", reason: "Mismatch" }))

    yield* authenticate(source.replace("New search", "New permissions"), "journal", publisher, "1.2.0").pipe(
      expectFailure({ _tag: "ReleaseRejected", reason: "Signature" })
    )
  }))

it.each(
  [
    { mode: "manual", patch: false, minor: false, beta: false },
    { mode: "pinned", patch: false, minor: false, beta: false },
    { mode: "stable", patch: true, minor: true, beta: false },
    { mode: "patch", patch: true, minor: false, beta: false },
    { mode: "beta", patch: true, minor: true, beta: true }
  ] as const
)("keeps automatic releases within the $mode channel", ({ mode, patch, minor, beta }) => {
  assert.isFalse(permits(mode, "1.2.0", "1.2.0"))
  assert.isFalse(permits(mode, "1.2.0", "1.1.0"))
  assert.strictEqual(permits(mode, "1.2.0", "1.2.1"), patch)
  assert.strictEqual(permits(mode, "1.2.0", "1.3.0"), minor)
  assert.strictEqual(permits(mode, "1.2.0", "1.3.0-beta.0"), beta)
})

it("keeps automatic releases within the maintenance hour", () => {
  const zone = "America/New_York"
  assert.isFalse(inWindow({ zone, hour: 2 }, Date.parse("2026-03-08T07:00Z")))
  assert.isTrue(inWindow({ zone, hour: 3 }, Date.parse("2026-03-08T07:00Z")))
  assert.isTrue(inWindow({ zone: "Asia/Kolkata", hour: 0 }, Date.parse("2026-01-01T18:30Z")))
})

it("requires review for removed or new required grants and never opts in to new optional access", () => {
  assert.deepStrictEqual(
    permissionChanges(["read", "edit", "archive"], { required: ["read", "delete"], optional: ["edit", "notify"] }),
    { added: ["delete"], removed: ["archive"], retained: ["edit"] }
  )
})

it.effect("applies on its own only an update that changes the app's version and presentation", () =>
  Effect.gen(function*() {
    const key = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString()
    const manifest = {
      format: 1,
      id: "planner",
      profile: "background",
      name: "Planner",
      description: "Plans",
      version: "1.0.0",
      surfaces: ["web", "api", "worker"],
      capabilities: { required: ["apps.call", "jobs.run"], optional: [] },
      jobs: [{
        name: "plan.make",
        version: 1,
        input: { type: "object" },
        output: { type: "object" },
        timeout: 1000,
        attempts: 1,
        concurrency: 1
      }],
      database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true }
    } as const
    const image = "ghcr.io/author/planner@sha256:" + "f".repeat(64)
    const release = (changes: Record<string, unknown>) =>
      signRelease({ ...manifest, ...changes } as typeof manifest, image, 1, 1, key).pipe(
        Effect.map(({ release }) => release)
      )
    const installed = yield* release({})
    const reason = (next: typeof installed) =>
      holdReason({ mode: "stable", ready: true, grants: ["apps.call", "jobs.run"], installed, release: next })

    assert.isNull(reason(yield* release({ version: "1.0.1", name: "Planner 2", description: "New" })))
    assert.strictEqual(
      reason(
        yield* release({
          version: "1.0.1",
          uses: [{ app: "notes", purpose: "Save", required: true, operations: [{ name: "create", version: 1 }] }]
        })
      )?.code,
      "Links"
    )
    assert.strictEqual(
      reason(
        yield* release({
          version: "1.0.1",
          provides: [{
            name: "make",
            version: 1,
            job: "plan.make",
            title: "Make a plan",
            description: "Make a plan",
            risk: "write",
            audiences: ["apps"]
          }]
        })
      )?.code,
      "Changes"
    )
  }))

it("holds a reviewed update whose links changed", () => {
  const use = {
    provider: "notes",
    kind: "operation",
    name: "create",
    version: 1,
    mode: "allow",
    providerName: "Notes",
    purpose: "Save",
    required: true,
    selected: true,
    available: true
  } as const

  assert.strictEqual(linkHold({ uses: [use], warnings: [] }), "")
  assert.strictEqual(
    linkHold({ uses: [], warnings: ["Planner's calls to create v1 will stop."] }),
    "App links changed. Review the release."
  )
  assert.strictEqual(
    linkHold({ uses: [{ ...use, publisher: "a".repeat(64), previousPublisher: "b".repeat(64) }], warnings: [] }),
    "App links changed. Review the release."
  )
})

// An update plan whose zone the runtime does not know, in a fresh installation directory.
const marsPolicy = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const cwd = process.cwd()
  yield* fs.makeDirectory("research/scratchpad", { recursive: true })
  const root = yield* fs.makeTempDirectoryScoped({ directory: "research/scratchpad", prefix: "updates-" })
  yield* Effect.acquireRelease(Effect.sync(() => process.chdir(root)), () => Effect.sync(() => process.chdir(cwd)))
  yield* fs.writeFileString(
    "updates.json",
    JSON.stringify({
      format: 1,
      at: 0,
      policy: { mode: "manual", frequency: 6, hour: 3, zone: "Mars/Olympus", overrides: [] },
      platform: platformVersion,
      approval: "0".repeat(64),
      scheduled: true,
      items: [],
      errors: [],
      failures: []
    })
  )
})

// maintenance reads only updates.json before the window check.
const unusedHost = {} as OperatorHost
const unusedState = { at: 0, domain: "", catalog: [], review: null, managed: [], capacity: 0, history: [] }

it.effect("fails a maintenance tick with HostStateInvalid for an unknown time zone, and the loop keeps ticking", () =>
  Effect.gen(function*() {
    yield* marsPolicy

    const failure = yield* maintenance(unusedHost, unusedState).pipe(
      expectFailure({ _tag: "HostStateInvalid", file: "updates.json" })
    )

    // A typed failure, then a synchronous throw like the RangeError Intl raises, must not end the loop.
    let ticks = 0
    const tick = Effect.suspend(() => {
      ticks++
      if (ticks === 1) return Effect.fail(failure)
      if (ticks === 2) throw new RangeError("Invalid time zone specified: Mars/Olympus")
      return Effect.void
    })
    const loop = yield* keepTicking(tick, { spaced: "5 seconds", pause: "1 minute" }).pipe(Effect.forkChild)

    yield* TestClock.adjust("3 minutes")
    assert.isAtLeast(ticks, 3)
    yield* Fiber.interrupt(loop)
  }).pipe(Effect.scoped, Effect.provide([NodeServices.layer, NodeHttpClient.layerNodeHttp])))

// An installation directory whose update queue holds one automatic release, due now under the test clock.
const queued = (changes: Record<string, unknown>) =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const cwd = process.cwd()
    yield* fs.makeDirectory("research/scratchpad", { recursive: true })
    const root = yield* fs.makeTempDirectoryScoped({ directory: "research/scratchpad", prefix: "updates-" })
    yield* Effect.acquireRelease(Effect.sync(() => process.chdir(root)), () => Effect.sync(() => process.chdir(cwd)))
    yield* fs.writeFileString(
      "updates.json",
      JSON.stringify({
        format: 1,
        at: 0,
        policy: { mode: "stable", frequency: 24, hour: 0, zone: "UTC", overrides: [] },
        platform: platformVersion,
        approval: "0".repeat(64),
        scheduled: false,
        items: [{
          slug: "journal",
          id: "00000000-0000-4000-8000-000000000001",
          revision: 1,
          current: "1.0.0",
          version: "1.0.1",
          source: "example/journal",
          digest: "d".repeat(64),
          notes: "",
          grants: [],
          required: [],
          removed: [],
          blocked: null,
          automatic: true,
          minimum: "",
          maximum: ""
        }],
        errors: [],
        failures: [],
        ...changes
      })
    )
  })

it.effect("refuses an update queue written in another format", () =>
  Effect.gen(function*() {
    yield* queued({ format: 2 })

    yield* maintenance(unusedHost, unusedState).pipe(
      expectFailure({ _tag: "HostStateInvalid", message: "Cannot read the application update plan." })
    )
  }).pipe(Effect.scoped, Effect.provide([NodeServices.layer, NodeHttpClient.layerNodeHttp])))

it.effect("records why an automatic update failed and retries it until its last attempt", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    let requests = 0
    const host = {
      project: "envoyos",
      request: () =>
        Effect.suspend(() => {
          requests++
          return Effect.fail(new HostStateInvalid({ message: "Core is restarting." }))
        })
    } as unknown as OperatorHost
    const saved = fs.readFileString("updates.json").pipe(
      Effect.map((text) =>
        JSON.parse(text) as {
          readonly errors: ReadonlyArray<string>
          readonly failures: ReadonlyArray<{ readonly attempts: number; readonly message: string }>
        }
      )
    )
    yield* queued({ failures: [{ digest: "d".repeat(64), attempts: 1, at: 0, message: "Earlier." }] })

    yield* maintenance(host, unusedState).pipe(expectFailure({ _tag: "HostPrecondition" }))

    const failed = yield* saved
    assert.strictEqual(requests, 1)
    assert.deepInclude(failed.failures[0], { attempts: 2, message: "Core is restarting." })
    assert.include(failed.errors[0], "Core is restarting.")

    yield* maintenance(host, unusedState).pipe(expectFailure({ _tag: "HostPrecondition" }))
    assert.strictEqual((yield* saved).failures[0].attempts, 3)
    assert.include((yield* saved).errors[0], "Paused after 3 attempts")

    // The last attempt was used, so the window passes without another try.
    assert.isUndefined(yield* maintenance(host, unusedState))
    assert.strictEqual(requests, 2)
  }).pipe(Effect.scoped, Effect.provide([NodeServices.layer, NodeHttpClient.layerNodeHttp])))
