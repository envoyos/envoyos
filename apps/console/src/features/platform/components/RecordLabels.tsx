/**
 * The name cells and record headings of machines and applications.
 * @stability unstable
 * @since 0.0.1
 */
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import type { ApplicationRow, ListedApplication } from "../model/application.ts"
import { appStateKind } from "../model/installation.ts"
import { machineIcon, type NamedMachine } from "../model/machine.ts"
import { ApplicationIdentity } from "./ApplicationIdentity.tsx"
import { MachineIcon, MachineIdentity } from "./MachineIdentity.tsx"

/**
 * A machine's icon and name in a list.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MachineLabel({ row }: { row: NamedMachine }) {
  return (
    <span className="inline-flex gap-2 items-center">
      <MachineIcon row={row} />
      {row.name}
    </span>
  )
}

/**
 * A machine's icon before its heading.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MachineMark({ row }: { row: NamedMachine }) {
  return <MachineIcon row={row} size={20} />
}

/**
 * The control that renames a machine and changes its icon.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MachineName({ row }: { row: NamedMachine }) {
  return <MachineIdentity machine={{ id: row.id, name: row.name, icon: machineIcon(row.icon) }} />
}

/**
 * An application's mark, name and host, linking to its page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationLabel({ row }: { row: ApplicationRow }) {
  const { href } = useScreen()

  return <ApplicationIdentity app={row} detail={href("applications", row.id)} />
}

/**
 * An app's state. Anything the kinds do not name, such as "Restarting", is in progress.
 * @internal
 */
export function ApplicationState({ row }: { row: Pick<ListedApplication, "state"> }) {
  return <StatusValue name={row.state} kind={appStateKind(row.state) ?? "running"} />
}

/**
 * The installed version, and the one it can update to.
 * @internal
 */
export function ApplicationVersion({ row }: { row: ListedApplication }) {
  const { href } = useScreen()
  if (!row.version) return "—"

  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2">
      {row.version}
      {row.update && (
        <a className="relative text-xs text-accent hover:underline" href={href("updates")}>
          {row.update} available
        </a>
      )}
    </span>
  )
}
