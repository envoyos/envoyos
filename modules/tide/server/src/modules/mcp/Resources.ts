import { AccountId } from "@envoyos/tide-domain/Ids"
import { KIND_GUIDE } from "@envoyos/tide-domain/suggestions/Kinds"
import * as McpSchema from "effect/ai/McpSchema"
import * as McpServer from "effect/ai/McpServer"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import { MemoryContext } from "../memory/MemoryContext.ts"
import { INSTRUCTIONS } from "./Instructions.ts"
import { McpCaller } from "./McpCaller.ts"

/** @internal */
export const skillNames = ["tide-chat", "tide-cycle", "tide-weekly"] as const

const rules = Effect.fnUntraced(function*(name: string) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  return yield* fs.readFileString(path.join(import.meta.dirname, "../../../assets/rules", `${name}.md`))
})

const KINDS = [
  "# Suggestion kinds",
  "",
  "Each kind, and the fields its draft takes:",
  "",
  ...Object.entries(KIND_GUIDE).map(([kind, guide]) => `- ${kind}: ${guide}`)
].join("\n")

/**
 * What an agent reads besides the tools: tide's safety rules and X's ranking rules (versioned with the server), each
 * suggestion kind's draft, and an account's context as `tide_context_get` writes it.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const Resources = Layer.unwrap(Effect.gen(function*() {
  const algorithm = yield* rules("x-algorithm")
  const safety = yield* rules("safety")
  const context = yield* MemoryContext

  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const skills = yield* Effect.forEach(
    skillNames,
    Effect.fnUntraced(function*(name) {
      const content = yield* fs.readFileString(path.join(import.meta.dirname, "../../../../skills", name, "SKILL.md"))
      return McpServer.resource({
        uri: "tide://skills/" + name,
        name,
        mimeType: "text/markdown",
        content: Effect.succeed(content)
      })
    })
  )

  return Layer.mergeAll(
    Layer.mergeAll(Layer.empty, ...skills),
    McpServer.resource({
      uri: "tide://rules/safety",
      name: "Safety rules",
      description: "What an agent in tide never does, and how it treats what it reads",
      mimeType: "text/markdown",
      content: Effect.succeed([INSTRUCTIONS, safety].join("\n\n"))
    }),
    McpServer.resource({
      uri: "tide://rules/x-algorithm",
      name: "X ranking rules",
      description: "How X ranks posts, what each action is worth, and the rules tide follows from it",
      mimeType: "text/markdown",
      content: Effect.succeed(algorithm)
    }),
    McpServer.resource({
      uri: "tide://guide/kinds",
      name: "Suggestion kinds",
      description: "Each suggestion kind and the fields its draft takes",
      mimeType: "text/markdown",
      content: Effect.succeed(KINDS)
    }),
    McpServer.resource`tide://accounts/${McpSchema.param("id", AccountId)}/context`({
      name: "Account context",
      description: "The account's context, as tide_context_get returns it",
      mimeType: "text/markdown",
      content: Effect.fnUntraced(
        function*(_uri: string, id: AccountId) {
          const { userId } = yield* McpCaller
          return (yield* context.context(userId, { account: id })).text
        },
        Effect.catchTag("NotFound", (error) =>
          // A resource answers with a protocol error: its message names the tools' failure.
          Effect.fail(new McpSchema.InvalidParams({ message: `NotFound: no ${error.resource} ${error.id}` })))
      )
    })
  )
}))
