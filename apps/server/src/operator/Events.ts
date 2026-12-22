/**
 * Operator commands for the event history, replay and subscriber controls.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/api/Contract"
import { catalogue } from "@envoyos/events/Events"
import * as History from "@envoyos/events/History"
import * as Replay from "@envoyos/events/Replay"
import { Console, Effect, Option } from "effect"
import { Argument, Command, Flag } from "effect/cli"

import { id } from "./Arguments.ts"
import { asOwner } from "./Owner.ts"

const subscriber = Argument.String("subscriber")

const reason = Flag.String("reason")

/**
 * The `events` command group.
 *
 * @internal
 */
export const events = Command.make("events").pipe(Command.withSubcommands([
  Command.make(
    "list",
    {
      app: Flag.String("app").pipe(Flag.optional),
      name: Flag.String("name").pipe(Flag.optional),
      before: Flag.String("before").pipe(Flag.withSchema(Uuid), Flag.optional)
    },
    ({ app, name, before }) =>
      asOwner(() =>
        History.list({
          ...Option.isSome(app) && { app: app.value },
          ...Option.isSome(name) && { name: name.value },
          ...Option.isSome(before) && { before: before.value }
        })
      )
  ),
  Command.make("catalogue", {}, () => Console.log(JSON.stringify(catalogue))),
  Command.make(
    "inspect",
    { id },
    ({ id }) =>
      asOwner(() =>
        Effect.all({
          event: History.inspect(id),
          deliveries: History.deliveryHistory(id),
          attempts: History.history(id),
          audit: History.decisions(id)
        })
      )
  ),
  Command.make("failures", {}, () => asOwner(() => History.deliveryHistory())),
  Command.make("subscribers", {}, () => asOwner(() => History.policies())),
  Command.make("audit", {}, () => asOwner(() => History.decisions())),
  Command.make(
    "replay",
    {
      id,
      preview: Flag.Boolean("preview").pipe(Flag.withDefault(false)),
      reason: reason.pipe(Flag.optional),
      action: Flag.Literals("action", ["retry", "rebuild", "confirmed", "absent"]).pipe(
        Flag.withDefault("retry" as const)
      ),
      target: Flag.String("subscriber").pipe(Flag.optional)
    },
    ({ id, preview, reason, action, target }) =>
      asOwner((actor) =>
        Replay.recover(id, actor, {
          preview,
          reason: Option.getOrElse(reason, () => preview ? "Preview" : ""),
          action,
          ...Option.isSome(target) && { subscriber: target.value }
        })
      )
  ),
  ...(["pause", "resume", "drain"] as const).map((command) =>
    Command.make(
      command,
      { subscriber, reason, capacity: Flag.Int("capacity").pipe(Flag.optional) },
      ({ subscriber, reason, capacity }) =>
        asOwner((actor) =>
          Replay.configure(subscriber, actor, {
            mode: command === "pause" ? "paused" : command === "resume" ? "active" : "draining",
            reason,
            ...Option.isSome(capacity) && { capacity: capacity.value }
          })
        )
    )
  )
]))
