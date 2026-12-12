import { printBootstrap } from "@envoyos/identity/passkeys/Bootstrap"
import { Command } from "effect/cli"

export const bootstrap = Command.make("bootstrap", {}, () => printBootstrap).pipe(
  Command.withDescription("Issue a one-use owner enrollment secret valid for 15 minutes")
)
