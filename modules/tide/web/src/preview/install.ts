import type { SuggestionKind } from "@envoyos/tide-domain/suggestions/Kinds"
import { ACTIONS } from "./actions.ts"
import { areaOf } from "./network.ts"
import { mountPanel } from "./panel/mount.tsx"
import { mockApi } from "./server/MockApi.ts"
import { createPreviewStore } from "./store.ts"
import { fakeUploads } from "./uploads.ts"
import type { ScenarioId } from "./world/cast.ts"
import { arriveSuggestion } from "./world/toggles.ts"

const NORMAL_MS = 300
const SLOW_MS = 2_500
const DRIP_MS = 30_000
const DRIP_KINDS: ReadonlyArray<SuggestionKind> = ["reply", "post", "quote", "thread", "mentionReply"]

export const install = (scenario: ScenarioId) => {
  const store = createPreviewStore(scenario, ACTIONS)
  const api = mockApi(store)
  const realFetch = window.fetch.bind(window)

  window.fetch = async (input, init) => {
    const request = new Request(input, init)
    const path = new URL(request.url).pathname
    if (!path.startsWith("/tide/")) return realFetch(input, init)

    const area = areaOf(request.method, path)
    const mode = area === undefined ? "normal" : store.settings.network[area] ?? "normal"
    if (mode === "loading") return new Promise<Response>(() => {})
    if (mode === "error") throw new TypeError("Failed to fetch (preview: this area is set to fail)")
    await new Promise((resolve) => setTimeout(resolve, mode === "slow" ? SLOW_MS : NORMAL_MS))
    return api.handler(request)
  }

  fakeUploads(store)

  let dripped = 0
  setInterval(() => {
    if (!store.settings.drip) return
    store.act(arriveSuggestion(null, DRIP_KINDS[dripped++ % DRIP_KINDS.length]!, Date.now()))
  }, DRIP_MS)

  mountPanel()
}
