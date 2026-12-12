import { Link } from "@tanstack/react-router"
import {
  AtSignIcon,
  BotIcon,
  BrainIcon,
  ChevronRightIcon,
  HardDriveIcon,
  KeyRoundIcon,
  PuzzleIcon,
  SearchIcon,
  SendIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  UserRoundIcon
} from "lucide-react"
import { type ChangeEvent, type ReactNode, useCallback, useState } from "react"
import { SETTINGS_SECTIONS, type SettingsPath } from "../model/sections.ts"

const ICONS: Readonly<Record<SettingsPath, ReactNode>> = {
  "/settings/accounts": <AtSignIcon aria-hidden="true" />,
  "/settings/memory": <BrainIcon aria-hidden="true" />,
  "/settings/extension": <PuzzleIcon aria-hidden="true" />,
  "/settings/agent": <BotIcon aria-hidden="true" />,
  "/settings/ai": <SparklesIcon aria-hidden="true" />,
  "/settings/telegram": <SendIcon aria-hidden="true" />,
  "/settings/devices": <KeyRoundIcon aria-hidden="true" />,
  "/settings/profile": <UserRoundIcon aria-hidden="true" />,
  "/settings/security": <ShieldCheckIcon aria-hidden="true" />,
  "/settings/general": <SlidersHorizontalIcon aria-hidden="true" />,
  "/settings/storage": <HardDriveIcon aria-hidden="true" />
}

const PERSONAL: ReadonlyArray<SettingsPath> = [
  "/settings/profile",
  "/settings/security",
  "/settings/devices",
  "/settings/storage"
]
export const isAccountSection = (path: SettingsPath) => PERSONAL.includes(path)
const accountSections = PERSONAL.map((path) => SETTINGS_SECTIONS.find((item) => item.to === path)!)
const tools = SETTINGS_SECTIONS.filter((item) => !PERSONAL.includes(item.to))

export function AccountLinks() {
  return (
    <div className="-mx-3 grid">
      {accountSections.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          className="flex items-center gap-4 rounded-2xl px-3 py-3.5 text-fg outline-none focus-ring hover:bg-hover active:bg-pressed"
        >
          <span className="self-start [&_svg]:size-5">{ICONS[item.to]}</span>
          <span className="grid flex-1 gap-1">
            <span className="text-[15px] font-semibold">{item.label}</span>
            <span className="text-sm leading-5 text-fg-muted">{item.description}</span>
          </span>
          <ChevronRightIcon className="size-4 text-icon" aria-hidden="true" />
        </Link>
      ))}
    </div>
  )
}

const EXACT = { exact: true }
const ACCOUNT = { to: "/settings", label: "Account", description: "" } as const

export function SettingsList(
  { active, compact = false }: { readonly active: SettingsPath | undefined; readonly compact?: boolean }
) {
  const [query, setQuery] = useState("")
  const search = useCallback((event: ChangeEvent<HTMLInputElement>) => setQuery(event.currentTarget.value), [])
  const terms = query.trim().toLowerCase()
  const items = terms
    ? SETTINGS_SECTIONS.filter((item) => (item.label + " " + item.description).toLowerCase().includes(terms))
    : compact
    ? [...accountSections, ...tools]
    : [ACCOUNT, ...tools]
  return (
    <nav aria-label="Settings" className="flex min-h-0 flex-col gap-4 p-3 md:border-e md:border-border md:pt-4">
      <label className="mx-1 flex h-10 shrink-0 items-center gap-2 rounded-full bg-field px-3 text-icon focus-within:ring-2 focus-within:ring-accent dark:bg-bg-3-hover">
        <SearchIcon aria-hidden="true" className="size-4 shrink-0" />
        <input
          type="search"
          value={query}
          onChange={search}
          placeholder="Search settings"
          aria-label="Search settings"
          className="min-w-0 flex-1 bg-transparent text-[15px] text-fg outline-none placeholder:text-fg-muted"
        />
      </label>
      <div className="flex min-h-0 flex-col gap-1 overflow-y-auto overscroll-contain pb-5 [scrollbar-width:thin]">
        {items.map((item) => {
          const selected = item.to === active || (item.to === ACCOUNT.to && (!active || isAccountSection(active)))
          return (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={EXACT}
              className="flex min-h-11 shrink-0 items-center gap-3.5 rounded-xl px-3 text-[15px] font-semibold text-fg outline-none focus-ring hover:bg-hover active:bg-pressed md:data-[selected=true]:bg-bg-3 dark:md:data-[selected=true]:bg-bg-3-hover [&_svg]:size-5"
              data-selected={selected}
            >
              {item.to === ACCOUNT.to ? ICONS["/settings/profile"] : ICONS[item.to]}
              {item.label}
              <ChevronRightIcon aria-hidden="true" className="ms-auto text-icon md:hidden" />
            </Link>
          )
        })}
        {items.length === 0 && <output className="px-3 py-4 text-sm text-fg-muted">No matching settings</output>}
      </div>
    </nav>
  )
}
