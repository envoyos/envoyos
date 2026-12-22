/**
 * Operator commands for the owner inbox and notification channels.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Channels from "@envoyos/notifications/Channels"
import * as Inbox from "@envoyos/notifications/Inbox"
import { Command } from "effect/cli"

import { asOwner } from "./Owner.ts"

/**
 * The `notifications` command group.
 *
 * @internal
 */
export const notifications = Command.make("notifications").pipe(Command.withSubcommands([
  Command.make("list", {}, () => asOwner((owner) => Inbox.list(owner))),
  Command.make("unread", {}, () => asOwner((id) => Inbox.unread(id))),
  Command.make("test", {}, () => asOwner(Inbox.test)),
  Command.make("channels", {}, () => asOwner(Channels.list))
]))
