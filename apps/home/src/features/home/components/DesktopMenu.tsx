/**
 * Home menus use the browser's light dismissal and keyboard focus return.
 * @stability unstable
 * @since 0.0.1
 */
import { IdentityMark } from "@envoyos/react-host/IdentityMark"
import { Search } from "@envoyos/ui/icons"
import { type ReactNode, useRef } from "react"

import { MenuTime } from "./Widgets.tsx"

/** @internal */
export type Panel = "Applications" | "Appearance" | "Activity" | "Resources"

function Menu({ name, children, icon }: { name: string; children: ReactNode; icon?: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)

  return (
    <div className="desk-menu">
      <button
        aria-label={name}
        popoverTarget={"menu-" + name}
        onClick={(event) => {
          const left = event.currentTarget.getBoundingClientRect().left
          if (panel.current) panel.current.style.left = Math.max(6, Math.min(left, innerWidth - 244)) + "px"
        }}
      >
        {icon}
        {name}
      </button>
      <div
        ref={panel}
        id={"menu-" + name}
        popover="auto"
        className="desk-dropdown"
        onClick={() => panel.current?.hidePopover()}
      >
        {children}
      </div>
    </div>
  )
}

/** @internal */
export function DesktopMenu({ brand, image, show, search, resources, toggleWidgets, widgets, hide, restore }: {
  brand: string
  image?: string | null | undefined
  show: (panel: Panel) => void
  search: () => void
  resources: boolean
  toggleWidgets: () => void
  widgets: boolean
  hide: () => void
  restore: Panel | null
}) {
  return (
    <header className="desk-bar">
      <Menu name="Desktop" icon={<IdentityMark app="home" size={19} fallback={image} />}>
        <span className="block truncate px-3 py-2 font-semibold">{brand}</span>
        <button onClick={() => show("Applications")}>Applications</button>
        <button onClick={() => show("Activity")}>Activity</button>
        <button onClick={() => show("Appearance")}>Appearance…</button>
        <button onClick={toggleWidgets}>{widgets ? "Hide" : "Show"} Widgets</button>
        {resources && <button onClick={() => show("Resources")}>Resources</button>}
      </Menu>
      <Menu name="View">
        <button onClick={toggleWidgets}>{widgets ? "Hide" : "Show"} Widgets</button>
        <button onClick={() => show("Appearance")}>Change Wallpaper…</button>
        <button onClick={() => show("Applications")}>Customize App Icons…</button>
      </Menu>
      <Menu name="Go">
        <button onClick={search}>
          Find an App… <kbd>{/Mac/.test(navigator.platform) ? "⌘" : "Ctrl "}K</kbd>
        </button>
        <button onClick={() => show("Applications")}>Applications</button>
        <button onClick={() => show("Activity")}>Activity</button>
        {resources && <button onClick={() => show("Resources")}>Resources</button>}
      </Menu>
      <Menu name="Window">
        <button onClick={hide}>Show Desktop</button>
        {restore && <button onClick={() => show(restore)}>Restore {restore}</button>}
        <button onClick={() => show("Appearance")}>Appearance</button>
      </Menu>
      <div className="flex-1" />
      <button onClick={search} aria-label="Open app search" title="Find an app">
        <Search size={16} />
      </button>
      <button aria-label="Appearance" title="Appearance" onClick={() => show("Appearance")}>
        <svg aria-hidden width="18" height="18" viewBox="0 0 18 18" fill="currentColor">
          <path
            fillRule="evenodd"
            d="M4 1.5h10a3.2 3.2 0 0 1 0 6.4H4a3.2 3.2 0 0 1 0-6.4m.3 1.3a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8M4 10h10a3.2 3.2 0 0 1 0 6.4H4A3.2 3.2 0 0 1 4 10m9.7 1.3a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8"
          />
        </svg>
      </button>
      <button aria-label="Show activity" onClick={() => show("Activity")}>
        <MenuTime />
      </button>
    </header>
  )
}

/** @internal */
export function Folder({ name, show }: { name: Panel; show: (panel: Panel) => void }) {
  return (
    <button className="desk-folder" onClick={() => show(name)}>
      <span className="folder-art">
        <span />
      </span>
      <span>{name}</span>
    </button>
  )
}
