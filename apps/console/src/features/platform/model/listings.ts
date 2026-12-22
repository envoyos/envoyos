/**
 * How the platform lists and records show their rows.
 * @stability unstable
 * @since 0.0.1
 */
import { IllustrationServers } from "@envoyos/ui/illustrations/infrastructure"
import { IllustrationDeployments, IllustrationProjects } from "@envoyos/ui/illustrations/workspace"

import { standardColumns } from "../../../components/columns.tsx"
import { type Listing, opens, type RecordView } from "../../../lib/listing.ts"
import { ApplicationLabel, MachineLabel, MachineMark, MachineName } from "../components/RecordLabels.tsx"
import type { ApplicationRow } from "./application.ts"
import type { Deployment } from "./deployment.ts"
import type { NamedMachine } from "./machine.ts"

/**
 * The machine list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const machineList: Listing<NamedMachine> = {
  columns: standardColumns<NamedMachine>([
    "status",
    "app",
    "expires",
    "heartbeat",
    "capacity"
  ]),
  link: opens("machines"),
  Label: MachineLabel,
  empty: { artwork: IllustrationServers, guidance: "Start a worker and check that it can reach the server." }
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
export const applicationList: Listing<ApplicationRow> = {
  columns: standardColumns<ApplicationRow>([
    "status",
    "version",
    "host"
  ]).filter(({ id }) => id !== "host"),
  link: opens("applications"),
  inline: true,
  Label: ApplicationLabel,
  empty: {
    artwork: IllustrationProjects,
    guidance: "Choose an app from the catalog or import a signed release. Review its permissions before installing."
  }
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
    "updated",
    "revision"
  ]),
  link: opens("deployments"),
  empty: { artwork: IllustrationDeployments, guidance: "Check that the server has reported its release and readiness." }
}

/**
 * The deployment record view.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const deploymentRecord: RecordView<Deployment> = { properties: false }
