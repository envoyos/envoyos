import { NodeServices } from "@effect/platform-node"
import { assert, describe, it } from "@effect/vitest"
import { Effect, FileSystem, Path } from "effect"
import { parse } from "yaml"

import { readPins } from "../distribution/Images.ts"
import { generateStacks } from "../topology/Command.ts"
import { render } from "../topology/Render.ts"
import { stacks } from "../topology/Services.ts"

type ComposeService = Record<string, unknown> & {
  readonly logging?: { readonly options?: Record<string, string> }
  readonly healthcheck?: { readonly interval?: string }
  readonly security_opt?: ReadonlyArray<string>
}

const renderAll = Effect.gen(function*() {
  const pins = yield* readPins

  return stacks.map((stack) => ({
    stack,
    services: (parse(render(stack, pins)) as { services: Record<string, ComposeService> }).services
  }))
})

describe("topology", () => {
  it.effect("hardens and limits every long-running service in every stack", () =>
    Effect.gen(function*() {
      let checked = 0

      for (const { stack, services } of yield* renderAll) {
        for (const service of stack.services) {
          if (service.lifetime !== "long") continue

          const compose = services[service.name]!
          const where = stack.file + " " + service.name
          assert.isDefined(compose.logging?.options?.["max-size"], where + " rotates no logs")
          assert.isDefined(compose.mem_limit, where + " has no memory limit")
          assert.isDefined(compose.pids_limit, where + " has no process limit")
          assert.isDefined(compose.stop_grace_period, where + " has no stop grace period")
          assert.include(compose.security_opt ?? [], "no-new-privileges:true", where + " may gain privileges")
          if (!("none" in service.probe)) assert.strictEqual(compose.healthcheck?.interval, "60s", where)
          checked++
        }
      }

      assert.isAtLeast(checked, 7)
    }).pipe(Effect.provide(NodeServices.layer)))

  it.effect("gives server, edge and postgres the same hardening in every target", () =>
    Effect.gen(function*() {
      const keys = [
        "read_only",
        "cap_drop",
        "cap_add",
        "security_opt",
        "tmpfs",
        "logging",
        "mem_limit",
        "pids_limit",
        "restart",
        "stop_grace_period",
        "healthcheck"
      ]
      const all = yield* renderAll
      const installer = all.find(({ stack }) => stack.file === "infrastructure/portable/compose.yaml")
      const dokploy = all.find(({ stack }) => stack.file === "infrastructure/dokploy/compose.yaml")
      assert.isDefined(installer)
      assert.isDefined(dokploy)

      for (const name of ["server", "edge", "postgres"]) {
        const hardening = (service: ComposeService) =>
          Object.fromEntries(keys.filter((key) => key in service).map((key) => [key, service[key]]))

        const managed: ComposeService | undefined = dokploy.services[name]
        const portable: ComposeService | undefined = installer.services[name]
        assert.isDefined(managed, name)
        assert.isDefined(portable, name)

        assert.deepStrictEqual(hardening(managed), hardening(portable), name)
      }
    }).pipe(Effect.provide(NodeServices.layer)))

  it.effect("fails the check with a diff when a checked-in stack drifts", () =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped()
      const pins = yield* readPins

      for (const stack of stacks) {
        yield* fs.makeDirectory(path.join(root, path.dirname(stack.file)), { recursive: true })
        yield* fs.writeFileString(path.join(root, stack.file), render(stack, pins))
      }
      assert.deepStrictEqual(yield* generateStacks(root, true), [])

      const dokploy = stacks.find((stack) => stack.target === "dokploy")!
      const drifted = dokploy.file
      yield* fs.writeFileString(path.join(root, drifted), render(dokploy, pins) + " ")
      const error = yield* Effect.flip(generateStacks(root, true))
      if (error._tag !== "TopologyStale") return assert.fail("Expected TopologyStale, got " + error._tag)

      assert.deepStrictEqual(error.files, [drifted])
      assert.include(error.diff, "+++ " + drifted)
      assert.include(error.diff, "- \" \"")
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))
})
