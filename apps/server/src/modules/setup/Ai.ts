/**
 * The AI step: checks one provider key, keeps it in the vault and sets one monthly limit. It picks no models.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Budgets from "@envoyos/ai/Budgets"
import * as Connections from "@envoyos/ai/Connections"
import { AIError } from "@envoyos/ai/Errors"
import { accountUrl } from "@envoyos/ai/providers/cloudflare/Endpoint"
import { discover } from "@envoyos/ai/providers/Transport"
import type { Principal } from "@envoyos/integrations/Authority"
import { type AiResult, type ConnectAi, defaultMonthlyLimit, type SetupAiProvider } from "@envoyos/protocol/Setup"
import { Invalid, Unavailable } from "@envoyos/sdk/Errors"
import { Effect, type Redacted } from "effect"

import { transact } from "../../platform/http/Request.ts"
import { accounts } from "./CloudflareApi.ts"

type Provider = typeof SetupAiProvider.Type

const labels: Record<Provider, string> = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  google: "Google Gemini",
  openrouter: "OpenRouter",
  cloudflare: "Cloudflare Workers AI"
}

// A key that may list the provider's models works. The listing sends no prompt and costs nothing.
const check = Effect.fnUntraced(function*(provider: Provider, key: Redacted.Redacted<string>) {
  const refuse = (detail: string) => Effect.fail(new Invalid({ field: "key", detail }))
  let baseUrl: string | undefined

  if (provider === "cloudflare") {
    const visible = yield* accounts(key).pipe(
      Effect.catchTag("Invalid", ({ detail }) => refuse(detail ?? "Cloudflare does not accept this token."))
    )
    // Workers AI has an address per account. A token that hides its account, or sees several, is checked on first use.
    if (visible.length !== 1) return

    baseUrl = accountUrl(visible[0].id)
  }

  yield* discover(provider, key, baseUrl).pipe(
    Effect.catchTag("AIError", ({ reason }): Effect.Effect<never, Invalid | Unavailable | AIError> => {
      if (reason === "Limited") return Effect.fail(new AIError({ reason }))
      if (reason !== "Denied" && reason !== "Invalid") {
        return Effect.fail(new Unavailable({ detail: labels[provider] + " did not answer. Try again in a moment." }))
      }

      return refuse(
        provider === "cloudflare"
          ? "Cloudflare refused this token. It needs the permission Account > Workers AI > Edit."
          : labels[provider] + " does not accept this key. Copy all of it and check that it is active."
      )
    })
  )
})

/** Replaces the key this step added before, or adds one named after the provider. */
const connect = Effect.fnUntraced(function*(
  principal: Principal,
  provider: Provider,
  key: Redacted.Redacted<string>
) {
  const saved = yield* Connections.list(principal)
  const label = labels[provider]
  const current = saved.find((item) => item.enabled && item.provider === provider && item.name === label)
  if (current) return yield* Connections.update(principal, current.id, { provider, key })

  const taken = new Set(saved.map((item) => item.name))
  let name = label
  for (let next = 2; taken.has(name); next += 1) name = label + " " + next

  return yield* Connections.add(principal, { provider, key, name })
})

const limitSpending = Effect.fnUntraced(function*(principal: Principal, wanted: number | undefined) {
  const current = (yield* Budgets.list(principal)).find(({ config }) =>
    config.period === "month" && Budgets.budgetDimensions.every((field) => config[field] === undefined)
  )?.config
  if (current && wanted === undefined) return current.limit

  const limit = wanted ?? defaultMonthlyLimit
  yield* Budgets.configure(principal, { notifyAt: 80, ...current, period: "month", limit })

  return limit
})

/**
 * Adds an AI provider. The key is checked before anything is saved. Running it again replaces the key.
 *
 * @internal
 */
export const connectAi = Effect.fnUntraced(function*(
  apps: ReadonlyArray<string>,
  owner: Principal,
  { key, monthlyLimit, provider }: typeof ConnectAi.Type
) {
  yield* check(provider, key)

  const principal = { ...owner, apps: [...owner.apps, "system"] }

  return yield* transact(
    apps,
    Effect.gen(function*() {
      yield* connect(principal, provider, key)

      return { provider, monthlyLimit: yield* limitSpending(principal, monthlyLimit) } satisfies typeof AiResult.Type
    })
  )
})
