/**
 * The host environment: parsing `.env`, resolving hosts and limits, and keeping credentials in their own files.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, FileSystem, Path, Redacted } from "effect"

import { composeEnvironment, readEnvironment, resolveEnvironment, validateEnvironment } from "../src/Environment.ts"
import { addresses } from "../src/Setup.ts"

layer(NodeServices.layer)("Environment", (it) => {
  it.effect("keeps provider credentials and inactive app files out of the edge configuration", () =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const directory = "research/scratchpad"
      yield* fs.makeDirectory(directory, { recursive: true })
      const root = yield* fs.makeTempDirectoryScoped({ directory, prefix: "host-" })
      const input = "OS_DOMAIN=test.example.org\nOS_NAME='Studio 42'\n"

      yield* fs.makeDirectory(path.join(root, "env"))
      yield* fs.writeFileString(path.join(root, ".env"), input)
      yield* fs.writeFileString(path.join(root, "env/infrastructure.env"), "AXIOM_TOKEN=private\n")
      yield* fs.writeFileString(path.join(root, "env/tide.env"), "TIDE_NAME=Social\nTIDE_AUDIT_IP_SALT=internal\n")

      const source = yield* readEnvironment(root)
      const initial = composeEnvironment(source)
      assert.strictEqual(initial.edge, "OS_DOMAIN=test.example.org\nOS_NAME=Studio 42\n")
      assert.notInclude(Redacted.value(initial.server), "TIDE_AUDIT_IP_SALT")
      assert.include(Redacted.value(initial.server), "AXIOM_TOKEN=private")
      yield* readEnvironment(root, input + "OS_NAME=Duplicate\n").pipe(
        expectFailure({ _tag: "HostStateInvalid", file: ".env" })
      )

      const project = "os-0123456789abcdef"
      const defaults = { ...Redacted.value(source), OS_UPDATE_FEED: "https://example.org/feed" }
      const host = yield* resolveEnvironment(project, Redacted.make(defaults))
      assert.strictEqual(host.home, "test.example.org")
      assert.equal(host.platformConnections, 24)
      assert.deepStrictEqual(host.httpsHosts, [])
      const local = { ...defaults, OS_HTTPS: "managed", OS_DOMAIN: "workspace.localhost" }
      const privateHost = yield* resolveEnvironment(project, Redacted.make(local))
      assert.deepStrictEqual(privateHost.httpsHosts, addresses(local.OS_DOMAIN, false))
      for (const invalid of [{ OS_HTTPS: "external" }, { OS_HOME_SUBDOMAIN: "home" }, { OS_HTTPS_APPS: "app" }]) {
        const error = yield* resolveEnvironment(project, Redacted.make({ ...local, ...invalid })).pipe(
          expectFailure({ _tag: "HostStateInvalid", file: ".env" })
        )
        assert.include(error.message, "private setup hostname")
      }
      const monitored = { ...defaults, OS_HEARTBEAT_URL: "https://monitor.example/ping/1" }
      yield* resolveEnvironment(project, Redacted.make(monitored))
      assert.notInclude(Redacted.value(composeEnvironment(Redacted.make(monitored)).server), "OS_HEARTBEAT_URL")
      yield* resolveEnvironment(project, Redacted.make({ ...monitored, OS_HEARTBEAT_URL: "http://monitor.example" }))
        .pipe(
          expectFailure({ _tag: "HostStateInvalid", message: "OS_HEARTBEAT_URL must be an HTTPS URL." })
        )
      const managed = { ...defaults, OS_HTTPS: "managed", OS_HTTPS_APPS: "tide" }
      const secure = yield* resolveEnvironment(project, Redacted.make(managed))
      assert.deepStrictEqual(secure.httpsHosts, [...addresses(host.config.domain, false), "tide.test.example.org"])
      assert.notInclude(composeEnvironment(Redacted.make(managed)).edge, "OS_HTTPS")
      for (const labels of ["api", "a,b,a", "foo.test", "foo\nlocalhost"]) {
        const error = yield* resolveEnvironment(project, Redacted.make({ ...managed, OS_HTTPS_APPS: labels })).pipe(
          expectFailure({ _tag: "HostStateInvalid", file: ".env" })
        )
        assert.include(error.message, "OS_HTTPS_APPS")
      }
      assert.deepStrictEqual(host.limits, {
        OS_LOG_MAX_SIZE_MB: 10,
        OS_LOG_MAX_FILES: 3,
        OS_VALKEY_MEMORY_MB: 128,
        OS_BACKUP_ZONE: "UTC",
        OS_BACKUP_HOUR: 3
      })
      // TZ reads only IANA names. Intl alone would also accept an offset.
      for (const zone of ["+05:30", "Mars/Olympus"]) {
        yield* resolveEnvironment(project, Redacted.make({ ...defaults, OS_BACKUP_ZONE: zone })).pipe(
          expectFailure({ _tag: "HostStateInvalid", file: ".env" })
        )
      }

      const custom = yield* validateEnvironment(Redacted.make({
        ...defaults,
        OS_HOME_SUBDOMAIN: "home",
        DATABASE_POOL_MAX: "16",
        OS_LOG_MAX_SIZE_MB: "25",
        OS_LOG_MAX_FILES: "5",
        OS_VALKEY_MEMORY_MB: "512",
        OS_BACKUP_ZONE: "Asia/Kolkata",
        OS_BACKUP_HOUR: "0",
        BACKUP_BUCKET: "private-archive",
        BACKUP_ENDPOINT: "https://objects.example.org",
        BACKUP_ACCESS_KEY_ID: "test",
        BACKUP_SECRET_ACCESS_KEY: "archive-only",
        BACKUP_OBJECT_ENDPOINT: "https://objects.example.org",
        BACKUP_OBJECT_BUCKET: "product-files",
        BACKUP_OBJECT_ACCESS_KEY_ID: "test",
        BACKUP_OBJECT_SECRET_ACCESS_KEY: "reader-only",
        HTTP_LOG_MODE: "failures"
      }))
      const next = yield* resolveEnvironment(project, custom)
      const output = composeEnvironment(custom)
      assert.strictEqual(next.home, "home.test.example.org")
      assert.equal(next.platformConnections, 32)
      assert.deepStrictEqual(next.limits, {
        OS_LOG_MAX_SIZE_MB: 25,
        OS_LOG_MAX_FILES: 5,
        OS_VALKEY_MEMORY_MB: 512,
        OS_BACKUP_ZONE: "Asia/Kolkata",
        OS_BACKUP_HOUR: 0
      })
      assert.include(Redacted.value(output.server), "HTTP_LOG_MODE=failures")
      assert.notInclude(output.edge, "HTTP_LOG_MODE")
      assert.include(Redacted.value(output.backup), "BACKUP_SECRET_ACCESS_KEY=archive-only")
      assert.notInclude(Redacted.value(output.server), "archive-only")
      assert.notInclude(output.edge, "archive-only")
      assert.include(Redacted.value(output.backup), "BACKUP_OBJECT_SECRET_ACCESS_KEY=reader-only")
      assert.notInclude(Redacted.value(output.server), "reader-only")
      assert.notInclude(output.edge, "reader-only")

      for (
        const [change, subject] of [
          [{ RESTORE_OBJECT_BUCKET: "replacement" }, "restore-files"],
          [{ BACKUP_OBJECT_BUCKET: "private-archive" }, "object backups"],
          [{ BACKUP_MAX_MB: "0" }, "BACKUP_MAX_MB"],
          [{ STORAGE_BUCKET: "private-archive" }, "object backups"]
        ] as const
      ) {
        const error = yield* validateEnvironment(Redacted.make({ ...Redacted.value(custom), ...change })).pipe(
          expectFailure({ _tag: "HostStateInvalid", file: ".env" })
        )
        assert.include(error.message, subject)
      }

      for (const key of Object.keys(next.limits)) {
        assert.notInclude(output.edge, key)
        assert.notInclude(Redacted.value(output.server), key)

        const error = yield* resolveEnvironment(
          project,
          Redacted.make({ ...defaults, [key]: key === "OS_BACKUP_HOUR" ? "24" : "0" })
        ).pipe(
          expectFailure({ _tag: "HostStateInvalid", file: ".env" })
        )
        assert.include(error.message, key)
      }
    }))
})
