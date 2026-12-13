import { cn } from "@envoyos/tide-ui/lib/cn"
import { Search01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { Link, useRouterState } from "@tanstack/react-router"
import { Lockup } from "../../../components/Brand.tsx"
import { appName } from "../../../lib/identity.ts"
import { isAt, SCREENS } from "../model/navigation.ts"
import { PersonMenu } from "./PersonMenu.tsx"
import { ScopePicker } from "./ScopePicker.tsx"
import { SCREEN_ICONS } from "./screenIcons.tsx"

export function Sidebar({ waitingCount, onSearch, onNavigate }: {
  readonly waitingCount: number | undefined
  readonly onSearch: () => void
  readonly onNavigate?: () => void
}) {
  const path = useRouterState({ select: (state) => state.location.pathname })
  return (
    <div className="flex min-h-full flex-col gap-2 px-3 py-3 md:max-lg:items-center lg:px-4">
      <Link
        to="/home"
        onClick={onNavigate}
        aria-label={`${appName}, home`}
        className="flex h-10 shrink-0 items-center rounded-full px-3 outline-none focus-ring max-md:hidden lg:self-start"
      >
        <Lockup wordmarkClassName="max-lg:hidden" />
      </Link>
      <ScopePicker />
      <button
        type="button"
        onClick={onSearch}
        aria-label="Search and commands"
        title="Search and commands"
        aria-keyshortcuts="Meta+K Control+K"
        className="flex h-10 shrink-0 items-center gap-3 rounded-full bg-field px-3 text-[14px] text-fg-muted outline-none focus-ring hover:bg-bg-3 md:max-lg:size-11 md:max-lg:justify-center"
      >
        <HugeiconsIcon icon={Search01Icon} aria-hidden="true" className="size-5" />
        <span className="md:max-lg:hidden">Search</span>
      </button>
      <nav aria-label="Views" className="flex flex-col items-start md:max-lg:items-center">
        {SCREENS.map(({ to, label }) => {
          const active = isAt(path, to)
          return (
            <Link
              key={to}
              onClick={onNavigate}
              to={to}
              title={label}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex h-11 items-center gap-4 [@media(min-height:850px)]:h-12 rounded-full px-3 text-[18px] outline-none focus-ring hover:bg-hover",
                active && "font-bold"
              )}
            >
              <HugeiconsIcon
                icon={SCREEN_ICONS[to]}
                aria-hidden="true"
                className="size-[25px]"
                strokeWidth={active ? 2.35 : 1.8}
              />
              <span className={cn("md:max-lg:sr-only", to === "/suggestions" && "min-w-28")}>{label}</span>
              {to === "/suggestions" && !!waitingCount &&
                (
                  <span
                    aria-label={`${waitingCount} waiting`}
                    className="rounded-full bg-accent-solid px-1.5 text-[12px] leading-5 font-semibold text-white tabular md:max-lg:absolute max-lg:top-0 max-lg:right-0"
                  >
                    {waitingCount}
                  </span>
                )}
            </Link>
          )
        })}
      </nav>
      <div className="mt-auto pt-2">
        <PersonMenu onNavigate={onNavigate} />
      </div>
    </div>
  )
}
