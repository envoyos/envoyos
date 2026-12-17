/**
 * Bind boot-time settings to a single vault purpose and revision.
 * @stability unstable
 * @since 0.0.1
 */
import { createHmac } from "node:crypto"

/** @internal */
export function installationKey(secret: string, revision: number) {
  return createHmac("sha256", Buffer.from(secret, "hex"))
    .update("envoyos:installation-settings:v1:" + revision).digest("hex")
}
