/**
 * What the owner lets EnvoyOS ask Google for, by product.
 * @stability unstable
 * @since 0.0.1
 */
import type { AccessLevel } from "./access.ts"
import type { ToolOperation } from "./toolOperation.ts"

/**
 * The Google products the connect dialog offers.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const googleProducts = [
  { id: "gmail", name: "Gmail" },
  { id: "calendar", name: "Calendar" },
  { id: "drive", name: "Drive" },
  { id: "docs", name: "Docs" },
  { id: "sheets", name: "Sheets" },
  { id: "slides", name: "Slides" },
  { id: "tasks", name: "Tasks" },
  { id: "contacts", name: "Contacts" },
  { id: "youtube", name: "YouTube" }
] as const

/**
 * The products of a set of operations. An operation is named `google.<product>.<action>`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const productsOf = (names: ReadonlyArray<string>) =>
  googleProducts.map(({ id }): string => id).filter((id) => names.some((name) => name.startsWith("google." + id + ".")))

/**
 * The operations to ask for: everything in the chosen products at `level`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const googleOperations = (
  operations: ReadonlyArray<ToolOperation>,
  products: ReadonlyArray<string>,
  level: AccessLevel
) =>
  operations.filter((item) =>
    item.provider === "google" && products.some((id) => item.name.startsWith("google." + id + ".")) &&
    (level === "change" || item.risk === "read")
  ).map((item) => item.name)

/**
 * The operations an account's granted scopes cover, so signing in again asks for the same access.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const grantedOperations = (
  operations: ReadonlyArray<ToolOperation>,
  scopes: ReadonlyArray<string>
) =>
  operations.filter((item) => item.provider === "google" && item.scopes?.some((scope) => scopes.includes(scope)))
    .map((item) => item.name)
