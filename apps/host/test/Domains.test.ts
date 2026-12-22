/**
 * Tests domain changes: DNS review and rollback, the private domain journal and the listener containers.
 */
import { NodeHttpClient, NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { hostsFor, problem, recordsFor } from "@envoyos/protocol/Domains"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { ConfigProvider, Effect, FileSystem, Layer, Redacted } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { randomUUID } from "node:crypto"
import process from "node:process"

import type { OperatorHost } from "../src/AppOperator.ts"
import { addressIssue, type DnsEdit, reconcileDns, reviewDns } from "../src/DomainDns.ts"
import { controlRouting, listener, startConnector } from "../src/DomainProxy.ts"
import { runDomain } from "../src/Domains.ts"
import { RemoteUnavailable } from "../src/HostError.ts"

const before = {
  domain: "workspace.localhost",
  subdomain: false,
  target: "existing",
  transport: "managed" as const,
  wildcard: false
}
const next = { ...before, domain: "os.example.org", subdomain: true, target: "192.0.2.11" }

it("requires every installed address and limits the public certificate listener to reviewed names", () => {
  const names = hostsFor(next, ["tide"])
  assert.deepStrictEqual(
    names,
    ["home", "api", "console", "share", "mcp", "tide"].map((label) => label + ".os.example.org")
  )
  assert.deepStrictEqual(recordsFor(next, ["tide"]).map((item) => item.name), names)
  assert.include(listener(names), "tide.os.example.org")
  assert.notInclude(listener(names), "localhost")
  assert.isUndefined(problem(before, next, ["tide"]))
  for (const domain of ["os.test", "localhost", "bad..org", "https://os.example.org", "a.example.org\n"]) {
    assert.isString(problem(before, { ...next, domain }, []))
  }
  assert.isString(problem(before, next, ["home"]))
  assert.isString(problem(before, { ...next, wildcard: true }, []))
  assert.deepStrictEqual(
    recordsFor({ ...next, transport: "proxy", wildcard: true, subdomain: false }, ["tide"]).map((row) => row.name),
    [next.domain, "*." + next.domain]
  )
  assert.isUndefined(addressIssue("api", ["2001:db8::1"], "2001:db8:0:0::1"))
  assert.isString(problem(next, { ...next, domain: "example.org", transport: "proxy", wildcard: true }, []))
  assert.include(addressIssue("api", [], next.target)!, "DNS")
  assert.include(addressIssue("api", [next.target, "2001:db8::1"], next.target)!, "AAAA")
})

it.effect("never writes before approval and leaves changed or unrelated DNS records alone during rollback", () =>
  Effect.gen(function*() {
    type RecordValue = NonNullable<typeof DnsEdit.Type.before>
    const old: RecordValue = {
      id: "a".repeat(32),
      name: "api." + next.domain,
      type: "A",
      content: "192.0.2.7",
      proxied: false,
      comment: null,
      ttl: 300,
      modified_on: "initial"
    }
    const records = new Map([[old.name, old]])
    const writes: Array<string> = []
    const client = {
      read: (name: string) => Effect.sync(() => Array.from(records.values()).filter((row) => row.name === name)),
      send: (path: string, method = "GET", body?: object) => Effect.sync(() => {
        writes.push(method)
        const row = Array.from(records.values()).find((row) => "/" + row.id === path)
        if (method === "DELETE" && row) return records.delete(row.name)
        const updated = { ...row ?? { ...old, id: String(writes.length).padStart(32, "0") }, ...body }
        records.set(updated.name, updated)
        return updated
      })
    }
    const edits = yield* reviewDns(client, next, ["tide"])
    assert.lengthOf(edits, 6)
    assert.lengthOf(writes, 0)
    records.set(old.name, { ...old, modified_on: "other" })
    yield* reconcileDns(client, "move", edits, false).pipe(expectFailure({ _tag: "ReviewChanged" }))
    records.set(old.name, old)
    yield* reconcileDns(client, "move", edits, false)
    const tide = "tide." + next.domain
    records.set(tide, { ...records.get(tide)!, content: "192.0.2.9" })
    assert.deepStrictEqual(yield* reconcileDns(client, "move", edits, true), [tide])
    assert.strictEqual(records.get(tide)?.content, "192.0.2.9")
    assert.strictEqual(records.get(old.name)?.content, old.content)
    assert.strictEqual(records.size, 2)
    const denial = { ...client, read: () => Effect.fail(new RemoteUnavailable({ message: "Denied.", url: "test:" })) }
    yield* reviewDns(denial, next, ["tide"]).pipe(expectFailure({ _tag: "RemoteUnavailable", url: "test:" }))
  }))

it.effect("stores the domain journal as private JSON without a key beside it", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const directory = "research/scratchpad"
    const cwd = process.cwd()

    yield* fs.makeDirectory(directory, { recursive: true })
    const root = yield* fs.makeTempDirectoryScoped({ directory, prefix: "domains-" })
    yield* Effect.acquireRelease(Effect.sync(() => process.chdir(root)), () => Effect.sync(() => process.chdir(cwd)))

    const unexpected = Effect.die("Unexpected host call")
    const host: OperatorHost = {
      project: "os-0123456789abcdef",
      domain: "workspace.localhost",
      issuer: "https://api.workspace.localhost",
      managed: true,
      server: "",
      backup: unexpected,
      https: unexpected,
      edge: unexpected,
      postgres: unexpected,
      request: () => Effect.succeed([])
    }

    // The move fails later at the DNS check. The journal is already written by then.
    yield* runDomain(host, OwnerId.make(randomUUID()), {
      action: "domain",
      step: "stage",
      operation: randomUUID(),
      current: hostsFor(before)[0],
      address: { ...next, domain: "os.invalid.example.org" },
      labels: []
    }).pipe(expectFailure({ _tag: "RemoteUnavailable" }))

    const journal = yield* fs.stat("domain.pending")
    assert.strictEqual(journal.mode & 0o777, 0o600)
    assert.strictEqual(JSON.parse(yield* fs.readFileString("domain.pending")).status.address.target, next.target)
    assert.isFalse(yield* fs.exists("domain.key"))
  }).pipe(
    Effect.scoped,
    Effect.provide([
      NodeServices.layer,
      NodeHttpClient.layerNodeHttp,
      ConfigProvider.layer(ConfigProvider.fromUnknown({ OS_DOMAIN: "workspace.localhost" }))
    ])
  ))

// Route every docker call to a script that logs its argv and answers like a host with one stopped listener.
const fakeDocker = (directory: string) =>
  Layer.effect(
    ChildProcessSpawner.ChildProcessSpawner,
    Effect.gen(function*() {
      const real = yield* ChildProcessSpawner.ChildProcessSpawner

      return ChildProcessSpawner.make((command) =>
        real.spawn(
          command._tag === "StandardCommand" && command.command === "docker"
            ? ChildProcess.make(directory + "/docker", command.args, command.options)
            : command
        )
      )
    })
  ).pipe(Layer.provideMerge(NodeServices.layer))

it.effect("bounds the tunnel and listener containers and stops them with the stack", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const project = "os-0123456789abcdef"
    const directory = yield* fs.makeTempDirectoryScoped()
    const listenerId = "a".repeat(64)
    yield* fs.writeFileString(
      directory + "/docker",
      `#!/bin/sh
printf '%s\\n' "$*" >>"${directory}/calls"
case "$*" in
  "volume inspect"*) echo ${project}.tunnel-0123 ;;
  *"envoyos.routing --format"*) printf '%s ${project}.https\\n%s os-other.https\\n' ${listenerId} ${"b".repeat(64)} ;;
  "run --rm"*) cat >/dev/null ;;
esac
`,
      { mode: 0o755 }
    )
    const host: OperatorHost = {
      project,
      domain: "os.example.org",
      issuer: "https://api.os.example.org",
      managed: true,
      server: "",
      backup: Effect.die("Unexpected host call"),
      https: Effect.die("Unexpected host call"),
      edge: Effect.succeed("e".repeat(64)),
      postgres: Effect.die("Unexpected host call"),
      request: () => Effect.die("Unexpected host call")
    }
    const tunnel = { ...next, transport: "tunnel" as const, target: "0123.cfargotunnel.com" }

    yield* Effect.gen(function*() {
      yield* startConnector(host, tunnel, Redacted.make("token"))
      yield* controlRouting(project, "stop")
    }).pipe(Effect.provide(fakeDocker(directory)))

    const calls = (yield* fs.readFileString(directory + "/calls")).trim().split("\n")
    const run = calls.find((call) => call.startsWith("run -d"))
    assert.include(run, "--memory 128m")
    assert.include(run, "--pids-limit 64")
    assert.include(run, "--log-opt max-size=10m --log-opt max-file=3")
    assert.strictEqual(calls.at(-1), "stop " + listenerId)
  }).pipe(
    Effect.scoped,
    Effect.provide([
      NodeServices.layer,
      NodeHttpClient.layerNodeHttp,
      ConfigProvider.layer(ConfigProvider.fromUnknown({
        OS_INSTALL_METHOD: "portable",
        CADDY_IMAGE: "caddy",
        CLOUDFLARED_IMAGE: "cloudflared"
      }))
    ])
  ))
