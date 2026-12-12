/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import * as Schema from "effect/Schema"
import { Account, AccountChanges, AccountInput, AccountOverview } from "../accounts/Account.ts"
import { GoalProgress } from "../accounts/GoalProgress.ts"
import { Authentication } from "../Auth.ts"
import { Conflict, Forbidden, NotFound } from "../Errors.ts"
import { AccountId } from "../Ids.ts"

/**
 * The X accounts the user manages: read with `read`, changed with `write`, deleted (with everything captured for them)
 * only from a browser. `overview` puts each active account's followers, last capture and analytics side by side;
 * `goal` is how the follower goal in the account's brief is going (`null` without one).
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class AccountsApi extends HttpApiGroup.make("accounts").add(
  HttpApiEndpoint.get("list", "/accounts", {
    query: { archived: Schema.optionalKey(Schema.Literals(["true", "false"])) },
    success: Schema.Array(Account),
    error: Forbidden
  }),
  HttpApiEndpoint.get("overview", "/accounts/overview", {
    success: Schema.Array(AccountOverview),
    error: Forbidden
  }),
  HttpApiEndpoint.get("get", "/accounts/:id", {
    params: { id: AccountId },
    success: Account,
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.get("goal", "/accounts/:id/goal", {
    params: { id: AccountId },
    success: Schema.NullOr(GoalProgress),
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.post("create", "/accounts", {
    payload: AccountInput,
    success: Account,
    error: [Forbidden, Conflict]
  }),
  HttpApiEndpoint.patch("update", "/accounts/:id", {
    params: { id: AccountId },
    payload: AccountChanges,
    success: Account,
    error: [Forbidden, NotFound, Conflict]
  }),
  HttpApiEndpoint.post("archive", "/accounts/:id/archive", {
    params: { id: AccountId },
    success: Account,
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.post("restore", "/accounts/:id/restore", {
    params: { id: AccountId },
    success: Account,
    error: [Forbidden, NotFound, Conflict]
  }),
  HttpApiEndpoint.delete("delete", "/accounts/:id", {
    params: { id: AccountId },
    success: HttpApiSchema.NoContent,
    error: [Forbidden, NotFound]
  })
).middleware(Authentication) {}
