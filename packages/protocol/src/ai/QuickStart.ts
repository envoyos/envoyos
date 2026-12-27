/**
 * The one-step AI setup: a provider and its key become working models for every app, now and later.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

import { BaseUrl, Count, Profile, Provider, Tier } from "./Profiles.ts"

/**
 * The monthly spending limit a first quick start sets, in microdollars: 20 USD.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const defaultMonthlyLimit = 20_000_000

const model = Profile.fields.model

/**
 * What the owner enters.
 *
 * - `key` is required for every provider except `ollama`. It goes to the vault and is never returned.
 * - `baseUrl` is the HTTPS base URL of a `compatible` service including its API prefix, such as
 *   `https://models.example.com/v1`, or the origin of a private `ollama` server, such as `http://172.17.0.1:11434`.
 *   Other providers refuse it.
 * - `account` picks the Cloudflare account when a `cloudflare` token can see more than one.
 * - `models` replaces the suggested model of a tier.
 * - `monthlyLimit` is in microdollars. Without it, an existing monthly limit stays and a first setup gets
 *   {@link defaultMonthlyLimit}.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const QuickStart = Schema.Struct({
  provider: Provider,
  key: Schema.optionalKey(Schema.Redacted(Schema.NonEmptyString.check(Schema.isMaxLength(4096)))),
  baseUrl: Schema.optionalKey(BaseUrl),
  account: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^[a-f0-9]{32}$/))),
  models: Schema.optionalKey(Schema.Struct({
    smart: Schema.optionalKey(model),
    fast: Schema.optionalKey(model)
  })),
  monthlyLimit: Schema.optionalKey(Count)
})

/**
 * What the quick start set up. `models` has one entry per tier. The `embedding` tier is missing when the provider
 * offers no embedding model that search can index. `priced` is false for a model without a public price: it runs, but
 * the monthly limit does not count it. `unserved` lists the roles of installed apps that no model covers yet, for
 * example because a local model cannot read images.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const QuickStartResult = Schema.Struct({
  provider: Provider,
  models: Schema.Array(Schema.Struct({ tier: Tier, profile: Profile.fields.name, model, priced: Schema.Boolean })),
  monthlyLimit: Count,
  unserved: Schema.Array(Schema.Struct({ app: Uuid, name: Schema.String, role: Schema.String }))
})
