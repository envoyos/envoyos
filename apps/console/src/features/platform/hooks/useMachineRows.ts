/**
 * Apply the owner's machine names and icons, which the browser keeps as a preference.
 * @stability unstable
 * @since 0.0.1
 */
import { usePreference } from "@envoyos/react/Access"
import { useRouteContext } from "@tanstack/react-router"
import { Option, Schema } from "effect"
import { useCallback, useMemo } from "react"

import { type Machine, MachineIdentities, type NamedMachine } from "../model/machine.ts"

const decode = Schema.decodeOption(Schema.fromJsonString(MachineIdentities))

/**
 * The saved identities and a function that saves one. Preview keeps its own preference, so a rehearsal never
 * renames a real machine.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useMachineIdentities() {
  const { scenario } = useRouteContext({ from: "__root__" })
  const [saved, save] = usePreference(scenario ? "console.demo.machines" : "console.machines", "{}", "json")
  const identities = useMemo(() => Option.getOrElse(decode(saved), (): typeof MachineIdentities.Type => ({})), [saved])
  const rename = useCallback(
    (id: string, identity: typeof MachineIdentities.Type[string]) =>
      save(JSON.stringify({ ...identities, [id]: identity })),
    [identities, save]
  )

  return { identities, rename }
}

/**
 * Each machine with its display name and icon. The rows keep their identity until the machines or the saved names
 * change, so lists and memoized children do not rerender on every parent render.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useMachineRows(rows: ReadonlyArray<Machine>): ReadonlyArray<NamedMachine> {
  const { identities } = useMachineIdentities()

  return useMemo(
    () =>
      rows.map((row) => {
        const identity = identities[row.id]

        return { ...row, name: identity?.name ?? row.label, icon: identity?.icon ?? "Server" }
      }),
    [identities, rows]
  )
}
