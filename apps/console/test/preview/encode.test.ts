/** Every preview fixture encodes through its endpoint's success schema. */
import { it } from "@effect/vitest"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import * as Testing from "@envoyos/preview/Testing"
import { Effect } from "effect"

import { castOf, scenarioIds } from "../../src/preview/cast.ts"
import { fixtures } from "../../src/preview/server/fixtures.ts"
import { makeWorld } from "../../src/preview/world/World.ts"

const now = Date.UTC(2026, 11, 22, 9)

it.effect("every fixture of every scenario encodes through its success schema", () =>
  Effect.forEach(
    scenarioIds,
    (scenario) => Testing.checkFixtures(EnvoyosApi, fixtures, makeWorld(castOf(scenario), now))
  ))
