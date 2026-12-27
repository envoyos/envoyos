/**
 * Files and backups from one Cloudflare token: buckets, upload rules and keys, tested and staged for the apply.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import type { HostProviders } from "@envoyos/protocol/HostProviders"
import type { CloudflareResult, ConnectCloudflare } from "@envoyos/protocol/Setup"
import { Invalid } from "@envoyos/sdk/Errors"
import { Effect, Redacted, Schedule } from "effect"

import { accounts, allowOrigins, bucketKey, ensureBucket, ownKey, type StorageKey } from "./CloudflareApi.ts"
import { refused } from "./Failure.ts"
import { testProvider } from "./ProviderTest.ts"

type Step = "files" | "backups"

/**
 * The default bucket name of a step. It carries the domain, because bucket names are shared by every installation in
 * the account, and a long domain is shortened with a digest.
 *
 * @internal
 */
export const bucketName = (domain: string, step: Step) => {
  const slug = domain.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
  const short = slug.length > 40 ? slug.slice(0, 31).replace(/-$/, "") + "-" + sha256Hex(slug).slice(0, 8) : slug

  return "envoyos-" + short + "-" + step
}

/**
 * The page origins that upload to the files bucket: the domain itself and every host under it, which covers Home,
 * Console, Share and each installed app.
 *
 * @internal
 */
export const uploadOrigins = (domain: string, suffix: string) => [
  "https://" + domain + suffix,
  "https://*." + domain + suffix
]

/** The values of one bucket, ready to stage. */
interface Prepared {
  readonly step: Step
  readonly bucket: string
  readonly created: boolean
  readonly fields: Readonly<Record<string, string>>
}

/**
 * Creates or reuses the buckets, makes their keys and tests them. A bucket the installation already uses keeps its
 * name. A new key can take a few seconds to work everywhere, so a refused test is repeated for half a minute.
 *
 * @internal
 */
export const prepareBuckets = Effect.fnUntraced(function*(
  input: typeof ConnectCloudflare.Type,
  site: { readonly domain: string; readonly suffix: string },
  providers: typeof HostProviders.Type | undefined
) {
  const { token, location } = input
  const steps = [...new Set<Step>(input.steps ?? ["files", "backups"])]
  const visible = input.account ? [] : yield* accounts(token)
  if (visible.length > 1) {
    return { choose: { status: "chooseAccount", accounts: visible } satisfies typeof CloudflareResult.Type }
  }

  const account = input.account ?? visible[0]?.id
  if (!account) {
    return yield* new Invalid({
      field: "account",
      detail: "The token does not show its account. Enter the account ID from the Cloudflare dashboard."
    })
  }

  const endpoint = "https://" + account + ".r2.cloudflarestorage.com"
  const active = { files: providers?.files, backups: providers?.archive }
  const name = (step: Step) => {
    const used = active[step]

    return input.buckets?.[step] ?? (used?.endpoint === endpoint ? used.bucket : bucketName(site.domain, step))
  }

  if (steps.length > 1 && name("files") === name("backups")) {
    return yield* new Invalid({ field: "buckets", detail: "Files and backups need two different buckets." })
  }

  const buckets = yield* Effect.forEach(
    steps,
    (step) => Effect.map(ensureBucket(token, account, name(step), location), (bucket) => ({ step, ...bucket }))
  )

  const files = buckets.find(({ step }) => step === "files")
  if (files) yield* allowOrigins(token, account, files.bucket, uploadOrigins(site.domain, site.suffix))

  const own = yield* Effect.cached(ownKey(token, account))
  let credentials: "separate" | "shared" = "separate"
  const prepared: Array<Prepared> = []

  for (const { step, bucket, created } of buckets) {
    const narrow = yield* bucketKey(token, account, bucket)
    if (!narrow) credentials = "shared"

    const { access, secret }: StorageKey = narrow ?? (yield* own)
    const fields = {
      account,
      bucket,
      access,
      secret: Redacted.value(secret),
      ...step === "backups" && { retentionDays: String(input.retentionDays ?? 30) }
    }

    yield* testProvider({ provider: step === "files" ? "r2" : "backup", fields }).pipe(
      Effect.mapError(refused(step, "token")),
      Effect.retry({ schedule: Schedule.spaced("3 seconds"), times: created || narrow ? 8 : 1 })
    )
    prepared.push({ step, bucket, created, fields })
  }

  return { account, credentials, prepared }
})
