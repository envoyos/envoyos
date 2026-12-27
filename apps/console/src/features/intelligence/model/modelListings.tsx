/**
 * How the model and provider lists show their rows.
 * @stability unstable
 * @since 0.0.1
 */
import type { Connection } from "@envoyos/protocol/ai/Connections"
import type { Profile } from "@envoyos/protocol/ai/Profiles"
import { AppLabel } from "@envoyos/react-host/AppLabel"
import { IllustrationCompute } from "@envoyos/ui/illustrations/infrastructure"

import { standardColumns } from "../../../components/columns.tsx"
import { humanize } from "../../../lib/humanize.ts"
import type { Listing } from "../../../lib/listing.ts"
import { providerLabel } from "../../../lib/providers.ts"
import { ProviderName } from "../components/ProviderName.tsx"
import { modelTitle } from "./defaultModels.ts"

/**
 * One model in the list: its profile with a price in words and the state of that price.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ModelRow = typeof Profile.Type & {
  readonly price: string
  readonly rates: string
  /** The apps whose roles use the model. */
  readonly usedBy: ReadonlyArray<{ readonly app: string; readonly name: string }>
}

/**
 * One provider in the list, with the models that use its key. `undefined` means they have not loaded.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ProviderRow = typeof Connection.Type & {
  readonly created: number | null | undefined
  readonly lastUse: number | null | undefined
  readonly models: ReadonlyArray<string> | undefined
}

/**
 * The model list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const profileList: Listing<ModelRow> = {
  columns: [
    {
      id: "model",
      label: "Model",
      value: (row) => row.model,
      render: (row) => <ProviderName provider={row.provider}>{row.model}</ProviderName>
    },
    {
      id: "price",
      label: "Price per 1M tokens",
      value: (row) => row.price,
      render: (row) => <span className="tabular-nums">{row.price}</span>
    },
    {
      id: "usedBy",
      label: "Used by",
      value: (row) => row.usedBy.map(({ name }) => name).join(", "),
      render: (row) =>
        row.usedBy.length
          ? (
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {row.usedBy.slice(0, 3).map(({ app }) => <AppLabel key={app} app={app} />)}
              {row.usedBy.length > 3 && <span className="text-xs">and {row.usedBy.length - 3} more</span>}
            </span>
          )
          : undefined
    },
    ...standardColumns<ModelRow>(["status"]),
    { id: "provider", label: "Provider", value: (row) => providerLabel("model", row.provider) },
    ...standardColumns<ModelRow>(["roles", "modes", "context", "maxTokens", "rates", "revision"])
  ],
  title: (row) => modelTitle(row.name),
  hidden: ["provider", "roles", "modes", "context", "maxTokens", "rates", "revision"],
  placeholder: "Search models",
  keywords: (row) => [
    row.model,
    row.apps.join(", "),
    row.roles?.map(({ app, role }) => app + " / " + role + " " + humanize(role)).join(", ")
  ],
  empty: { artwork: IllustrationCompute, title: "No models yet" }
}

/**
 * The provider list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const providerList: Listing<ProviderRow> = {
  columns: [
    ...standardColumns<ProviderRow>(["status"]),
    {
      id: "models",
      label: "Models",
      value: (row) => row.models?.map(modelTitle).join(", ") ?? "",
      render: (row, caption) => row.models?.length ? <span className="line-clamp-2">{caption}</span> : undefined
    },
    ...standardColumns<ProviderRow>(["lastUse", "created", "rotatedAt"]),
    { id: "provider", label: "Provider", value: (row) => providerLabel("model", row.provider) }
  ],
  hidden: ["created", "rotatedAt", "provider"],
  Label: ({ row, fallback }) => <ProviderName provider={row.provider}>{fallback}</ProviderName>,
  empty: { artwork: IllustrationCompute, title: "No providers yet" }
}
