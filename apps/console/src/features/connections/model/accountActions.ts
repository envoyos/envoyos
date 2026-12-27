/**
 * What the owner can do with one connected account.
 * @stability unstable
 * @since 0.0.1
 */
import type { RecordAction } from "../../../lib/recordAction.ts"
import type { Account } from "./account.ts"

const connected = (account: Account) => account.state !== "disconnected"

/**
 * Account actions. An API added with a key has no test and no way to replace the key, and the workspace needs no
 * sign-in.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const accountActions = {
  test: {
    label: "Check connection",
    receipt: "Connection checked",
    danger: false,
    available: (account) => connected(account) && account.provider !== "openapi"
  },
  reconnect: {
    label: "Reconnect",
    receipt: "Account reconnected",
    danger: false,
    available: (account) => account.provider === "openapi" ? account.oauth === true : account.provider !== "workspace"
  },
  disconnect: {
    label: "Disconnect",
    receipt: "Account disconnected",
    danger: true,
    available: connected
  }
} satisfies Record<string, RecordAction<Account>>
