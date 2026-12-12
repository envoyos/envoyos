import { useHaptics } from "@envoyos/tide-ui/haptics"
import { cn } from "@envoyos/tide-ui/lib/cn"
import { Figure } from "@envoyos/tide-ui/tide/figure"
import { Menu01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { Link, useRouterState } from "@tanstack/react-router"
import { useCallback } from "react"
import { isAt, type Screen, VIEWS } from "../model/navigation.ts"
import { SCREEN_ICONS } from "./screenIcons.tsx"

const tab =
  "relative flex h-12 min-w-0 flex-1 items-center justify-center rounded-md outline-none select-none focus-ring active:bg-hover"

export function BottomTabs(
  { waitingCount, onMenu }: { readonly waitingCount: number | undefined; readonly onMenu: () => void }
) {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  return (
    <nav
      aria-label="Views"
      className="fixed inset-x-0 bottom-0 z-30 flex gap-1 bg-bg/90 h-[calc(52px+env(safe-area-inset-bottom))] px-2 pt-1 pb-[env(safe-area-inset-bottom)] shadow-[inset_0_1px_0_var(--color-hairline)] backdrop-blur-xl md:hidden"
    >
      {VIEWS.map((screen) => (
        <Tab
          key={screen.to}
          screen={screen}
          active={isAt(pathname, screen.to)}
          count={screen.to === "/suggestions" ? waitingCount : undefined}
        />
      ))}
      <button type="button" className={tab} aria-label="Menu" onClick={onMenu}>
        <HugeiconsIcon icon={Menu01Icon} aria-hidden="true" className="size-[22px]" />
      </button>
    </nav>
  )
}

function Tab(
  { screen, active, count }: { readonly screen: Screen; readonly active: boolean; readonly count: number | undefined }
) {
  const haptic = useHaptics()
  const press = useCallback(() => haptic("selection"), [haptic])
  return (
    <Link
      to={screen.to}
      onClick={press}
      aria-current={active ? "page" : undefined}
      className={cn(tab, active ? "text-fg" : "text-fg-muted")}
    >
      <TabIcon icon={SCREEN_ICONS[screen.to]} active={active} />
      <span className="sr-only">{screen.label}</span>
      {count === undefined || count === 0 ? null : (
        <span
          aria-label={`${count} waiting`}
          className="absolute top-0.5 left-[calc(50%+8px)] flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-solid px-1 text-[10px] font-semibold text-white tabular"
        >
          <Figure value={count} />
        </span>
      )}
    </Link>
  )
}

function TabIcon({ icon, active }: { readonly icon: typeof Menu01Icon; readonly active: boolean }) {
  return (
    <span className="relative grid h-7 w-11 place-items-center">
      {active ?
        (
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full bg-bg-3"
          />
        ) :
        null}
      <HugeiconsIcon
        icon={icon}
        aria-hidden="true"
        className="relative size-[22px]"
        strokeWidth={active ? 2.25 : 1.75}
      />
    </span>
  )
}
