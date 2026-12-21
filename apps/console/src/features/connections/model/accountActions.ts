/**
 * What the owner can do with one connected account.
 * @stability unstable
 * @since 0.0.1
 */
import type { RecordAction } from "../../../lib/recordAction.ts"
import type { Account } from "./account.ts"

const connected = (account: Account) => account.state !== "disconnected"

/**
 * Account actions. OpenAPI accounts reconnect through their own sign-in and have no connection test. Google is the
 * only provider that reconnects with a new consent from here.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const accountActions = {
  test: {
    label: "Test connection",
    receipt: "Connection check complete",
    danger: false,
    available: (account) => connected(account) && account.provider !== "openapi"
  },
  reconnect: {
    label: "Reconnect Google",
    receipt: "Continue in Google",
    danger: false,
    available: (account) => account.provider.toLowerCase() === "google"
  },
  disconnect: {
    label: "Disconnect account",
    receipt: "Account disconnected",
    danger: true,
    available: connected
  }
} satisfies Record<string, RecordAction<Account>>
