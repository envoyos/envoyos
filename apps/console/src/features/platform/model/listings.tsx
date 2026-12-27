/**
 * How the platform lists and records show their rows.
 * @stability unstable
 * @since 0.0.1
 */
import { IllustrationServers } from "@envoyos/ui/illustrations/infrastructure"
import { IllustrationDeployments, IllustrationProjects } from "@envoyos/ui/illustrations/workspace"

import { standardColumns } from "../../../components/columns.tsx"
import { type Listing, opens, type RecordView } from "../../../lib/listing.ts"
import {
  ApplicationLabel,
  ApplicationState,
  ApplicationVersion,
  MachineLabel,
  MachineMark,
  MachineName
} from "../components/RecordLabels.tsx"
import type { ListedApplication } from "./application.ts"
import type { Deployment } from "./deployment.ts"
import type { NamedMachine } from "./machine.ts"

/**
 * The machine list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const machineList: Listing<NamedMachine> = {
  columns: [
    ...standardColumns<NamedMachine>(["status", "app"]),
    { id: "heartbeat", label: "Last seen", value: (row) => row.heartbeat ?? "", group: false },
    { id: "capacity", label: "Jobs at once", value: (row) => row.capacity }
  ],
  link: opens("machines"),
  Label: MachineLabel,
  empty: { artwork: IllustrationServers, guidance: "A machine shows here once its worker connects to this server." }
}

/**
 * The machine record view.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const machineRecord: RecordView<NamedMachine> = {
  name: (row) => row.name,
  Mark: MachineMark,
  Identity: MachineName,
  properties: false,
  History: false
}

/**
 * The name cell shows the app's host, so the list has no host column.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const applicationList: Listing<ListedApplication> = {
  columns: [
    { id: "status", label: "Status", value: (row) => row.state, render: (row) => <ApplicationState row={row} /> },
    {
      id: "version",
      label: "Version",
      value: (row) => row.version ?? "",
      render: (row) => <ApplicationVersion row={row} />
    },
    { id: "lastUsed", label: "Last used", value: (row) => row.lastUsed ?? "", group: false }
  ],
  link: opens("applications"),
  inline: true,
  Label: ApplicationLabel,
  empty: { artwork: IllustrationProjects }
}

/**
 * The deployment list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const deploymentList: Listing<Deployment> = {
  columns: standardColumns<Deployment>([
    "status",
    "version",
    "updated"
  ]),
  link: opens("deployments"),
  empty: { artwork: IllustrationDeployments, guidance: "The version shows here once the server reports it." }
}

/**
 * The deployment record view.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const deploymentRecord: RecordView<Deployment> = { properties: false }
