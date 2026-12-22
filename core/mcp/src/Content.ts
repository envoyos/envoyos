/**
 * Add signed content to Effect's registry when an approved installation is first used.
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { Context, Deferred, Effect, Layer, Schema, Semaphore } from "effect"
import { McpServer } from "effect/ai"

import { Current, recheck } from "./Access.ts"
import { catalogue } from "./Installed.ts"
import { unavailable } from "./Invocation.ts"

type Entry = Exclude<Effect.Success<ReturnType<typeof catalogue>>[number], { kind: "Tool" | "Setup" }>

function declaration(entry: Entry) {
  const { app, revision, name, description } = entry
  const path = app + "/" + revision + "/" + entry.item.name
  switch (entry.kind) {
    case "Resource":
      return McpServer.resource({
        uri: "envoyos://" + path,
        name,
        description,
        mimeType: entry.item.mimeType,
        content: Effect.succeed(entry.item.text)
      })
    case "Skill":
      return McpServer.skill({
        uri: "skill://" + path + "/SKILL.md",
        files: {
          "SKILL.md": "---\nname: " + entry.item.name + "\ndescription: " + JSON.stringify(description) + "\n---\n\n" +
            entry.item.instructions,
          ...Object.fromEntries((entry.item.files ?? []).map((file) => [file.path, file.text]))
        }
      })
    case "Prompt": {
      const parameters: Record<string, typeof Schema.String> = Object.fromEntries(
        entry.item.arguments.map((key) => [key, Schema.String.check(Schema.isMaxLength(2048))])
      )
      return McpServer.prompt({
        name: name + "." + app + "." + revision,
        description,
        parameters,
        content: (values) =>
          Effect.succeed(
            entry.item.template.replace(/\{\{([a-z][a-z0-9_]*)\}\}/g, (_, key: string) => values[key] ?? "")
          )
      })
    }
  }
}

/**
 * Builds `attach`, a layer that hands the running MCP server to the registry, and `prepare`, which registers the
 * installed resources, prompts and skills a client's scopes select the first time any client selects them, and
 * returns the content keys those scopes may see. Each registration rechecks the client when it is read.
 * @internal
 */
export const contentRegistry = Effect.gen(function*() {
  const db = yield* Database
  const ready = yield* Deferred.make<McpServer.McpServer["Service"]>()
  const lock = yield* Semaphore.make(1)
  const registered = new Set<string>()
  const attach = Layer.effectDiscard(Effect.gen(function*() {
    yield* Deferred.succeed(ready, yield* McpServer.McpServer)
  }))
  const prepare = Effect.fnUntraced(function*(scopes: Current["Service"]["scopes"]) {
    const visible = new Set<string>()

    if (!scopes.some((scope) => scope.content?.length)) return visible

    const registry = yield* Deferred.await(ready)
    const entries = yield* db.transaction(catalogue)

    for (const entry of entries) {
      if (entry.kind === "Tool" || entry.kind === "Setup") continue

      const { app, revision, name } = entry
      const key = app + "/" + revision + "/" + name

      if (!scopes.some((scope) => scope.app === app && scope.revision === revision && scope.content?.includes(name))) {
        continue
      }

      visible.add(key)

      if (registered.has(key)) continue

      yield* lock.withPermits(1)(Effect.gen(function*() {
        if (registered.has(key)) return

        const gate = McpServer.visibility(({ method }) =>
          Effect.gen(function*() {
            const identity = yield* Effect.serviceOption(Current)

            if (identity._tag === "None" || !identity.value.content.has(key)) return false

            // A list visits every registration. Its visibility snapshot was built once for this request.
            if (!method.endsWith("/list")) yield* recheck(identity.value).pipe(Effect.provideService(Database, db))

            return true
          }).pipe(Effect.mapError(unavailable))
        )

        // Don't capture the first caller's request services in a shared registration.
        yield* declaration(entry).pipe(
          // oxlint-disable-next-line envoyos/no-call-provide -- Each entry registers once, behind its own gate.
          Layer.provide(gate.layer),
          Layer.build,
          Effect.scoped,
          Effect.updateContext((_: Context.Context<never>) => Context.make(McpServer.McpServer, registry))
        )

        registered.add(key)
      }))
    }

    return visible
  })

  return { attach, prepare }
})
