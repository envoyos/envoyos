/**
 * Dropdown menu example: an Appearance submenu that shows the current choice beside its label.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import { EllipsisIcon, MonitorIcon, MoonIcon, SettingsIcon, SunIcon, SunMoonIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

const APPEARANCES = { system: "System", light: "Light", dark: "Dark" } as const

type Appearance = keyof typeof APPEARANCES

const isAppearance = (value: string | null): value is Appearance => value !== null && value in APPEARANCES

/**
 * An Appearance submenu that shows the current choice beside its label.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Submenus() {
  const [appearance, setAppearance] = useState<Appearance>("system")

  const changeAppearance = (value: string | null) => {
    if (isAppearance(value)) setAppearance(value)
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger size="icon" variant="secondary" shape="pill" aria-label="More">
        <EllipsisIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[240px]">
        <DropdownMenuSub>
          <DropdownMenuSubTrigger icon={<SunMoonIcon aria-hidden="true" />}>
            Appearance
            <span className="ms-auto font-normal text-fg-subtle">{APPEARANCES[appearance]}</span>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-[200px]">
            <DropdownMenuRadioGroup value={appearance} onValueChange={changeAppearance}>
              <DropdownMenuRadioItem value="system" icon={<MonitorIcon aria-hidden="true" />}>
                System
              </DropdownMenuRadioItem>
              <DropdownMenuSeparator />
              <DropdownMenuRadioItem value="light" icon={<SunIcon aria-hidden="true" />}>
                Light
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="dark" icon={<MoonIcon aria-hidden="true" />}>
                Dark
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          icon={<SettingsIcon aria-hidden="true" />}
          shortcut="mod+,"
          onSelect={() => toast("Opened settings")}
        >
          Settings
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
