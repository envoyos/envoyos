import type { Database } from "@envoyos/database/Database"
import { Effect, Layer } from "effect"

import { Postgres } from "../setup/Postgres.ts"

/**
 * Runs `effect` as the migrator. The runtime role never deletes some rows, such as deliveries or setting revisions, so
 * a case that must start without another case's rows clears them this way.
 */
export const asMigrator = <A, E, R>(effect: Effect.Effect<A, E, R | Database>) =>
  Effect.flatMap(Postgres, ({ backup }) => effect.pipe(Effect.provide(Layer.fresh(backup))))
