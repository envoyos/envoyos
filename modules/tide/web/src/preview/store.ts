// The made-up world one preview tab runs on, kept in memory: the mock API reads and changes it, the panel toggles it,
// and both tell the app what changed through live events. Every change to the world (a suggestion accepted in the
// app, a toggle in the panel) is a named action saved in the tab's session storage and played again after a reload,
// so a refresh keeps the state being reviewed.
import type { LiveEvent } from "@envoyos/tide-domain/events/LiveEvent"
import type { ScenarioId } from "./world/cast.ts"
import { workspace } from "./world/workspace.ts"
import { newPersonWorld, type World } from "./world/World.ts"

/** How the mock answers a part of the API: as usual, slowly, never (stuck loading), or with a network error. */
export type NetworkMode = "normal" | "slow" | "loading" | "error"

/** How the live stream behaves: connected, dropped (reconnecting), refused as outdated, or refused as signed out. */
export type LiveMode = "connected" | "dropped" | "outdated" | "signedOut"

/** An action: a named change to the world with its arguments, saved so a reload plays it again. */
export interface Action {
  readonly name: string
  readonly args: ReadonlyArray<string | number | boolean | null>
}

type Apply = (world: World, ...args: Action["args"]) => ReadonlyArray<LiveEvent> | void

/** An action's definition: its name and what it does to the world. */
export interface ActionDef {
  readonly name: string
  readonly apply: Apply
}

/** A function that makes saved {@link Action}s of itself, with its definition for the store's registry. */
export interface DefinedAction {
  (...args: Action["args"]): Action
  readonly def: ActionDef
}

/**
 * Defines an action: a change to the world, returning the live events that tell the app. List it in `ACTIONS`
 * (`actions.ts`) for the store to play it again after a reload.
 */
export const defineAction = (name: string, apply: Apply): DefinedAction =>
  Object.assign((...args: Action["args"]): Action => ({ name, args }), { def: { name, apply } })

const ACTIONS_KEY = "tide:preview:actions"
const SETTINGS_KEY = "tide:preview:settings"

export interface Settings {
  network: Record<string, NetworkMode>
  live: LiveMode
  /** Every suggestion move is refused with a conflict, so the screens' rollback shows. */
  refuseMoves: boolean
  /** A new suggestion arrives on its own every half minute. */
  drip: boolean
  /** The server's models used the day's budget: Ask answers with the budget's words, and Home shows the meter. */
  outOfBudget: boolean
  /** Every Ask turn fails part way. */
  askFails: boolean
  /** The server has no Anthropic key: the models are off. */
  modelsOff: boolean
}

const DEFAULT_SETTINGS: Omit<Settings, "network"> = {
  live: "connected",
  refuseMoves: false,
  drip: false,
  outOfBudget: false,
  askFails: false,
  modelsOff: false
}

const readJson = <A>(key: string, fallback: A): A => {
  try {
    const text = sessionStorage.getItem(key)
    return text === null ? fallback : JSON.parse(text) as A
  } catch {
    return fallback
  }
}

/** The preview tab's world and settings. */
export class PreviewStore {
  readonly scenario: ScenarioId
  world: World
  settings: Settings
  #actions: Array<Action>
  #definitions: ReadonlyMap<string, Apply>
  #listeners = new Set<() => void>()
  #liveListeners = new Set<(event: LiveEvent | "bounce") => void>()
  #version = 0

  constructor(
    scenario: ScenarioId,
    definitions: ReadonlyArray<ActionDef>,
    now = Date.now(),
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  ) {
    this.#definitions = new Map(definitions.map((definition) => [definition.name, definition.apply]))
    this.scenario = scenario
    this.world = scenario === "newPerson" ?
      newPersonWorld(now, timeZone) :
      workspace(now, timeZone, (world, account, kind, at) => {
        this.#definitions.get("arriveSuggestion")?.(world, account, kind, at)
      })

    // Settings saved before a setting existed read it as its default.
    this.settings = { ...DEFAULT_SETTINGS, network: {}, ...readJson<Partial<Settings>>(SETTINGS_KEY, {}) }
    this.#actions = readJson<Array<Action>>(ACTIONS_KEY, [])
    for (const action of this.#actions) this.#definitions.get(action.name)?.(this.world, ...action.args)
  }

  /** Plays an action, saves it for reloads and tells the app what changed. */
  act(action: Action) {
    const apply = this.#definitions.get(action.name)
    if (apply === undefined) throw new Error(`No preview action "${action.name}"`)
    const events = apply(this.world, ...action.args) ?? []
    this.#actions.push(action)
    sessionStorage.setItem(ACTIONS_KEY, JSON.stringify(this.#actions))
    // A change no live event names (an account added, settings) restarts the stream instead: every live query reads.
    if (events.length === 0) this.bounce()
    for (const event of events) this.emit(event)
    this.#changed()
  }

  /** Changes the world for this page only: what the app does that isn't worth keeping across reloads. */
  update(change: (world: World) => void) {
    change(this.world)
    this.#changed()
  }

  /** Forgets every action and starts the scenario again. */
  reset() {
    sessionStorage.removeItem(ACTIONS_KEY)
    window.location.reload()
  }

  set<K extends Exclude<keyof Settings, "network">>(key: K, value: Settings[K]) {
    this.settings[key] = value
    this.#saveSettings()
    // The stream reconnects, so it reads the new mode and every live query reads again.
    if (key === "live") this.bounce()
  }

  setNetwork(area: string, mode: NetworkMode) {
    if (mode === "normal") delete this.settings.network[area]
    else this.settings.network[area] = mode
    this.#saveSettings()
  }

  /** Sends a live event to the app, as the server's stream would. */
  emit(event: LiveEvent) {
    for (const listener of this.#liveListeners) listener(event)
  }

  /** Ends every live stream: the app reconnects and reads every live query again. */
  bounce() {
    for (const listener of this.#liveListeners) listener("bounce")
  }

  onLive(listener: (event: LiveEvent | "bounce") => void): () => void {
    this.#liveListeners.add(listener)
    return () => this.#liveListeners.delete(listener)
  }

  /** For the panel: re-render when anything changes. */
  subscribe = (listener: () => void): () => void => {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }

  version = (): number => this.#version

  get actions(): ReadonlyArray<Action> {
    return this.#actions
  }

  #saveSettings() {
    sessionStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings))
    this.#changed()
  }

  #changed() {
    this.#version++
    for (const listener of this.#listeners) listener()
  }
}

let current: PreviewStore | undefined

/** The tab's store, made once by `install`. */
export const previewStore = (): PreviewStore => {
  if (current === undefined) throw new Error("Preview mode isn't installed")
  return current
}

export const createPreviewStore = (
  scenario: ScenarioId,
  definitions: ReadonlyArray<ActionDef>
): PreviewStore => {
  current = new PreviewStore(
    scenario,
    definitions,
    Date.now(),
    Intl.DateTimeFormat().resolvedOptions().timeZone
  )
  return current
}
