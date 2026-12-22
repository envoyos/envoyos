import { assert, layer } from "@effect/vitest"
import { installations } from "@envoyos/applications/Schema"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { expectFailure } from "@envoyos/testing/Failures"
import { eq } from "drizzle-orm"
import { Effect, Layer } from "effect"
import { McpClient, McpProtocol } from "effect/ai"
import { FetchHttpClient } from "effect/http"
import { randomUUID } from "node:crypto"

import { asEditor, type Scenario, withReports } from "../fixtures/McpReports.ts"
import { Postgres } from "../setup/Postgres.ts"

const notesGrants = ["mcp.resources", "mcp.skills", "mcp.prompts"]

// Installs Notes with one resource, prompt and skill under the scenario's app id. Slugs are unique, so each case
// installs its own copy.
const installNotes = Effect.fnUntraced(function*(scenario: Scenario) {
  const db = yield* Database
  const slug = "notes-" + scenario.app.slice(0, 8)

  yield* db.insert(installations).values({
    id: scenario.app,
    slug,
    origin: "https://" + slug + ".example.org",
    publisher: "test",
    digest: randomUUID(),
    credential: sha256Base64Url(opaqueToken()),
    grants: notesGrants,
    healthy: true,
    status: "active",
    revision: 1,
    release: {
      version: "1.0.0",
      manifestDigest: "test",
      image: "test",
      apiMajor: 1,
      schema: { min: 1, max: 1 },
      features: ["postgres"],
      manifest: {
        id: "notes",
        name: "Notes",
        description: "Notes",
        version: "1.0.0",
        format: 1,
        capabilities: { required: notesGrants, optional: [] },
        mcp: {
          resources: [{ name: "guide", description: "Guide", text: "Private guide", mimeType: "text/plain" }],
          prompts: [{
            name: "draft",
            description: "Draft",
            template: "Write about {{topic}}{{missing}}",
            arguments: ["topic"]
          }],
          skills: [{
            name: "triage",
            description: "Triage notes",
            instructions: "Review a note",
            files: [{ path: "references/info.md", text: "For review" }]
          }]
        }
      }
    }
  })

  return {
    db,
    content: [slug + ".resource.guide", slug + ".prompt.draft", slug + ".skill.triage"],
    uri: "envoyos://" + scenario.app + "/1/guide",
    skill: "skill://" + scenario.app + "/1/triage/"
  }
})

// Installs Notes and runs `test` as a client granted only its content.
const asNotesReader = Effect.fnUntraced(function*<A, E, R>(
  scenario: Scenario,
  test: (notes: Effect.Success<ReturnType<typeof installNotes>>) => Effect.Effect<A, E, R>
) {
  const notes = yield* installNotes(scenario)
  const reader = yield* scenario.connect({
    discovery: "direct",
    ongoing: true,
    grants: [],
    scopes: [{ app: scenario.app, revision: 1, resources: false, prompts: false, content: notes.content }]
  })

  return yield* test(notes).pipe(Effect.provide(
    McpClient.layerHttp({
      protocol: McpProtocol.v2026_07_28,
      name: "reader",
      extensions: { skills: true },
      version: "1",
      url: scenario.url,
      headers: { authorization: "Bearer " + reader.token }
    }).pipe(Layer.provide(FetchHttpClient.layer))
  ))
})

layer(Postgres.layer, { timeout: "90 seconds" })("MCP app content", (it) => {
  it.effect("serves granted app resources and skill files to a client without tools", () =>
    withReports((scenario) =>
      asNotesReader(scenario, ({ uri, skill }) =>
        Effect.gen(function*() {
          const client = yield* McpClient.McpClient

          assert.isEmpty(yield* client.listTools())
          assert.include(JSON.stringify(yield* client.readResource({ uri })), "Private guide")
          assert.lengthOf(yield* client.listSkills(), 1)
          assert.include(
            JSON.stringify(yield* client.readResource({ uri: skill + "references/info.md" })),
            "For review"
          )
        }))
    ))

  it.effect("renders a granted prompt and leaves an undeclared placeholder empty", () =>
    withReports((scenario) =>
      asNotesReader(scenario, () =>
        Effect.gen(function*() {
          const client = yield* McpClient.McpClient
          const [prompt] = yield* client.listPrompts()

          const rendered = JSON.stringify(yield* client.getPrompt({ prompt, arguments: { topic: "rivers" } }))

          assert.include(rendered, "Write about rivers")
          assert.notInclude(rendered, "undefined")
        }))
    ))

  it.effect("refuses app content granted for an earlier installation revision", () =>
    withReports((scenario) =>
      asNotesReader(scenario, ({ db, uri, skill }) =>
        Effect.gen(function*() {
          const client = yield* McpClient.McpClient

          yield* db.update(installations).set({ revision: 2 }).where(eq(installations.id, scenario.app))

          const staleResource = yield* client.readResource({ uri }).pipe(expectFailure({ _tag: "McpClientError" }))
          assert.containsSubset(staleResource.reason, { _tag: "HttpError", status: 403 })
          const staleSkill = yield* client.getSkill({ uri: skill + "SKILL.md" }).pipe(
            expectFailure({ _tag: "McpClientError" })
          )
          assert.containsSubset(staleSkill.reason, { _tag: "HttpError", status: 403 })
          const stalePrompts = yield* client.listPrompts().pipe(expectFailure({ _tag: "McpClientError" }))
          assert.containsSubset(stalePrompts.reason, { _tag: "HttpError", status: 403 })
        }))
    ))

  it.effect("hides ungranted app content and the resources tool from a client", () =>
    withReports((scenario) =>
      Effect.gen(function*() {
        const { uri, skill } = yield* installNotes(scenario)

        yield* asEditor(scenario, () =>
          Effect.gen(function*() {
            const client = yield* McpClient.McpClient
            const tools = yield* client.listTools()

            assert.isEmpty(yield* client.listResources())
            const hiddenResource = yield* client.readResource({ uri }).pipe(expectFailure({ _tag: "McpClientError" }))
            assert.containsSubset(hiddenResource.reason, { _tag: "ProtocolError", code: -32602 })
            const hiddenSkill = yield* client.readResource({ uri: skill + "references/info.md" }).pipe(
              expectFailure({ _tag: "McpClientError" })
            )
            assert.containsSubset(hiddenSkill.reason, { _tag: "ProtocolError", code: -32602 })
            assert.isEmpty(yield* client.listPrompts())
            assert.isFalse(tools.some((item) => item.name === "workspace.resources"))
          }))
      })
    ))
})
