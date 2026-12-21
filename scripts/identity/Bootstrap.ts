/**
 * Initial owner enrollment from a trusted terminal.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { printBootstrap } from "@envoyos/identity/passkeys/Bootstrap"
import { Command } from "effect/cli"

/**
 * Prints a one-use enrollment secret to the terminal. Issuance fails once an owner has enrolled.
 *
 * @stability unstable
 * @category commands
 * @since 0.0.1
 */
export const bootstrap = Command.make("bootstrap", {}, () => printBootstrap).pipe(
  Command.withDescription("Issue a one-use owner enrollment secret valid for 15 minutes"),
  Command.provide(Database.layer)
)
