/**
 * Runs Share's production atoms against the preview server, as the preview page does, and reads the screen state the
 * way `useShareState` derives it. Import `./browser.ts` first: the share atoms read `location` when they load.
 */
import * as Store from "@envoyos/preview/Store"
import { Effect, Layer } from "effect"
import { KeyValueStore } from "effect/persistence"
import { AsyncResult, type Atom, AtomRegistry } from "effect/reactivity"
import { createElement } from "react"
import { renderToString } from "react-dom/server"

import {
  checkAtom,
  commentAtom,
  currentFileAtom,
  downloadAtom,
  endedAtom,
  itemAtom,
  reviewedAtom,
  sendTextAtom
} from "../../src/features/share/atoms/access.ts"
import { attemptsAtom, redeemAtom } from "../../src/features/share/atoms/redeem.ts"
import { discardUploadAtom, sendFileAtom, uploadAtom } from "../../src/features/share/atoms/upload.ts"
import type { ShareActions } from "../../src/features/share/hooks/useShareState.ts"
import { deriveShareState, type ShareState } from "../../src/features/share/model/shareState.ts"
import { ShareScreen } from "../../src/features/share/screens/ShareScreen.tsx"
import type { Scenario } from "../../src/preview/cast.ts"
import { install, preview } from "../../src/preview/install.ts"
import { linkOf, type World } from "../../src/preview/world/share.ts"

export const now = Date.UTC(2026, 11, 22, 9)

/** The scenario's preview over a fresh in-memory session storage. */
export const tab = (scenario: Scenario) =>
  preview(scenario, { now }).pipe(Layer.provideMerge(KeyValueStore.layerMemory))

/** A registry wired to the preview, as the preview entry wires the page's. */
export const page = Effect.gen(function*() {
  const registry = AtomRegistry.make()
  yield* install(registry)
  // The screen subscribes to these for as long as it shows the link.
  yield* Effect.forEach(
    [
      itemAtom,
      attemptsAtom,
      checkAtom,
      downloadAtom,
      sendTextAtom,
      commentAtom,
      sendFileAtom,
      discardUploadAtom
    ] as ReadonlyArray<Atom.Atom<unknown>>,
    (atom) => Effect.acquireRelease(Effect.sync(() => registry.mount(atom)), (release) => Effect.sync(release)),
    { discard: true }
  )

  return registry
})

/** The screen state, derived from the atoms as the hook derives it. `commented` is true after a comment. */
export const stateOf = (registry: AtomRegistry.AtomRegistry, fragment: string, commented = false): ShareState =>
  deriveShareState({
    fragment: !!fragment,
    ended: registry.get(endedAtom),
    attempts: registry.get(attemptsAtom),
    redeem: registry.get(redeemAtom),
    item: registry.get(itemAtom),
    file: registry.get(currentFileAtom),
    reviewed: registry.get(reviewedAtom),
    comment: commented ? registry.get(commentAtom) : undefined,
    verified: !AsyncResult.isFailure(registry.get(checkAtom)),
    upload: registry.get(uploadAtom)
  })

/** Wait until `state` matches, or fail with the last state after four seconds. */
export const until = Effect.fnUntraced(function*(
  read: () => ShareState,
  matches: (state: ShareState) => boolean,
  timeout = 4000
) {
  for (let waited = 0; waited < timeout; waited += 20) {
    const state = read()
    if (matches(state)) return state
    yield* Effect.sleep(20)
  }

  return yield* Effect.die(new Error("The screen stayed " + JSON.stringify(read())))
})

/** Whether the state shows its item fully loaded. */
export const settled = (state: ShareState) =>
  !["Checking", "NeedsPassphrase"].includes(state._tag) && !(state._tag === "Ready" && state.loading)

/** The link `id` of the current world, with its fragment and passphrase. */
export const link = Effect.fnUntraced(function*(id: string) {
  return linkOf(yield* Store.read<World>(), id)!
})

/** Redeem `id` with its own passphrase, or with `passphrase`, and wait until the screen settles. */
export const open = Effect.fnUntraced(function*(
  registry: AtomRegistry.AtomRegistry,
  id: string,
  passphrase?: string
) {
  const { fragment, passphrase: own } = yield* link(id)
  const given = passphrase ?? own ?? undefined
  registry.set(redeemAtom, { fragment, ...(given ? { passphrase: given } : {}) })

  return yield* until(() => stateOf(registry, fragment), settled)
})

const ignore = () => {}

const actions: ShareActions = {
  open: ignore,
  retryPreview: ignore,
  verify: ignore,
  download: ignore,
  sendText: () => Promise.resolve(false),
  comment: () => Promise.resolve(false),
  chooseFile: ignore,
  sendFile: ignore,
  pause: ignore,
  discard: ignore
}

/** Render the production screen for `state`. */
export const render = (registry: AtomRegistry.AtomRegistry, state: ShareState) =>
  renderToString(
    createElement(ShareScreen, { state, upload: registry.get(uploadAtom), busy: false, concealed: false, actions })
  )
