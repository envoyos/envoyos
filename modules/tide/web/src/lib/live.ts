// The live stream (`GET /tide/events`): while signed-in pages are open, the server says what changed and the atoms that
// show it read again. Events are a wake-up, not the record: after a reconnect every query tagged `live` reads again.
import { ClientOutdated, Unauthenticated } from "@envoyos/tide-domain/Errors"
import { heartbeatInterval, type LiveEvent } from "@envoyos/tide-domain/events/LiveEvent"
import * as Data from "effect/Data"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Atom from "effect/reactivity/Atom"
import * as Reactivity from "effect/reactivity/Reactivity"
import * as Schedule from "effect/Schedule"
import * as Stream from "effect/Stream"
import {
  accountsReactivityKey,
  cyclesReactivityKey,
  devicesReactivityKey,
  liveReactivityKey,
  memoryReactivityKey,
  peopleReactivityKey,
  planReactivityKey,
  sessionReactivityKey,
  suggestionsReactivityKey,
  TideApiClient
} from "./api/client.ts"

/**
 * The stream's state, for whatever shows it: `outdated` means this build must reload, `signedOut` that the session
 * ended (the stream needs one).
 */
export type Connection = "connecting" | "live" | "reconnecting" | "outdated" | "signedOut"

export const connectionAtom = Atom.make<Connection>("connecting")

/** The stream ended or went silent (a deploy, a restart, a dead proxy): treated as a dropped connection. */
class StreamClosed extends Data.TaggedError("StreamClosed") {}

/** What each event makes the screens read again. */
const keysOf = (event: LiveEvent): ReadonlyArray<string> => {
  switch (event._tag) {
    case "Refresh":
      return [liveReactivityKey]
    case "Heartbeat":
      return []
    case "DevicePaired":
      return [devicesReactivityKey]
    case "MemoryChanged":
      return [memoryReactivityKey]
    // A cycle writes suggestions, so they read the cycles again too: Home's header shows the last one.
    case "SuggestionCreated":
    case "SuggestionChanged":
    case "ReminderSent":
      return [suggestionsReactivityKey, planReactivityKey, cyclesReactivityKey]
    case "SuggestionPosted":
      return [suggestionsReactivityKey, planReactivityKey, accountsReactivityKey]
    case "CaptureParsed":
      return [accountsReactivityKey, suggestionsReactivityKey, planReactivityKey, peopleReactivityKey]
    case "WaitingChanged":
      return [peopleReactivityKey]
    // A window comes with its suggestion: Home's windows and list both read again.
    case "WindowOpened":
      return [suggestionsReactivityKey]
  }
}

// 1s, 2s, 4s… between attempts, never more than 30s.
const reconnectSchedule = Schedule.min([Schedule.exponential("1 second"), Schedule.spaced("30 seconds")])

/**
 * The latest live event. Mount it while signed-in pages show: it connects, reads again what each event changed, and
 * reconnects with backoff (then reads every `live` query again). A session that ended or a build the server no longer
 * speaks to stops it, and `connectionAtom` says which.
 */
export const liveEventAtom = TideApiClient.runtime.atom((get) => {
  let reconnecting = false
  const setConnection = (connection: Connection) =>
    Effect.sync(() => {
      reconnecting = connection === "reconnecting"
      get.set(connectionAtom, connection)
    })

  return Stream.unwrap(TideApiClient.use((client) => client.events.watch())).pipe(
    Stream.tap((event) =>
      Effect.andThen(
        reconnecting
          ? Effect.andThen(setConnection("live"), Reactivity.invalidate([liveReactivityKey]))
          : setConnection("live"),
        Reactivity.invalidate(keysOf(event))
      )
    ),
    Stream.timeoutOrElse({
      duration: Duration.times(heartbeatInterval, 3),
      orElse: () => Stream.fail(new StreamClosed())
    }),
    Stream.concat(Stream.fail(new StreamClosed())),
    Stream.catch((error) =>
      error instanceof ClientOutdated || error instanceof Unauthenticated
        ? Stream.fromEffect(
          error instanceof ClientOutdated
            ? setConnection("outdated")
            : Effect.andThen(setConnection("signedOut"), Reactivity.invalidate([sessionReactivityKey]))
        ).pipe(
          Stream.drain,
          Stream.concat(Stream.never)
        )
        : Stream.fromEffect(setConnection("reconnecting")).pipe(Stream.drain, Stream.concat(Stream.fail(error)))
    ),
    Stream.retry(reconnectSchedule)
  )
})
