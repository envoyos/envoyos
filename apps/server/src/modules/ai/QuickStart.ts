/**
 * The one-step AI setup: checks the key, picks models, saves them as the defaults for every app and sets one monthly
 * limit.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { AIConfig } from "@envoyos/ai/AIConfig"
import * as Budgets from "@envoyos/ai/Budgets"
import * as Connections from "@envoyos/ai/Connections"
import { workloads } from "@envoyos/ai/Defaults"
import { AIError } from "@envoyos/ai/Errors"
import * as Models from "@envoyos/ai/Models"
import { accountUrl } from "@envoyos/ai/providers/cloudflare/Endpoint"
import { discover, endpoint } from "@envoyos/ai/providers/Transport"
import { listActive, visible } from "@envoyos/applications/Registry"
import { Database } from "@envoyos/database/Database"
import type { Principal } from "@envoyos/integrations/Authority"
import { Privacy, type Profile, type Provider, type Tier } from "@envoyos/protocol/ai/Profiles"
import { defaultMonthlyLimit, type QuickStart, type QuickStartResult } from "@envoyos/protocol/ai/QuickStart"
import { Invalid, Unavailable } from "@envoyos/sdk/Errors"
import { Effect, type Redacted } from "effect"

import { transact } from "../../platform/http/Request.ts"
import { accounts } from "../setup/CloudflareApi.ts"
import { type catalogPrices, resolveProfile } from "./Catalog.ts"
import { localChoices } from "./Ollama.ts"
import { type Choice, hostedChoice, hostedEmbedding, recommend } from "./Recommendations.ts"

type Input = typeof QuickStart.Type
type Hosted = Exclude<typeof Provider.Type, "ollama">
type Config = typeof Profile.Type

const labels: Record<typeof Provider.Type, string> = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  google: "Google Gemini",
  openrouter: "OpenRouter",
  cloudflare: "Cloudflare Workers AI",
  ollama: "Ollama",
  compatible: "The AI service"
}

// Console's Smart and Fast rows save under these names, so both ways of choosing a model change the same profile.
const profileNames: Record<typeof Tier.Type, string> = {
  smart: "smart",
  fast: "fast",
  embedding: "search"
}

/** The address of a provider that has no fixed one, checked against the provider's own rules. */
const addressOf = Effect.fnUntraced(function*(input: Input, key: Redacted.Redacted<string> | undefined) {
  const { provider, baseUrl } = input
  if (baseUrl !== undefined && provider !== "compatible" && provider !== "ollama") {
    return yield* new Invalid({ field: "baseUrl", detail: labels[provider] + " has a fixed address." })
  }

  if (provider === "compatible") {
    if (baseUrl === undefined && (yield* AIConfig).compatibleBase === undefined) {
      return yield* new Invalid({
        field: "baseUrl",
        detail: "Enter the address of the service, such as https://models.example.com/v1."
      })
    }

    yield* endpoint(input).pipe(
      Effect.mapError(({ detail }) => new Invalid({ field: "baseUrl", ...detail !== undefined && { detail } }))
    )
  }

  if (provider !== "cloudflare" || !key) return baseUrl

  const visible = input.account ? [{ id: input.account }] : yield* accounts(key)
  if (visible.length === 1) return accountUrl(visible[0].id)
  if (!visible.length && (yield* AIConfig).cloudflareAccount) return undefined

  return yield* new Invalid({
    field: "account",
    detail: visible.length
      ? "The token sees several Cloudflare accounts. Enter the ID of the one to use."
      : "The token does not show its account. Enter the account ID from the Cloudflare dashboard."
  })
})

/** The models the key may use. `undefined` means the service has no listing, which some compatible servers lack. */
const available = Effect.fnUntraced(
  function*(provider: Hosted, key: Redacted.Redacted<string>, baseUrl: string | undefined) {
    const label = labels[provider]
    const found = yield* discover(provider, key, baseUrl).pipe(
      Effect.catchTag("AIError", ({ reason }): Effect.Effect<undefined, Invalid | Unavailable | AIError> => {
        if (reason === "Limited") return Effect.fail(new AIError({ reason }))
        if (reason === "Invalid" && provider === "compatible") return Effect.succeed(undefined)
        if (reason !== "Denied" && reason !== "Invalid") {
          return Effect.fail(new Unavailable({ detail: label + " did not answer. Try again in a moment." }))
        }

        return Effect.fail(
          new Invalid({
            field: "key",
            detail: provider === "cloudflare"
              ? "Cloudflare refused this token. It needs the permission Account > Workers AI > Edit."
              : label + " does not accept this key. Copy all of it and check that it is active."
          })
        )
      })
    )

    // Google lists its models as `models/<id>` and accepts the bare ID.
    return found?.map((model) => provider === "google" ? model.replace(/^models\//, "") : model)
  }
)

const hostedChoices = Effect.fnUntraced(function*(
  input: Input,
  provider: Hosted,
  key: Redacted.Redacted<string>,
  baseUrl: string | undefined,
  read: typeof catalogPrices
) {
  const label = labels[provider]
  const models = yield* available(provider, key, baseUrl)

  // Only a compatible service runs without a public price.
  const entries = yield* provider === "compatible"
    ? read.pipe(
      Effect.tapCause((cause) => Effect.logWarning("Model price catalog read fell back", cause)),
      Effect.orElseSucceed(() => [])
    )
    : read.pipe(
      Effect.mapError(() => new Unavailable({ detail: "The model price list did not answer. Try again in a moment." }))
    )

  const choices: Array<Choice> = []
  for (const tier of ["smart", "fast"] as const) {
    const wanted = input.models?.[tier]
    if (wanted !== undefined && models && !models.includes(wanted)) {
      return yield* new Invalid({
        field: "models",
        detail: label + " does not offer the model " + wanted.slice(0, 80) + " for this key."
      })
    }

    // One model the owner named can serve both tiers of a service that lists none.
    const model = wanted ??
      (models ? recommend(provider, tier, models, entries) : input.models?.smart ?? input.models?.fast)
    if (model === undefined) {
      return yield* new Invalid(
        models
          ? { field: "key", detail: label + " offers no text model that apps can use with this key." }
          : { field: "models", detail: "This service does not list its models. Enter the ID of the one to use." }
      )
    }

    choices.push(hostedChoice(tier, provider, model, entries))
  }

  const embedding = hostedEmbedding(provider, models ?? [])

  // A provider's embedding model without a listed price is left out rather than failing the whole setup.
  if (embedding && entries.some((entry) => entry.provider === provider && entry.model === embedding.model)) {
    choices.push(embedding)
  }

  return choices
})

/** Replaces the key the current default uses at the same address, or adds a connection named after the provider. */
const connect = Effect.fnUntraced(function*(
  principal: Principal,
  provider: Hosted,
  key: Redacted.Redacted<string>,
  baseUrl: string | undefined
) {
  const saved = yield* Connections.list(principal)
  const holders = (yield* Models.list(principal)).filter((item) =>
    item.default && item.provider === provider && item.baseUrl === baseUrl
  )
  const reused = saved.find((item) => item.enabled && holders.some((holder) => holder.connection === item.id))
  if (reused) {
    yield* Connections.update(principal, reused.id, { provider, key })

    return reused.id
  }

  const label = provider === "compatible" ? "AI service" : labels[provider]
  const taken = new Set(saved.map((item) => item.name))
  let name = label
  for (let next = 2; taken.has(name); next += 1) name = label + " " + next

  return (yield* Connections.add(principal, { provider, key, name })).id
})

const save = Effect.fnUntraced(function*(principal: Principal, config: Config) {
  const find = Effect.map(Models.list(principal), (items) => items.find((item) => item.name === config.name))
  let current = yield* find

  // The gateway refuses a new provider under the owner's own assignments, so they move to the default first.
  if (current && current.provider !== config.provider && current.roles.some((role) => !role.derived)) {
    yield* Models.configure(principal, { ...current, roles: current.roles.filter((role) => role.derived) })
    current = yield* find
  }

  yield* Models.configure(principal, {
    ...config,
    roles: current?.roles ?? [],
    apps: current?.apps ?? [],
    aliases: current?.aliases ?? [],
    ...current && { revision: current.revision }
  })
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

const unserved = Effect.fnUntraced(function*(principal: Principal) {
  const needs = yield* workloads(yield* Database)
  const served = (yield* Models.list(principal)).filter((item) => item.enabled).flatMap((item) => item.roles)
  const names = new Map<string, { id: typeof QuickStartResult.Type["unserved"][number]["app"]; name: string }>(
    (yield* listActive()).map((row) => [row.id, { id: row.id, name: visible(row).name }])
  )

  return needs.flatMap(({ app, role }) => {
    const found = names.get(app)
    const open = found && !served.some((item) => item.app === app && item.role === role)

    return open ? [{ app: found.id, name: found.name, role }] : []
  })
})

/**
 * Sets up AI from one provider. The key is checked and the models are chosen before anything is saved, and all writes
 * commit together. Running it again replaces the key or the provider. A provider without an embedding model leaves an
 * earlier embedding default in place, so search keeps working.
 *
 * @internal
 */
export const quickStart = Effect.fnUntraced(function*(
  apps: ReadonlyArray<string>,
  owner: Principal,
  input: Input,
  read: typeof catalogPrices
) {
  const { provider } = input
  const principal = { ...owner, apps: [...owner.apps, "system"] }
  const key = provider === "ollama" ? undefined : input.key
  if (provider !== "ollama" && !key) {
    return yield* new Invalid({ field: "key", detail: "Enter an API key for this provider." })
  }

  const baseUrl = yield* addressOf(input, key)
  const choices = provider !== "ollama" && key
    ? yield* hostedChoices(input, provider, key, baseUrl, read)
    : yield* localChoices(baseUrl, input.models ?? {})

  // Prices come from the network, so they are read before the transaction opens.
  const profiles = yield* Effect.forEach(choices, ({ tier, dimension, ...abilities }) =>
    resolveProfile({
      ...abilities,
      ...dimension && { dimension },
      name: profileNames[tier],
      provider,
      default: tier,
      apps: [],
      aliases: [],
      enabled: true,
      // Private and restricted input never leaves the server.
      privacy: provider === "ollama" ? Privacy.literals : ["public", "internal", "confidential"],
      ...baseUrl !== undefined && { baseUrl },
      ...provider === "compatible" && { pricing: { revision: 1, input: 0, output: 0 } }
    }, read).pipe(
      Effect.catchTag("AIError", () =>
        new Invalid({
          field: "models",
          detail: "The model " + abilities.model.slice(0, 80) + " has no public price. Choose another one."
        })),
      Effect.map((config) => ({ tier, config }))
    ))

  return yield* transact(
    apps,
    Effect.gen(function*() {
      const connection = provider !== "ollama" && key ? yield* connect(principal, provider, key, baseUrl) : undefined

      for (const { config } of profiles) yield* save(principal, { ...config, ...connection && { connection } })

      return {
        provider,
        models: profiles.map(({ tier, config }) => ({
          tier,
          profile: config.name,
          model: config.model,
          priced: provider === "ollama" || config.pricing?.expiresAt !== undefined
        })),
        monthlyLimit: yield* limitSpending(principal, input.monthlyLimit),
        unserved: yield* unserved(principal)
      } satisfies typeof QuickStartResult.Type
    })
  )
})
