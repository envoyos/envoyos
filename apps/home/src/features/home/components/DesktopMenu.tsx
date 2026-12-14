/**
 * Workspace menus and utilities.
 * @stability unstable
 * @since 0.0.1
 */
import { Menu, Menubar, Toolbar } from "@envoyos/glass-ui"

import { MenuTime } from "./Widgets.tsx"

/** @internal */
export type Panel = "Applications" | "Appearance" | "Activity" | "Resources" | "Calendar"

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
      <Menubar.Root aria-label="Workspace">
        <Menubar.Menu>
          <Menubar.Trigger aria-label="Home">
            {image
              ? <img alt="" className="size-4 rounded-full object-cover" src={image} />
              : (
                <svg width="17" height="17" aria-hidden viewBox="0 0 20 20" fill="currentColor">
                  <path d="M2 9 9 2.6a1.5 1.5 0 0 1 2 0L18 9v7a2 2 0 0 1-2 2h-4v-6H8v6H4a2 2 0 0 1-2-2z" />
                </svg>
              )}
            Home
          </Menubar.Trigger>
          <Menubar.Popup>
            <Menu.Group>
              <Menu.GroupLabel>{brand}</Menu.GroupLabel>
              <Menu.Item onClick={() => show("Applications")}>Applications</Menu.Item>
              <Menu.Item onClick={() => show("Activity")}>Activity</Menu.Item>
              <Menu.Item onClick={() => show("Appearance")}>Appearance…</Menu.Item>
              <Menu.Item onClick={toggleWidgets}>{widgets ? "Hide" : "Show"} Widgets</Menu.Item>
              {resources && <Menu.Item onClick={() => show("Resources")}>Resources</Menu.Item>}
            </Menu.Group>
          </Menubar.Popup>
        </Menubar.Menu>
        <Menubar.Menu>
          <Menubar.Trigger className="desk-extra">View</Menubar.Trigger>
          <Menubar.Popup>
            <Menu.Item onClick={toggleWidgets}>{widgets ? "Hide" : "Show"} Widgets</Menu.Item>
            <Menu.Item onClick={() => show("Appearance")}>Change Wallpaper…</Menu.Item>
            <Menu.Item onClick={() => show("Applications")}>Customize App Icons…</Menu.Item>
          </Menubar.Popup>
        </Menubar.Menu>
        <Menubar.Menu>
          <Menubar.Trigger className="desk-extra">Apps</Menubar.Trigger>
          <Menubar.Popup>
            <Menu.Item onClick={search}>
              Find an App… <kbd>{/Mac/.test(navigator.platform) ? "⌘" : "Ctrl "}K</kbd>
            </Menu.Item>
            <Menu.Item onClick={() => show("Applications")}>Applications</Menu.Item>
            <Menu.Item onClick={() => show("Activity")}>Activity</Menu.Item>
            {resources && <Menu.Item onClick={() => show("Resources")}>Resources</Menu.Item>}
          </Menubar.Popup>
        </Menubar.Menu>
        <Menubar.Menu>
          <Menubar.Trigger className="desk-extra">Window</Menubar.Trigger>
          <Menubar.Popup>
            <Menu.Item onClick={hide}>Show Desktop</Menu.Item>
            {windows.map((name) => (
              <Menu.Item key={name} icon={front === name ? "✓" : null} onClick={() => show(name)}>
                {restore === name ? "Restore " : ""}
                {name}
              </Menu.Item>
            ))}
            {!windows.includes("Appearance") && <Menu.Item onClick={() => show("Appearance")}>Appearance</Menu.Item>}
          </Menubar.Popup>
        </Menubar.Menu>
      </Menubar.Root>
      <Toolbar.Root aria-label="System">
        <Toolbar.Button
          icon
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
        </Toolbar.Button>
        <Toolbar.Button icon onClick={search} aria-label="Open app search" title="Find an app">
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
        </Toolbar.Button>
        <Toolbar.Button icon aria-label="Appearance" title="Appearance" onClick={() => show("Appearance")}>
          <svg aria-hidden width="18" height="18" viewBox="0 0 18 18" fill="currentColor">
            <path
              fillRule="evenodd"
              d="M4 1.5h10a3.2 3.2 0 0 1 0 6.4H4a3.2 3.2 0 0 1 0-6.4m.3 1.3a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8M4 10h10a3.2 3.2 0 0 1 0 6.4H4A3.2 3.2 0 0 1 4 10m9.7 1.3a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8"
            />
          </svg>
        </Toolbar.Button>
        <Toolbar.Button aria-label="Calendar" onClick={() => show("Calendar")}>
          <MenuTime />
        </Toolbar.Button>
      </Toolbar.Root>
    </header>
  )
}
