// What the person sets in the popup and the options page, kept in `chrome.storage.local` under `settings`: where tide
// is, the device token pairing gave, what to capture, what stays on this computer, and what tide shows inside X. The
// background reads them for every record and upload; the overlay for what it shows.

/** How long captures stay on this computer, whether or not they uploaded. */
export type KeepLocal = "off" | "1d" | "7d" | "30d"

const KEEP_MS: Record<KeepLocal, number> = { off: 0, "1d": 86_400_000, "7d": 7 * 86_400_000, "30d": 30 * 86_400_000 }

/** How long `keepLocal` keeps captures, in ms (0: none are kept). */
export const keepMsOf = (keepLocal: KeepLocal): number => KEEP_MS[keepLocal]

/** What tide shows inside X: `on` for any of it, then each piece. */
export interface OverlaySettings {
  readonly on: boolean
  /** A dot on posts tide suggested answering, or that answered one. */
  readonly dots: boolean
  /** Ask tide on every post. */
  readonly ask: boolean
  /** Check with tide in X's composer. */
  readonly check: boolean
  /** Circle, reply rule and waiting on profiles and hover cards. */
  readonly badges: boolean
}

/** The extension's settings. */
export interface Settings {
  /** The envoyos API origin used for pairing and capture. */
  readonly serverUrl: string
  /** The device token pairing gave (`ingest`, `read` and `ask`); none until paired. */
  readonly token: string | null
  /** Nothing is captured while paused. */
  readonly paused: boolean
  /** Posts on screen, clicks, pages opened and videos played (`seen`, `ui` and `nav` records). */
  readonly captureInterface: boolean
  /** The account's analytics pages. */
  readonly captureAnalytics: boolean
  /** Nothing is uploaded or sent while offline; every capture stays on this computer until cleared. */
  readonly offline: boolean
  readonly keepLocal: KeepLocal
  /** Off entirely while offline: it would send post ids to tide. */
  readonly overlay: OverlaySettings
}

export const DEFAULT_SETTINGS: Settings = {
  serverUrl: "https://api.envoyos.xyz",
  token: null,
  paused: false,
  captureInterface: true,
  captureAnalytics: true,
  offline: false,
  keepLocal: "7d",
  overlay: { on: true, dots: true, ask: true, check: true, badges: true }
}

const KEY = "settings"

const settingsOf = (stored: Partial<Settings> | undefined): Settings => ({
  ...DEFAULT_SETTINGS,
  ...stored,
  overlay: { ...DEFAULT_SETTINGS.overlay, ...stored?.overlay }
})

/** The settings as stored, with the defaults for anything never set. */
export const readSettings = async (): Promise<Settings> => {
  const stored = (await chrome.storage.local.get(KEY))[KEY] as Partial<Settings> | undefined
  return settingsOf(stored)
}

/** Changes some settings, keeping the rest. */
export const writeSettings = async (changes: Partial<Settings>): Promise<Settings> => {
  const settings = { ...(await readSettings()), ...changes }
  await chrome.storage.local.set({ [KEY]: settings })
  return settings
}

/** Calls `listener` whenever the settings change. */
export const onSettingsChanged = (listener: (settings: Settings) => void) =>
  // `chrome.storage.onChanged` with the area's name, not `storage.local.onChanged`, which Orion and older browsers lack.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[KEY] !== undefined) {
      listener(settingsOf(changes[KEY].newValue as Partial<Settings> | undefined))
    }
  })

/** `url` as an origin tide can be reached at, or `undefined` when it isn't an http(s) address. */
export const serverOrigin = (url: string): string | undefined => {
  try {
    const parsed = new URL(url.trim())
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.origin : undefined
  } catch {
    return undefined
  }
}
