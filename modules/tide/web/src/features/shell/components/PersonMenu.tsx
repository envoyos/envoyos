import { useAtomValue } from "@effect/atom-react/Hooks"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from "@envoyos/tide-ui/dropdown-menu"
import { type ThemePreference, useTheme } from "@envoyos/tide-ui/theme"
import { useNavigate } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { EllipsisIcon, LogOutIcon, MonitorIcon, MoonIcon, SettingsIcon, SunIcon, SunMoonIcon } from "lucide-react"
import { useCallback } from "react"
import { currentUserAtom } from "../../../atoms/session.ts"
import { ProfileAvatar } from "../../../components/ProfileAvatar.tsx"
import { accountUrl } from "../../../lib/api/origins.ts"

const NAMES: Readonly<Record<ThemePreference, string>> = { system: "System", light: "Light", dark: "Dark" }
const SETTINGS = <SettingsIcon />
const SUN_MOON = <SunMoonIcon />
const MONITOR = <MonitorIcon />
const SUN = <SunIcon />
const MOON = <MoonIcon />
const LOG_OUT = <LogOutIcon />

export function PersonMenu({ onNavigate }: { readonly onNavigate: (() => void) | undefined }) {
  const { preference, setPreference } = useTheme()
  const user = useAtomValue(currentUserAtom)
  const name = AsyncResult.isSuccess(user) ? user.value.user.name : "You"
  const navigate = useNavigate()

  const settings = useCallback(() => {
    onNavigate?.()
    void navigate({ to: "/settings" })
  }, [navigate, onNavigate])
  const change = useCallback((value: unknown) => {
    if (value === "system" || value === "light" || value === "dark") setPreference(value)
  }, [setPreference])

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        variant="ghost"
        size="icon-sm"
        aria-label={`${name}: settings, appearance and sign out`}
        className="h-12 w-full justify-start gap-3 rounded-full px-3 md:max-lg:w-12 md:max-lg:justify-center md:max-lg:px-0"
      >
        <ProfileAvatar name={name} size="sm" />
        <span className="truncate md:max-lg:hidden">{name}</span>
        <EllipsisIcon aria-hidden="true" className="ms-auto md:max-lg:hidden" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[240px]">
        <DropdownMenuGroup>
          <DropdownMenuItem icon={SETTINGS} onSelect={settings}>Settings</DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger icon={SUN_MOON}>
              Appearance
              <span className="ms-auto font-normal text-fg-subtle">
                {NAMES[preference]}
              </span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-[200px]">
              <DropdownMenuRadioGroup value={preference} onValueChange={change}>
                <DropdownMenuRadioItem value="system" icon={MONITOR}>System</DropdownMenuRadioItem>
                <DropdownMenuSeparator />
                <DropdownMenuRadioItem value="light" icon={SUN}>Light</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="dark" icon={MOON}>Dark</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem icon={LOG_OUT} onSelect={() => location.assign(accountUrl)}>Manage account</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
