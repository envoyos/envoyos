import { it } from "@effect/vitest"
import type * as Store from "@envoyos/preview/Store"
import * as Testing from "@envoyos/preview/Testing"

import { actions } from "../../src/preview/actions/Actions.ts"
import { storeLayer } from "../../src/preview/install.ts"

const now = Date.UTC(2026, 11, 22, 9)

// One entry per action, grouped by domain. Each domain adds an entry for every action it defines.
const entries: ReadonlyArray<Store.Entry> = [
  // Domain A: platform, settings and overview

  // Domain B: execution, activity, access and data

  // Domain C: observability, intelligence and connections
]

it.effect("every action applies and replays to the same world", () =>
  Testing.checkReplay({ layer: storeLayer("household", now), actions, entries }))
