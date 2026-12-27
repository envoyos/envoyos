/**
 * How the agent and agent run lists show their rows.
 * @stability unstable
 * @since 0.0.1
 */
import type { AgentRun, AgentSummary } from "@envoyos/api/Agents"
import type { Profile } from "@envoyos/protocol/ai/Profiles"
import { IllustrationPeople } from "@envoyos/ui/illustrations/identity"
import { IllustrationProcessing } from "@envoyos/ui/illustrations/lifecycle"

import { standardColumns } from "../../../components/columns.tsx"
import type { Listing, RecordView } from "../../../lib/listing.ts"
import { ProviderName } from "../components/ProviderName.tsx"
import { modelTitle } from "./defaultModels.ts"

/**
 * One agent in the list, with the model it uses and when it last worked.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AgentRow = typeof AgentSummary.Type & {
  readonly status: "Active" | "Paused"
  readonly model: typeof Profile.Type | undefined
  readonly lastRun: number | undefined
}

/**
 * One run in the list, named by its agent. `durationMs` is set once the run ends.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type AgentRunRow = typeof AgentRun.Type & { readonly name: string; readonly durationMs?: number }

/**
 * The model an agent uses. It names a task of its app, or a model by its own name.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function agentModel(
  { app, definition }: typeof AgentSummary.Type,
  models: ReadonlyArray<typeof Profile.Type>
) {
  if (!definition) return

  const { profile } = definition

  return models.find((model) => model.roles?.some((grant) => grant.app === app && grant.role === profile)) ??
    models.find((model) => model.name === profile)
}

/**
 * The agent list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const agentList: Listing<AgentRow> = {
  columns: [
    ...standardColumns<AgentRow>(["status", "app"]),
    {
      id: "model",
      label: "Model",
      value: (row) => row.model ? modelTitle(row.model.name) : "",
      render: (row, caption) => row.model && <ProviderName provider={row.model.provider}>{caption}</ProviderName>
    },
    {
      id: "limit",
      label: "Most per run",
      value: (row) => row.definition?.maxCost ?? "",
      format: (value, format) => typeof value === "number" ? format.money(value) : String(value)
    },
    {
      id: "lastRun",
      label: "Last run",
      value: (row) => row.lastRun ?? "",
      format: (value, format) => typeof value === "number" ? format.when(value, Date.now()) : String(value)
    },
    ...standardColumns<AgentRow>(["revision"])
  ],
  hidden: ["revision"],
  placeholder: "Search agents",
  empty: { artwork: IllustrationPeople, title: "No agents yet" }
}

/**
 * The agent run list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const agentRunList: Listing<AgentRunRow> = {
  columns: [
    ...standardColumns<AgentRunRow>(["status", "app"]),
    { id: "created", label: "Started", value: (row) => row.created },
    ...standardColumns<AgentRunRow>(["durationMs"]),
    {
      id: "cost",
      label: "Cost",
      group: false,
      value: (row) => row.cost,
      format: (value, format) => typeof value === "number" ? format.money(value) : String(value)
    },
    ...standardColumns<AgentRunRow>(["updated", "revision"])
  ],
  title: (row) => row.name,
  heading: "Agent",
  link: (row, href) => href("agent-runs", row.id),
  hidden: ["updated", "revision"],
  placeholder: "Search runs",
  empty: {
    artwork: IllustrationProcessing,
    title: "No runs yet",
    guidance: "Each time an agent works, it shows up here."
  }
}

/**
 * The page of one run draws its own details.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const agentRunRecord: RecordView<AgentRunRow> = { properties: false }
