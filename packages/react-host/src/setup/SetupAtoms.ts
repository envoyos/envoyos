/**
 * The setup's reads and writes. Both Home and Console set the connection these use, so the same steps work in each.
 * @stability unstable
 * @since 0.0.1
 */
import { setup } from "@envoyos/api/Setup"
import * as Connection from "@envoyos/client/Connection"
import * as Endpoint from "@envoyos/client/Endpoint"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { QuickStart } from "@envoyos/protocol/ai/QuickStart"
import type {
  ApplySetup,
  ConnectAxiom,
  ConnectCloudflare,
  InstallApp,
  SkipStep,
  StageProvider
} from "@envoyos/protocol/Setup"
import { Atom } from "effect/reactivity"

import { retainOnOutage } from "../Launch.tsx"

const api = Endpoint.group(setup, { baseUrl: "" })

const changed = { reactivityKeys: queryKeys.setup.invalidate }

/**
 * The state of every step. The last answer stays while the server restarts.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const setupAtom = Connection.runtime.atom(Endpoint.declared(api.state({}))).pipe(
  Atom.withReactivity(queryKeys.setup.list),
  Atom.refreshOnWindowFocus,
  retainOnOutage,
  Atom.setIdleTTL(0)
)

/**
 * The installed apps and those the owner can add.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const setupAppsAtom = Connection.runtime.atom(Endpoint.declared(api.apps({}))).pipe(
  Atom.withReactivity(queryKeys.setup.list),
  retainOnOutage,
  Atom.setIdleTTL(0)
)

/**
 * Whether the owner's Telegram chat is linked. Unlike the other reads, a change of the setup does not repeat it.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const telegramAtom = Connection.runtime.atom(Endpoint.declared(api.telegram({}))).pipe(
  retainOnOutage,
  Atom.setIdleTTL(0)
)

/**
 * Puts a step off, or takes that back.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const skipStep = Connection.runtime.fn<typeof SkipStep.Type>()(
  (payload) => Endpoint.declared(api.skip({ payload })),
  { ...changed, concurrent: true }
)

/**
 * Keeps Home on the setup, or leaves it.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const openSetup = Connection.runtime.fn<boolean>()(
  (open) => Endpoint.declared(api.open({ payload: { open } })),
  changed
)

/**
 * Puts Console's reminder away, or brings it back.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const dismissSetup = Connection.runtime.fn<boolean>()(
  (dismissed) => Endpoint.declared(api.dismiss({ payload: { dismissed } })),
  changed
)

/**
 * Prepares the buckets behind one Cloudflare token.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const connectCloudflare = Connection.runtime.fn<typeof ConnectCloudflare.Type>()(
  (payload) => Endpoint.declared(api.cloudflare({ payload })),
  changed
)

/**
 * Prepares the Axiom datasets behind one token.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const connectAxiom = Connection.runtime.fn<typeof ConnectAxiom.Type>()(
  (payload) => Endpoint.declared(api.axiom({ payload })),
  changed
)

/**
 * Tests values typed by hand and keeps them for the save.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const stageProvider = Connection.runtime.fn<typeof StageProvider.Type>()(
  (payload) => Endpoint.declared(api.stage({ payload })),
  changed
)

/**
 * Saves the waiting steps with one restart of the server.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const applySetup = Connection.runtime.fn<typeof ApplySetup.Type>()(
  (payload) => Endpoint.declared(api.apply({ payload })),
  changed
)

/**
 * Sets up AI for every app from one provider.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const quickStart = Connection.runtime.fn<typeof QuickStart.Type>()(
  (payload) => Endpoint.declared(api.ai({ payload })),
  {
    reactivityKeys: [
      ...queryKeys.setup.invalidate,
      ...queryKeys.profiles.invalidate,
      ...queryKeys.providers.invalidate,
      ...queryKeys.budgets.invalidate
    ]
  }
)

/**
 * Creates the link that connects the owner's chat.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const linkTelegram = Connection.runtime.fn<void>()(() => Endpoint.declared(api.telegramLink({})))

/**
 * Sends one test message to the linked chat.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const testTelegram = Connection.runtime.fn<void>()(() => Endpoint.declared(api.telegramTest({})))

/**
 * Installs one app from the catalog.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const installApp = Connection.runtime.fn<typeof InstallApp.Type>()(
  (payload) => Endpoint.declared(api.install({ payload })),
  changed
)
