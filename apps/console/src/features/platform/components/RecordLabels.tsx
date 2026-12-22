/**
 * The name cells and record headings of machines and applications.
 * @stability unstable
 * @since 0.0.1
 */
import { useScreen } from "../../../hooks/useScreen.ts"
import { title } from "../../../lib/displayRecord.ts"
import type { ApplicationRow } from "../model/application.ts"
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
      {title(row)}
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
  const { operator } = useScreen()
  return (
    <MachineIdentity
      machine={{ id: String(row.id), name: title(row), icon: machineIcon(row.icon) }}
      preview={operator.preview}
    />
  )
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
