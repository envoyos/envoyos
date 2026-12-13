import * as McpServer from "effect/ai/McpServer"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

/**
 * The three ways an agent works with tide, each loading its skill.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const Prompts = Layer.mergeAll(
  McpServer.prompt({
    name: "tide_cycle",
    title: "Run a cycle",
    description: "Learn from the owner's feedback, read what is new and leave suggestions",
    content: () =>
      Effect.succeed(
        "Run a tide cycle. Follow the `tide-cycle` skill; if it isn't installed, read `tide://rules/safety` and\n" +
          "start with `tide_cycle_start`."
      )
  }),
  McpServer.prompt({
    name: "tide_chat",
    title: "Talk about the accounts",
    description: "Draft, remember and answer with the owner",
    content: () =>
      Effect.succeed("Talk with the owner about their X accounts through tide.\nFollow the `tide-chat` skill.")
  }),
  McpServer.prompt({
    name: "tide_weekly",
    title: "Weekly review",
    description: "What worked this week, lessons and next week's focus",
    content: () => Effect.succeed("Run tide's weekly review.\nFollow the `tide-weekly` skill.")
  })
)
