import { useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import {
  Command,
  CommandEmpty,
  CommandFooter,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList
} from "@envoyos/tide-ui/command"
import { Dialog, DialogContent, DialogTitle } from "@envoyos/tide-ui/dialog"
import { Kbd, KbdGroup } from "@envoyos/tide-ui/kbd"
import { type ThemePreference, useTheme } from "@envoyos/tide-ui/theme"
import { AccountAvatar } from "@envoyos/tide-ui/tide/account-avatar"
import { HugeiconsIcon } from "@hugeicons/react"
import { formatForDisplay, useHotkey } from "@tanstack/react-hotkeys"
import { type LinkProps, useNavigate } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import {
  CheckIcon,
  LayersIcon,
  LogOutIcon,
  MessageCircleIcon,
  MonitorIcon,
  MoonIcon,
  RefreshCwIcon,
  SettingsIcon,
  SunIcon
} from "lucide-react"
import { type ReactNode, useCallback, useMemo, useState } from "react"
import { accountsAtom, accountScopeAtom } from "../../../atoms/accounts.ts"
import { askSheetAtom } from "../../../atoms/askSheet.ts"
import { useAccountRef } from "../../../hooks/useAccountRef.ts"
import { ALL_ACCOUNTS } from "../../../lib/accountScope.ts"
import { accountUrl } from "../../../lib/api/origins.ts"
import { appName } from "../../../lib/identity.ts"
import { MORE, PALETTE_HOTKEY, type Screen, SCREENS, VIEWS } from "../model/navigation.ts"
import { RunCycleDialog } from "./RunCycleDialog.tsx"
import { SCREEN_ICONS } from "./screenIcons.tsx"

/** A page the palette opens that the shell doesn't own, such as a section of Settings. */
export interface PaletteLink {
  readonly to: NonNullable<LinkProps["to"]>
  readonly label: string
  /** Extra words the palette matches. */
  readonly keywords: ReadonlyArray<string>
}

const NO_ACCOUNTS: ReadonlyArray<Account> = []
const ALL = "account:all"
const ALL_KEYWORDS = ["all", "every", "accounts"]
const ALL_ICON = <LayersIcon />
const ACCOUNT_SETTINGS = "account-settings"
const ACCOUNT_SETTINGS_KEYWORDS = ["passkeys", "sessions"]
const ACCOUNT_SETTINGS_ICON = <LogOutIcon />
const LINK_ICON = <SettingsIcon />
const ASK = "action:ask"
const ASK_KEYWORDS = ["question", "chat", "agent"]
const ASK_ICON = <MessageCircleIcon />
const CYCLE = "action:cycle"
const CYCLE_KEYWORDS = ["agent", "t3 code", "suggestions"]
const CYCLE_ICON = <RefreshCwIcon />

const THEMES: ReadonlyArray<{ readonly value: ThemePreference; readonly label: string; readonly icon: ReactNode }> = [
  { value: "system", label: "Match system", icon: <MonitorIcon /> },
  { value: "light", label: "Light", icon: <SunIcon /> },
  { value: "dark", label: "Dark", icon: <MoonIcon /> }
]
const THEME_KEYWORDS = ["appearance", "theme", "mode"]

/**
 * The command palette lists the main views, Library and Activity under
 * More, which accounts they show, each section of Settings, Ask tide, past asks and running a cycle, the appearance
 * and signing out. The sidebar's search, `/` outside a text field, and ⌘K anywhere open it; ⌘K closes it again.
 */
export function CommandPalette({
  open,
  onOpenChange,
  links
}: {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  /** Settings' sections, listed under Settings. */
  readonly links: ReadonlyArray<PaletteLink>
}) {
  const navigate = useNavigate()
  const { preference, setPreference } = useTheme()
  const setScope = useAtomSet(accountScopeAtom)

  const accountsResult = useAtomValue(accountsAtom)
  const accounts = AsyncResult.isSuccess(accountsResult) ? accountsResult.value : NO_ACCOUNTS
  const openAsk = useAtomSet(askSheetAtom)
  const [cycling, setCycling] = useState(false)

  const toggle = useCallback(() => onOpenChange(!open), [onOpenChange, open])
  const show = useCallback(() => onOpenChange(true), [onOpenChange])
  const whileClosed = useMemo(() => ({ enabled: !open }), [open])
  useHotkey(PALETTE_HOTKEY, toggle)
  useHotkey("/", show, whileClosed)

  const run = useCallback((value: unknown) => {
    onOpenChange(false)
    if (typeof value !== "string") return
    if (value === ALL) return setScope(ALL_ACCOUNTS)
    if (value === ACCOUNT_SETTINGS) return location.assign(accountUrl)
    if (value === ASK) return openAsk({ _tag: "New" })
    if (value === CYCLE) return setCycling(true)
    if (value.startsWith("theme:")) {
      const theme = THEMES.find((candidate) => `theme:${candidate.value}` === value)
      if (theme !== undefined) setPreference(theme.value)
      return
    }
    const account = accounts.find((candidate) => `account:${candidate.id}` === value)
    if (account !== undefined) return setScope([account.id])
    const screen = SCREENS.find((candidate) => candidate.to === value)
    if (screen !== undefined) return void navigate({ to: screen.to })
    const link = links.find((candidate) => `link:${candidate.to}` === value)
    if (link !== undefined) void navigate({ to: link.to })
  }, [accounts, links, navigate, onOpenChange, openAsk, setPreference, setScope])

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange} presentation="dialog">
        <DialogContent morph={false} showClose={false} className="mt-[12vh] mb-auto w-[min(560px,calc(100%-2rem))]">
          <DialogTitle className="sr-only">Search {appName}</DialogTitle>
          <Command onAction={run} autoHighlight>
            <CommandInput aria-label="Search views, accounts and settings" placeholder="Go to or do…" />
            <CommandEmpty>Nothing matches that.</CommandEmpty>
            <CommandList>
              <CommandGroup>
                <CommandGroupLabel>Views</CommandGroupLabel>
                {VIEWS.map((screen) => <ScreenCommand key={screen.to} screen={screen} />)}
              </CommandGroup>
              <CommandGroup>
                <CommandGroupLabel>More</CommandGroupLabel>
                {MORE.map((screen) => <ScreenCommand key={screen.to} screen={screen} />)}
              </CommandGroup>
              {accounts.length < 2 ? null : (
                <CommandGroup>
                  <CommandGroupLabel>Show</CommandGroupLabel>
                  <CommandItem value={ALL} keywords={ALL_KEYWORDS} icon={ALL_ICON}>
                    All accounts
                  </CommandItem>
                  {accounts.map((account) => <AccountCommand key={account.id} account={account} />)}
                </CommandGroup>
              )}
              <CommandGroup>
                <CommandGroupLabel>Settings</CommandGroupLabel>
                {links.map((link) => <LinkCommand key={link.to} link={link} />)}
              </CommandGroup>
              <CommandGroup>
                <CommandGroupLabel>Do</CommandGroupLabel>
                <CommandItem value={ASK} keywords={ASK_KEYWORDS} icon={ASK_ICON}>New ask</CommandItem>
                <CommandItem value={CYCLE} keywords={CYCLE_KEYWORDS} icon={CYCLE_ICON}>Run a cycle</CommandItem>
              </CommandGroup>
              <CommandGroup>
                <CommandGroupLabel>Appearance</CommandGroupLabel>
                {THEMES.map((theme) => (
                  <CommandItem
                    key={theme.value}
                    value={`theme:${theme.value}`}
                    keywords={THEME_KEYWORDS}
                    icon={theme.icon}
                  >
                    {theme.label}
                    {preference === theme.value ?
                      <CheckIcon aria-label="Current" className="ms-auto text-fg-muted" strokeWidth={2.25} /> :
                      null}
                  </CommandItem>
                ))}
              </CommandGroup>
              <CommandGroup>
                <CommandGroupLabel>You</CommandGroupLabel>
                <CommandItem value={ACCOUNT_SETTINGS} keywords={ACCOUNT_SETTINGS_KEYWORDS} icon={ACCOUNT_SETTINGS_ICON}>
                  Manage account
                </CommandItem>
              </CommandGroup>
            </CommandList>
            <CommandFooter />
          </Command>
        </DialogContent>
      </Dialog>
      <RunCycleDialog open={cycling} onOpenChange={setCycling} />
    </>
  )
}

function ScreenCommand({ screen }: { readonly screen: Screen }) {
  const icon = useMemo(() => <HugeiconsIcon icon={SCREEN_ICONS[screen.to]} />, [screen.to])
  const keywords = useMemo(() => [...screen.keywords], [screen.keywords])
  return (
    <CommandItem value={screen.to} keywords={keywords} icon={icon}>
      {screen.label}
      {screen.hotkey === undefined ?
        null :
        (
          <KbdGroup aria-label={`Shortcut: ${screen.hotkey.join(" then ")}`} className="ms-auto max-sm:hidden">
            {screen.hotkey.map((key) => <Kbd key={key}>{formatForDisplay(key)}</Kbd>)}
          </KbdGroup>
        )}
    </CommandItem>
  )
}

function LinkCommand({ link }: { readonly link: PaletteLink }) {
  const keywords = useMemo(() => ["settings", ...link.keywords], [link.keywords])
  return (
    <CommandItem value={`link:${link.to}`} keywords={keywords} icon={LINK_ICON}>
      {link.label}
    </CommandItem>
  )
}

function AccountCommand({ account }: { readonly account: Account }) {
  const keywords = useMemo(() => [account.handle], [account.handle])
  const ref = useAccountRef(account)
  const icon = useMemo(() => <AccountAvatar account={ref} size="xs" />, [ref])
  return (
    <CommandItem value={`account:${account.id}`} keywords={keywords} icon={icon}>
      @{account.handle}
    </CommandItem>
  )
}
