/**
 * The provider credentials dialog's values and the rules each provider's inputs follow.
 * @stability unstable
 * @since 0.0.1
 */
import type { ProviderRequest } from "@envoyos/protocol/HostProviders"
import { Schema } from "effect"

type Provider = typeof ProviderRequest.Type["provider"]

const text = (message: string, valid: (value: string) => boolean) =>
  Schema.String.check(Schema.makeFilter((value) => valid(value) || message))

const required = (label: string) =>
  text("Enter the " + label.toLowerCase() + ".", (value) => value.trim() !== "" && value.length <= 4096)

// A managed provider already holds its secrets, so a blank secret keeps the saved one.
const secret = (label: string, managed: boolean) =>
  managed ? text("Use at most 4096 characters.", (value) => value.length <= 4096) : required(label)

const bucket = (managed: boolean, amazon: boolean) => ({
  ...amazon
    ? {
      region: text("Enter an AWS region such as us-east-1.", (value) => /^[a-z]{2}(?:-[a-z]+){1,3}-[1-9]$/.test(value))
    }
    : { account: text("Enter the 32-character Cloudflare account ID.", (value) => /^[a-f0-9]{32}$/.test(value)) },
  bucket: required("Bucket"),
  access: secret("Access key ID", managed),
  secret: secret("Secret access key", managed)
})

/**
 * The values the dialog sends for `provider`. `managed` makes secrets optional, and `amazon` asks an S3 bucket for its
 * region instead of a Cloudflare account. Every value is the text the input holds.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export function providerCredentialsForm(provider: Provider, { managed, amazon }: {
  readonly managed: boolean
  readonly amazon: boolean
}) {
  switch (provider) {
    case "r2":
      return Schema.Struct(bucket(managed, amazon))
    case "backup":
      return Schema.Struct({
        ...bucket(managed, amazon),
        retentionDays: text(
          "Enter a whole number of days from 1 to 3650.",
          (value) => /^[0-9]+$/.test(value) && Number(value) >= 1 && Number(value) <= 3650
        )
      })
    case "telegram":
      return Schema.Struct({ token: secret("Bot token", managed) })
    case "axiom":
      return Schema.Struct({
        region: Schema.Literals(["eu-central-1.aws.edge.axiom.co", "us-east-1.aws.edge.axiom.co"]),
        logs: required("Logs dataset"),
        traces: required("Traces dataset"),
        metrics: required("Metrics dataset"),
        read: secret("Read token", managed),
        ingest: secret("Ingest token", managed)
      })
  }
}
