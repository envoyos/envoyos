/**
 * Home menus use the browser's light dismissal and keyboard focus return.
 * @stability unstable
 * @since 0.0.1
 */
import { Glass } from "@envoyos/glass-ui"
import { type ReactNode, useRef } from "react"

import { MenuTime } from "./Widgets.tsx"

/** @internal */
export type Panel = "Applications" | "Appearance" | "Activity" | "Resources" | "Calendar"

function Menu({ name, children, icon }: { name: string; children: ReactNode; icon?: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)

  return (
    <div className="desk-menu">
      <button
        aria-label={name}
        popoverTarget={"menu-" + name}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" || !panel.current) return
          event.preventDefault()
          if (!panel.current.matches(":popover-open")) event.currentTarget.click()
          panel.current.querySelector("button")?.focus()
        }}
        onPointerEnter={(event) => {
          if (
            event.pointerType === "mouse" && !panel.current?.matches(":popover-open") &&
            document.querySelector(".desk-dropdown:popover-open")
          ) event.currentTarget.click()
        }}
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
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
          event.preventDefault()
          const options = Array.from(event.currentTarget.querySelectorAll("button"))
          const index = options.findIndex((option) => option === document.activeElement)
          options[(index + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length]?.focus()
        }}
        onClick={() => panel.current?.hidePopover()}
      >
        <Glass
          tint="var(--menu-tint)"
          fallback="var(--color-popover)"
          radius={16}
          bevel={6}
          blur={26}
          className="p-1.5"
        >
          {children}
        </Glass>
      </div>
    </div>
  )
}

/** @internal */
export function DesktopMenu(
  { unread, brand, image, windows, front, show, search, resources, toggleWidgets, widgets, hide, restore }: {
    windows: Array<Panel>
    front: Panel | undefined
    unread: boolean
    brand: string
    image?: string | null | undefined
    show: (panel: Panel) => void
    search: () => void
    resources: boolean
    toggleWidgets: () => void
    widgets: boolean
    hide: () => void
    restore: Panel | null
  }
) {
  return (
    <header className="desk-bar">
      <Menu
        name="Home"
        icon={image
          ? <img alt="" className="size-4 rounded-full object-cover" src={image} />
          : (
            <svg width="17" height="17" aria-hidden viewBox="0 0 20 20" fill="currentColor">
              <path d="M2 9 9 2.6a1.5 1.5 0 0 1 2 0L18 9v7a2 2 0 0 1-2 2h-4v-6H8v6H4a2 2 0 0 1-2-2z" />
            </svg>
          )}
      >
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
      <Menu name="Apps">
        <button onClick={search}>
          Find an App… <kbd>{/Mac/.test(navigator.platform) ? "⌘" : "Ctrl "}K</kbd>
        </button>
        <button onClick={() => show("Applications")}>Applications</button>
        <button onClick={() => show("Activity")}>Activity</button>
        {resources && <button onClick={() => show("Resources")}>Resources</button>}
      </Menu>
      <Menu name="Window">
        <button onClick={hide}>Show Desktop</button>
        {windows.map((name) => (
          <button key={name} onClick={() => show(name)}>
            {restore === name ? "Restore " : ""}
            {name}
            <span>{front === name ? "✓" : ""}</span>
          </button>
        ))}
        {!windows.includes("Appearance") && <button onClick={() => show("Appearance")}>Appearance</button>}
      </Menu>
      <div className="flex-1" />
      <button
        onClick={() => show("Activity")}
        aria-label="Show Activity"
        className="relative"
        title={unread ? "Unread activity" : "Activity"}
      >
        {unread && <span className="absolute top-1 right-1 size-1.5 rounded-full bg-red-400" />}
        <svg
          width="17"
          height="17"
          viewBox="0 0 20 20"
          aria-hidden
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 14c1-1.5 1.8-2 1.8-7a5.2 5.2 0 0 1 10.4 0c0 5 .8 5.5 1.8 7ZM8 17q2 2 4 0" />
        </svg>
      </button>
      <button onClick={search} aria-label="Open app search" title="Find an app">
        <svg
          aria-hidden
          width="16"
          height="16"
          viewBox="0 0 16 16"
          stroke="currentColor"
          fill="none"
          strokeWidth="1.8"
          strokeLinecap="round"
        >
          <circle cx="6.5" cy="6.5" r="5" />
          <path d="m10 10 4.5 4.5" />
        </svg>
      </button>
      <button aria-label="Appearance" title="Appearance" onClick={() => show("Appearance")}>
        <svg aria-hidden width="18" height="18" viewBox="0 0 18 18" fill="currentColor">
          <path
            fillRule="evenodd"
            d="M4 1.5h10a3.2 3.2 0 0 1 0 6.4H4a3.2 3.2 0 0 1 0-6.4m.3 1.3a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8M4 10h10a3.2 3.2 0 0 1 0 6.4H4A3.2 3.2 0 0 1 4 10m9.7 1.3a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8"
          />
        </svg>
      </button>
      <button aria-label="Calendar" onClick={() => show("Calendar")}>
        <MenuTime />
      </button>
    </header>
  )
}
