/**
 * The shared PostgreSQL readings for the Database page.
 * @stability unstable
 * @since 0.0.1
 */
import { Atom } from "effect/reactivity"

import type { View } from "../../../lib/routeView.ts"
import { sampleAtom } from "../../observability/atoms/samples.ts"

/**
 * The database panel for one time window. It shares its request with the overview's database reading.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const databaseAtom = Atom.family((since: View["since"]) => sampleAtom("database", since))
