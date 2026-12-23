import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import * as Bindings from "@envoyos/integrations/Bindings"
import * as Catalogue from "@envoyos/integrations/Catalogue"
import { disconnect as disconnectConnection } from "@envoyos/integrations/connections/Disconnect"
import { discoverTargets } from "@envoyos/integrations/connections/Discovery"
import { list as listConnections } from "@envoyos/integrations/connections/Metadata"
import { importOpenApi } from "@envoyos/integrations/connections/OpenApi"
import * as Approvals from "@envoyos/integrations/executions/Approvals"
import * as Invoke from "@envoyos/integrations/executions/Invoke"
import * as Sweep from "@envoyos/integrations/executions/Sweep"
import { connections, executions } from "@envoyos/integrations/Schema"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { eq } from "drizzle-orm"
import { Clock, Effect, Redacted } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { invocation, type Receiver, withProviders } from "../fixtures/ConnectedAccounts.ts"
import { Postgres } from "../setup/Postgres.ts"

const library = (key: string) => ({
  namespace: "library",
  label: "Library",
  key: Redacted.make(key),
  server: "https://library.example.com/v1",
  selected: ["book", "edit"],
  document: {
    openapi: "3.1.0",
    security: [{ library: [] }],
    components: {
      securitySchemes: { library: { type: "apiKey", in: "header", name: "X-Library-Key" } },
      schemas: { update: { type: "object", required: ["title"], properties: { title: { type: "string" } } } }
    },
    paths: {
      "/books/{id}": {
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        get: { operationId: "book", parameters: [{ name: "q", in: "query", schema: { type: "string" } }] },
        patch: {
          operationId: "edit",
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/update" } } }
          }
        }
      }
    }
  }
})

const libraryOperations = ["openapi.library.book", "openapi.library.edit"]

// Imports the library API with an API key.
const importedLibrary = Effect.fnUntraced(function*(receiver: Receiver) {
  const input = library(receiver.key)
  const account = yield* importOpenApi(receiver.owner, input)

  return { input, account }
})

// Binds alpha to both library operations on the reviewed server.
const boundLibrary = Effect.fnUntraced(function*(receiver: Receiver) {
  const { owner } = receiver
  const context = yield* importedLibrary(receiver)

  yield* discoverTargets(owner, context.account.id, "server")

  const grant = {
    app: "alpha",
    kind: "server",
    connection: context.account.id,
    slot: "books",
    environment: "development" as const,
    target: "https://library.example.com",
    operations: libraryOperations
  }
  const binding = yield* Bindings.assign(owner, grant)
  const read = (id: string, q: string) =>
    Invoke.invoke(owner, "alpha", { ...invocation(binding, libraryOperations[0]), input: { id, q } })
  const write = invocation(binding, libraryOperations[1])

  return { ...context, grant, binding, read, write }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Imported APIs", (it) => {
  it.effect("requires a fresh sign-in to import an API", () =>
    withProviders(({ owner, key }) =>
      importOpenApi({ ...owner, fresh: false }, library(key)).pipe(
        expectFailure({ _tag: "FreshSignInRequired" })
      )
    ))

  it.effect("refuses an imported API on a loopback server", () =>
    withProviders(({ owner, key }) =>
      importOpenApi(owner, { ...library(key), server: "https://127.0.0.1" }).pipe(
        expectFailure({ _tag: "IntegrationError", reason: "Invalid" })
      )
    ))

  it.effect("refuses an import that selects an operation the document lacks", () =>
    withProviders(({ owner, key }) =>
      importOpenApi(owner, { ...library(key), selected: ["missing"] }).pipe(
        expectFailure({ _tag: "IntegrationError", reason: "Invalid" })
      )
    ))

  it.effect("refuses importing the same API twice", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { input } = yield* importedLibrary(receiver)

        yield* importOpenApi(receiver.owner, input).pipe(
          expectFailure({ _tag: "IntegrationError", reason: "Conflict" })
        )
      })
    ))

  it.effect("lists imported operations only to their owner and never shows the key", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner, key } = receiver
        const { account } = yield* importedLibrary(receiver)

        // Stored routes carry their format, so a later release can tell which shape a deployed row holds.
        const [stored] = yield* (yield* Database).select({ routes: connections.routes }).from(connections).where(
          eq(connections.id, account.id)
        )
        assert.deepStrictEqual(stored.routes?.map((route) => route.format), [1, 1])

        const catalogue = yield* Catalogue.imported(owner.owner)

        assert.lengthOf(catalogue, 2)
        assert.isEmpty(yield* Catalogue.imported(OwnerId.make(randomUUID())))
        assert.notInclude(JSON.stringify(yield* listConnections(owner.owner)), key)
        assert.include(
          JSON.stringify(yield* Catalogue.describe(libraryOperations[0], undefined, catalogue)),
          "properties"
        )
      })
    ))

  it.effect("offers the selected operations on the reviewed server", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { account } = yield* importedLibrary(receiver)

        const page = yield* discoverTargets(receiver.owner, account.id, "server")

        assert.sameMembers(page.targets[0].allowedOperations!, libraryOperations)
      })
    ))

  it.effect("refuses to bind an operation the import does not define", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { grant } = yield* boundLibrary(receiver)

        yield* Bindings.assign(receiver.owner, { ...grant, slot: "forged", operations: ["openapi.library.forged"] })
          .pipe(expectFailure({ _tag: "IntegrationError", reason: "UnsupportedScope" }))
      })
    ))

  it.effect("refuses path parameters that leave their segment", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { read } = yield* boundLibrary(receiver)

        yield* read("..", "").pipe(expectFailure({ _tag: "ProviderError", reason: "Invalid" }))
        yield* read("42/../admin", "").pipe(expectFailure({ _tag: "ProviderError", reason: "Invalid" }))
      })
    ))

  it.effect("sends query values encoded to the reviewed host", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { read } = yield* boundLibrary(receiver)

        assert.deepStrictEqual((yield* read("42", "author & title")).data, { book: "Dune", query: "author & title" })
      })
    ))

  it.effect("fails a call that the server redirects", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { read } = yield* boundLibrary(receiver)

        assert.strictEqual((yield* read("42", "redirect")).receipt.state, "failed")
      })
    ))

  it.effect("refuses a request body that misses a required field", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { write } = yield* boundLibrary(receiver)

        yield* Invoke.invoke(receiver.owner, "alpha", { ...write, input: { id: "42", body: {} } }).pipe(
          expectFailure({ _tag: "ProviderError", reason: "Invalid" })
        )
      })
    ))

  it.effect("sends an imported write only after its approval", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner, writes } = receiver
        const { write, binding } = yield* boundLibrary(receiver)

        const { receipt } = yield* Invoke.invoke(owner, "alpha", {
          ...write,
          input: { id: "42", body: { title: "New title" } }
        })

        assert.strictEqual(receipt.state, "pending")
        assert.isEmpty(writes)

        yield* Approvals.decide(owner, receipt.id, { digest: receipt.digest, action: "approve" })
        yield* Approvals.resume(owner, "alpha", binding.id, receipt.id, "app")

        assert.deepStrictEqual(writes, [JSON.stringify({ title: "New title" })])
      })
    ))

  it.effect("fails an imported call that was interrupted while running", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { account, grant, binding } = yield* boundLibrary(receiver)
        const db = yield* Database
        const started = yield* Clock.currentTimeMillis
        const [interrupted] = yield* db.insert(executions).values({
          owner: receiver.owner.owner,
          app: "alpha",
          binding: binding.id,
          revision: binding.revision,
          connection: account.id,
          target: grant.target,
          operation: libraryOperations[0],
          key: randomUUID(),
          digest: randomUUID(),
          state: "running",
          source: "app",
          started,
          updated: started,
          trace: randomUUID(),
          attempts: 1
        }).returning()

        yield* TestClock.adjust("121 seconds")
        yield* Sweep.sweep

        const [swept] = yield* db.select({ state: executions.state }).from(executions).where(
          eq(executions.id, interrupted.id)
        )
        assert.strictEqual(swept.state, "failed")
      })
    ))

  it.effect("removes the imported catalogue and denies calls once the API disconnects", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { account, read } = yield* boundLibrary(receiver)

        yield* disconnectConnection(owner, account.id)

        assert.isEmpty(yield* Catalogue.imported(owner.owner))
        yield* read("42", "").pipe(expectFailure({ _tag: "IntegrationError", reason: "Denied" }))
      })
    ))
})
