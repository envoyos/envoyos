/**
 * The first-run setup: its steps, what each connection step takes and returns, and the state a screen reads.
 *
 * The four steps `files`, `backups`, `telegram` and `axiom` change how the server runs. Each is tested and staged on
 * its own, and one apply then saves them all with a single server restart. The steps `ai` and `app` take effect at
 * once. Staged credentials stay sealed on the server and never return to the browser, so a reload loses nothing.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { applicationId, Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

import { Receipt } from "./Agent.ts"
import { Count } from "./ai/Profiles.ts"
import { ProviderChange, ProviderResult } from "./HostProviders.ts"

/**
 * The setup steps in the order a screen shows them. All of them are optional.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SetupStep = Schema.Literals(["files", "backups", "ai", "telegram", "axiom", "app"])

/**
 * A step whose values are staged first and saved by the apply.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const StagedStep = Schema.Literals(["files", "backups", "telegram", "axiom"])

/**
 * The host setting behind each staged step.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const stepProviders = {
  files: "r2",
  backups: "backup",
  telegram: "telegram",
  axiom: "axiom"
} as const satisfies Record<typeof StagedStep.Type, typeof ProviderChange.Type["provider"]>

/**
 * How far a step is:
 *
 * - `notStarted`: nothing is configured.
 * - `staged`: values passed their test and wait for the apply.
 * - `done`: the setting works, whoever configured it. For `telegram` this means the bot is saved. `telegram.linked` in
 *   {@link SetupState} says whether the owner's chat is linked.
 * - `skipped`: the owner skipped the step and it is still not configured.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const StepStatus = Schema.Literals(["notStarted", "staged", "done", "skipped"])

/**
 * One step for the screen. `summary` is a short public value such as a bucket name, `@bot` or model names. It is
 * missing when there is nothing to show. `failure` says why the last apply could not save the staged values.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const StepState = Schema.Struct({
  step: SetupStep,
  status: StepStatus,
  summary: Schema.optionalKey(Schema.String),
  failure: Schema.optionalKey(Schema.String)
})

/**
 * The latest apply. `id` is the `operation` the browser sent. A new apply appears once the host picks it up, within a
 * few seconds. While `phase` is `running` the server restarts, so requests can fail for up to a minute: keep polling.
 * `results` appears after the tests. A provider that failed keeps its values staged, so the owner can apply again or
 * enter new ones.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SetupApply = Schema.Struct({
  id: Uuid,
  at: Schema.Int,
  phase: Schema.Literals(["running", "failed", "complete"]),
  message: Schema.String,
  results: Schema.Array(ProviderResult)
})

/**
 * The Telegram bot that is running and whether the owner's chat is linked to it. `configured` turns true after the
 * apply restarted the server.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const TelegramState = Schema.Struct({
  configured: Schema.Boolean,
  username: Schema.NullOr(Schema.String),
  linked: Schema.Boolean
})

/**
 * Everything the setup screens need. `open` is true while the owner is in Home's setup: it starts right after the
 * owner account exists, survives closed tabs and ends when the owner opens Home. `dismissed` is true once the owner
 * put away Console's reminder of the steps that are still open. `host` says whether an apply can run: `absent` means
 * this server has no host agent, as in local development, and `offline` that the agent stopped answering.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SetupState = Schema.Struct({
  open: Schema.Boolean,
  dismissed: Schema.Boolean,
  steps: Schema.Array(StepState),
  telegram: TelegramState,
  host: Schema.Literals(["online", "offline", "absent"]),
  apply: Schema.NullOr(SetupApply)
})

/**
 * What the server remembers beyond the real settings: skipped steps, whether Home's setup is open, whether Console's
 * reminder was put away, and which vault record holds the staged values of a step. It is an owner setting and holds no
 * secret.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SetupRecord = Schema.Struct({
  open: Schema.Boolean,
  dismissed: Schema.Boolean,
  skipped: Schema.Array(SetupStep),
  staged: Schema.Array(Schema.Struct({
    step: StagedStep,
    credential: Uuid,
    summary: Schema.String,
    at: Schema.Int
  }))
})

/**
 * Skips a step, or takes the skip back. Skipping drops what the step had staged.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SkipStep = Schema.Struct({ step: SetupStep, skipped: Schema.Boolean })

/**
 * Values the owner typed for one staged step, for any S3 or R2 bucket, bot or Axiom token. `fields` are those of the
 * provider in `ProviderChange`:
 *
 * - `r2`: `bucket`, `access`, `secret`, and `account` for R2 or `region` for Amazon S3.
 * - `backup`: the same, plus `retentionDays`.
 * - `telegram`: `token` from BotFather.
 * - `axiom`: `region`, `logs`, `traces`, `metrics`, `read` and `ingest`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const StageProvider = ProviderChange

const token = Schema.Redacted(Schema.NonEmptyString.check(Schema.isMaxLength(4096)))
const account = Schema.String.check(Schema.isPattern(/^[a-f0-9]{32}$/))
const bucket = Schema.String.check(Schema.isPattern(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/))

/**
 * The permissions a Cloudflare token needs, as the dashboard names them. `storage` is required. `tokens` is optional:
 * with it, files and backups each get their own narrower key.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const cloudflarePermissions = {
  storage: "Account > Workers R2 Storage > Edit",
  tokens: "Account > Account API Tokens > Edit"
} as const

/**
 * Where Cloudflare should place new buckets. Without a value Cloudflare picks the closest region. Buckets under a
 * legal jurisdiction, such as `eu`, have another address and need the manual entry.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const BucketLocation = Schema.Literals(["wnam", "enam", "weur", "eeur", "apac", "oc"])

/**
 * One Cloudflare token for files and backups. The server creates or reuses one private bucket per step, lets this
 * installation's pages upload to the files bucket, tests both and stages them. The token itself is not kept, unless
 * it may not create narrower ones: then its derived S3 key is staged for both buckets.
 *
 * `steps` defaults to both. `account` answers a `chooseAccount` result. `buckets` replaces the default names.
 * `retentionDays` is how long backups stay, 30 by default.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ConnectCloudflare = Schema.Struct({
  token,
  account: Schema.optionalKey(account),
  steps: Schema.optionalKey(Schema.Array(Schema.Literals(["files", "backups"])).check(Schema.isMinLength(1))),
  location: Schema.optionalKey(BucketLocation),
  buckets: Schema.optionalKey(
    Schema.Struct({ files: Schema.optionalKey(bucket), backups: Schema.optionalKey(bucket) })
  ),
  retentionDays: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 3650 })))
})

/**
 * `chooseAccount` means the token sees several accounts and nothing was created. Send the same request again with
 * `account`. `staged` lists the buckets, `created` telling a new one from a reused one. `credentials` is `separate`
 * when each bucket got its own key.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const CloudflareResult = Schema.Union([
  Schema.Struct({
    status: Schema.Literal("chooseAccount"),
    accounts: Schema.Array(Schema.Struct({ id: account, name: Schema.String }))
  }),
  Schema.Struct({
    status: Schema.Literal("staged"),
    account,
    credentials: Schema.Literals(["separate", "shared"]),
    buckets: Schema.Array(Schema.Struct({
      step: Schema.Literals(["files", "backups"]),
      bucket: Schema.String,
      created: Schema.Boolean
    }))
  })
])

/**
 * The permissions an Axiom token needs, as the token form names them. It must be an advanced API token. Personal
 * access tokens cannot send events.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const axiomPermissions = {
  datasets: "Datasets: create and read",
  data: "All datasets: ingest and query"
} as const

/**
 * The Axiom regions, by the domain that receives events.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AxiomRegion = Schema.Literals(["us-east-1.aws.edge.axiom.co", "eu-central-1.aws.edge.axiom.co"])

const dataset = Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9_-]{1,128}$/))

/**
 * One Axiom token for logs, traces and metrics. The server creates or reuses the three datasets, finds the region,
 * sends a test event and stages the setting. `region` is only used when Axiom does not report one. `datasets` replaces
 * the default names `envoyos-logs`, `envoyos-traces` and `envoyos-metrics`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ConnectAxiom = Schema.Struct({
  token,
  region: Schema.optionalKey(AxiomRegion),
  datasets: Schema.optionalKey(Schema.Struct({
    logs: Schema.optionalKey(dataset),
    traces: Schema.optionalKey(dataset),
    metrics: Schema.optionalKey(dataset)
  }))
})

/**
 * The staged Axiom setting. `created` tells a new dataset from a reused one.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AxiomResult = Schema.Struct({
  region: AxiomRegion,
  datasets: Schema.Array(Schema.Struct({
    signal: Schema.Literals(["logs", "traces", "metrics"]),
    name: Schema.String,
    created: Schema.Boolean
  }))
})

/**
 * The monthly spending limit the AI step sets when there is none, in microdollars: 20 USD.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const defaultMonthlyLimit = 20_000_000

/**
 * The AI providers the setup offers: those that need nothing but a key. Console adds the others.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SetupAiProvider = Schema.Literals(["anthropic", "openai", "google", "openrouter", "cloudflare"])

/**
 * One AI provider and its key, which goes to the vault and is never returned. `monthlyLimit` is in microdollars.
 * Without it, an existing limit stays and a first setup gets {@link defaultMonthlyLimit}.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ConnectAi = Schema.Struct({
  provider: SetupAiProvider,
  key: Schema.Redacted(Schema.NonEmptyString.check(Schema.isMaxLength(4096))),
  monthlyLimit: Schema.optionalKey(Count)
})

/**
 * The provider the AI step added and the limit that now applies.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AiResult = Schema.Struct({ provider: SetupAiProvider, monthlyLimit: Count })

/**
 * Saves the staged steps with one restart. `operation` is a new UUID the browser makes, so a repeated request is the
 * same apply. `steps` defaults to every staged step.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ApplySetup = Schema.Struct({
  operation: Uuid,
  steps: Schema.optionalKey(Schema.Array(StagedStep).check(Schema.isMinLength(1)))
})

/**
 * A `https://t.me/` link that opens the bot. Pressing Start there links the chat. `expires` is in Unix milliseconds,
 * 15 minutes ahead, and a new link replaces the old one.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const TelegramLink = Schema.Struct({ url: Schema.String, expires: Schema.Int })

/**
 * An app the owner can add in the setup, or already has.
 *
 * - `origin` is the app's address once it runs.
 * - `digest` names the release a one-step install approves. It is missing for an installed app and for one that asks
 *   something first, which Console's Apps page handles.
 * - `permissions` lists what the install grants, so the screen can show it beside the button.
 * - `install` is the host's latest install of this app: its progress, or why it failed.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SetupApp = Schema.Struct({
  slug: applicationId,
  name: Schema.String,
  description: Schema.String,
  origin: Schema.NullOr(Schema.String),
  digest: Schema.optionalKey(Schema.String),
  permissions: Schema.Array(Schema.String),
  install: Schema.NullOr(Schema.Struct({
    id: Receipt.fields.id,
    phase: Receipt.fields.phase,
    message: Receipt.fields.message
  }))
})

/**
 * Installs one catalog app at its suggested address. `digest` is the one the screen showed, and the host refuses any
 * other release.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const InstallApp = Schema.Struct({
  slug: applicationId,
  digest: Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/))
})
