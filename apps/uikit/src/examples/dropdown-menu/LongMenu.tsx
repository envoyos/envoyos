/**
 * Dropdown menu example: a workspace switcher whose long list scrolls inside a capped height.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import { BuildingIcon, CheckIcon, ChevronsUpDownIcon, PlusIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

const WORKSPACES = [
  "Acme",
  "Globex",
  "Initech",
  "Umbrella",
  "Hooli",
  "Soylent",
  "Vandelay Industries",
  "Pied Piper",
  "Wonka Industries",
  "Cyberdyne",
  "Oscorp",
  "Tyrell"
] as const

/**
 * A workspace switcher whose long list scrolls inside a capped height.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function LongMenu() {
  const [workspace, setWorkspace] = useState<string>("Acme")

  const chooseWorkspace = (value: string) => {
    if (value === "add") {
      toast("Opened the new workspace form")
      return
    }

    setWorkspace(value)
  }

  return (
    <DropdownMenu onAction={chooseWorkspace}>
      <DropdownMenuTrigger variant="secondary">
        <BuildingIcon aria-hidden="true" />
        {workspace}
        <ChevronsUpDownIcon aria-hidden="true" className="text-icon" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="max-h-[min(var(--available-height),320px)]">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{WORKSPACES.length} workspaces</DropdownMenuLabel>
          {WORKSPACES.map((name) => (
            <DropdownMenuItem key={name} value={name}>
              {name}
              {name === workspace ? <CheckIcon aria-label="Current" className="ms-auto text-accent" /> : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem value="add" icon={<PlusIcon aria-hidden="true" />}>
          Add a workspace with a much longer label than usual
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
