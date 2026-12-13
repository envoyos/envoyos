import { appName } from "../../../lib/identity.ts"
// The app's screens, as the sidebar, the phone's tab bar and the command palette list them.
import type { HotkeySequence } from "@tanstack/react-hotkeys"

/** A screen's path. */
export type ScreenPath =
  | "/home"
  | "/suggestions"
  | "/asks"
  | "/calendar"
  | "/growth"
  | "/people"
  | "/library"
  | "/activity"
  | "/settings"

/** The views in the sidebar, the screens the palette keeps under More, and settings. */
export type Section = "views" | "more" | "setup"

export interface Screen {
  readonly to: ScreenPath
  readonly label: string
  readonly section: Section
  /** Extra words the palette matches. */
  readonly keywords: ReadonlyArray<string>
  /** Keys pressed one after the other, outside a text field, that go to the screen. */
  readonly hotkey?: HotkeySequence
}

export const SCREENS: ReadonlyArray<Screen> = [
  {
    to: "/home",
    label: "Home",
    section: "views",
    keywords: ["brief", "daily"],
    hotkey: ["G", "H"]
  },
  {
    to: "/suggestions",
    label: "Suggestions",
    section: "views",
    keywords: ["replies", "posts", "threads", "waiting"],
    hotkey: ["G", "I"]
  },
  {
    to: "/calendar",
    label: "Calendar",
    section: "views",
    keywords: ["week", "schedule", "plan", "tray"],
    hotkey: ["G", "C"]
  },
  {
    to: "/growth",
    label: "Growth",
    section: "views",
    keywords: ["analytics", "followers", "results", "posts", "what works", "audience", "niche", "feed"],
    hotkey: ["G", "A"]
  },
  {
    to: "/people",
    label: "People",
    section: "views",
    keywords: ["followers", "circles", "profiles", "relationships"],
    hotkey: ["G", "P"]
  },
  {
    to: "/asks",
    label: `Ask ${appName}`,
    section: "more",
    keywords: ["conversations", "history", "chat", "past asks"]
  },
  { to: "/library", label: "Library", section: "more", keywords: ["posts", "bookmarks", "saved"], hotkey: ["G", "L"] },
  { to: "/activity", label: "Activity", section: "more", keywords: ["sessions", "history", "seen"] },
  {
    to: "/settings",
    label: "Settings",
    section: "setup",
    keywords: ["preferences", "memory", "agent", "accounts"],
    hotkey: ["G", "S"]
  }
]

/** The sidebar's views, and the phone's tab bar. */
export const VIEWS: ReadonlyArray<Screen> = SCREENS.filter((screen) => screen.section === "views")

/** Sidebar destinations outside the phone tab bar, listed under More in the palette. */
export const MORE: ReadonlyArray<Screen> = SCREENS.filter((screen) => screen.section === "more")

/** Whether `pathname` is the screen at `to` or one of its pages. */
export const isAt = (pathname: string, to: ScreenPath): boolean => pathname === to || pathname.startsWith(`${to}/`)

/** Opens and closes the command palette, even while typing. */
export const PALETTE_HOTKEY = "Mod+K"
