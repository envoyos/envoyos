/**
 * What the setup shows for each step, in order: its name, its one line of help, its mark and the state of the server
 * steps behind it. Home's setup and Console's services read the same list.
 * @stability unstable
 * @since 0.0.1
 */
import type { Provider } from "@envoyos/protocol/ai/Profiles"
import type { SetupState, SetupStep, StepState } from "@envoyos/protocol/Setup"

type State = typeof SetupState.Type
type Step = typeof SetupStep.Type

/**
 * One screen of the setup. Files and backups share a screen, because one Cloudflare token sets up both.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface SetupPage {
  readonly id: "files" | "ai" | "telegram" | "axiom" | "apps"
  readonly steps: ReadonlyArray<Step>
  /** The short name, for a rail or a row. */
  readonly name: string
  readonly title: string
  readonly help: string
  /** The provider whose mark stands for the page, when one provider does. */
  readonly mark?: string
}

/**
 * One screen's ID, which Home keeps in the address.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type PageId = SetupPage["id"]

/**
 * Every screen after the owner's account, in order.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const setupPages: ReadonlyArray<SetupPage> = [
  {
    id: "files",
    steps: ["files", "backups"],
    name: "Files and backups",
    title: "Store your files and backups",
    help: "One Cloudflare token creates a private place for each.",
    mark: "cloudflare"
  },
  {
    id: "ai",
    steps: ["ai"],
    name: "AI",
    title: "Give your apps AI",
    help: "One key sets up every app you install."
  },
  {
    id: "telegram",
    steps: ["telegram"],
    name: "Telegram",
    title: "Get messages on Telegram",
    help: "Your own bot sends you reminders and alerts.",
    mark: "telegram"
  },
  {
    id: "axiom",
    steps: ["axiom"],
    name: "Axiom",
    title: "Keep an eye on your server",
    help: "Optional. Axiom stores logs, so a problem is easier to find.",
    mark: "axiom"
  },
  {
    id: "apps",
    steps: ["app"],
    name: "Apps",
    title: "Install your first app",
    help: "Apps live on your own server. Add more at any time."
  }
]

/**
 * Where a screen stands: nothing entered, refused by the last save, waiting for the save, finished, or put off.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type PageStatus = "open" | "failed" | "staged" | "done" | "later"

const statusOf = (steps: ReadonlyArray<typeof StepState.Type>): PageStatus => {
  const statuses = steps.map((item) => item.status)
  if (steps.some((item) => item.failure)) return "failed"
  if (statuses.includes("staged")) return "staged"
  if (statuses.includes("notStarted")) return "open"

  return statuses.includes("done") ? "done" : "later"
}

/**
 * The state of `page` in `state`.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const pageStatus = (page: SetupPage, state: State) =>
  statusOf(state.steps.filter((item) => page.steps.includes(item.step)))

/**
 * The state of one server step.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const stepOf = (state: State, step: Step): typeof StepState.Type =>
  state.steps.find((item) => item.step === step) ?? { step, status: "notStarted" }

/**
 * Whether the setup holds good values for a step, saved or waiting to be.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const isSettled = ({ failure, status }: typeof StepState.Type) =>
  !failure && (status === "staged" || status === "done")

/**
 * The provider pages the owner needs while they set up a step. Cloudflare's link fills in both permissions.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const providerLinks = {
  cloudflare: "https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys=" +
    encodeURIComponent(JSON.stringify([
      { key: "workers_r2", type: "edit" },
      { key: "account_api_tokens", type: "edit" }
    ])) +
    "&accountId=*&zoneId=all&name=EnvoyOS",
  telegram: "https://t.me/BotFather",
  axiom: "https://app.axiom.co/settings/api-tokens"
} as const

/**
 * How the setup asks for one AI provider. A provider without `keys` runs on the owner's own server and is asked for
 * its `address`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface AiChoice {
  readonly provider: typeof Provider.Type
  readonly name: string
  readonly keys?: string
  readonly address?: string
}

/**
 * The AI providers, the most common first.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const aiChoices: ReadonlyArray<AiChoice> = [
  { provider: "anthropic", name: "Anthropic", keys: "https://platform.claude.com/settings/keys" },
  { provider: "openai", name: "OpenAI", keys: "https://platform.openai.com/api-keys" },
  { provider: "google", name: "Google", keys: "https://aistudio.google.com/apikey" },
  { provider: "openrouter", name: "OpenRouter", keys: "https://openrouter.ai/settings/keys" },
  { provider: "cloudflare", name: "Cloudflare", keys: "https://dash.cloudflare.com/profile/api-tokens" },
  { provider: "ollama", name: "Ollama", address: "http://192.168.1.20:11434" },
  { provider: "compatible", name: "Another server", address: "https://ai.example.com/v1" }
]
