/**
 * Dropdown menu example: an account menu opened from an avatar.
 * @stability unstable
 * @since 0.0.1
 */
import { Avatar } from "@envoyos/ui/avatar"
import { Badge } from "@envoyos/ui/badge"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@envoyos/ui/dropdown-menu"
import { CreditCardIcon, KeyboardIcon, LogOutIcon, SettingsIcon, UserIcon } from "@envoyos/ui/icons"
import { toast } from "@envoyos/ui/toast"

const ME = { name: "Ana Silva", email: "ana@example.com" } as const

const RESULTS: Readonly<Record<string, string>> = {
  profile: "Opened your profile",
  billing: "Opened billing",
  settings: "Opened settings",
  shortcuts: "Opened keyboard shortcuts",
  signout: "Signed out"
}

/**
 * An account menu opened from an avatar.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function AccountMenu() {
  return (
    <DropdownMenu onAction={(value) => toast(RESULTS[value] ?? value)}>
      <DropdownMenuTrigger bare className="rounded-full" aria-label="Account">
        <Avatar name={ME.name} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[260px]">
        <div className="flex items-center gap-3 px-2.5 py-2">
          <Avatar name={ME.name} size="sm" />
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold">{ME.name}</span>
            <span className="truncate text-[13px] text-fg-muted">{ME.email}</span>
          </span>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem value="profile" icon={<UserIcon aria-hidden="true" />} shortcut="mod+shift+p">
          Profile
        </DropdownMenuItem>
        <DropdownMenuItem value="billing" icon={<CreditCardIcon aria-hidden="true" />}>
          Billing
          <Badge size="sm" tone="accent" className="ms-auto">
            Team
          </Badge>
        </DropdownMenuItem>
        <DropdownMenuItem value="settings" icon={<SettingsIcon aria-hidden="true" />} shortcut="mod+,">
          Settings
        </DropdownMenuItem>
        <DropdownMenuItem value="shortcuts" icon={<KeyboardIcon aria-hidden="true" />} shortcut="?">
          Keyboard shortcuts
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem value="signout" icon={<LogOutIcon aria-hidden="true" />}>
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
