/**
 * The domain move form: the new address, then the provider secrets its review step asks for.
 * @stability unstable
 * @since 0.0.1
 */
import { type Address, type DomainRequest, problem } from "@envoyos/protocol/Domains"
import { Schema } from "effect"

/**
 * What the domain form holds. `step` is `draft` while the owner picks the address and `review` once the records
 * are shown and the secrets are asked for.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DomainValues = Schema.Struct({
  step: Schema.Literals(["draft", "review"]),
  domain: Schema.String,
  subdomain: Schema.Boolean,
  wildcard: Schema.Boolean,
  automatic: Schema.Boolean,
  transport: Schema.Literals(["managed", "proxy", "tunnel"]),
  target: Schema.String,
  bind: Schema.String,
  zone: Schema.String,
  token: Schema.String,
  connector: Schema.String
})

/**
 * The domain form's values.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type DomainValues = typeof DomainValues.Type

/**
 * The address the host currently serves, which a move must change.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type CurrentAddress = Pick<Address, "domain" | "subdomain" | "wildcard">

/**
 * An empty draft. Portable installs default to managed HTTPS, the rest to an existing proxy.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function domainValues(transport: Address["transport"]): DomainValues {
  return {
    step: "draft",
    domain: "",
    subdomain: false,
    wildcard: false,
    automatic: false,
    transport,
    target: "",
    bind: "",
    zone: "",
    token: "",
    connector: ""
  }
}

/**
 * The address the draft describes, normalized the way the host stores it.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function domainAddress(values: DomainValues): Address {
  const bind = values.bind.trim()

  return {
    domain: values.domain.trim().toLowerCase(),
    target: values.target.trim().toLowerCase(),
    transport: values.transport,
    subdomain: values.subdomain,
    wildcard: values.transport !== "managed" && values.wildcard,
    ...(values.transport === "managed" && bind ? { bind } : {})
  }
}

/**
 * Whether EnvoyOS writes the new records through Cloudflare, which needs a zone and a token.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export function managesDns(values: DomainValues, current: CurrentAddress) {
  return values.automatic && domainAddress(values).domain !== current.domain
}

const secret = (text: string) => /^\S+$/.test(text.trim())

/**
 * Validate the form against the current address and the installed app labels. Secrets are checked only in the
 * review step, and never in preview, which collects none. Each issue sits on the field it names.
 *
 * ```ts
 * import { Schema } from "effect"
 * import { domainForm, domainValues } from "./features/settings/model/domainForm.ts"
 *
 * const schema = domainForm({ domain: "example.com", subdomain: false, wildcard: false }, [], false)
 * Schema.decodeSync(schema)({ ...domainValues("proxy"), domain: "example.org", target: "203.0.113.4" })
 * ```
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const domainForm = (current: CurrentAddress, labels: ReadonlyArray<string>, preview: boolean) =>
  DomainValues.check(
    Schema.makeFilter((values) => values.domain.trim() !== "" || { path: ["domain"], issue: "Enter a domain." }),
    Schema.makeFilter((values) => values.target.trim() !== "" || { path: ["target"], issue: "Enter a DNS target." }),
    Schema.makeFilter((values) => {
      if (values.domain.trim() === "" || values.target.trim() === "") return true
      const issue = problem(
        { ...current, target: "existing", transport: values.transport },
        domainAddress(values),
        labels
      )
      return !issue || { path: ["domain"], issue }
    }),
    Schema.makeFilter((values) =>
      preview || values.step === "draft" || !managesDns(values, current) ||
      /^[a-f0-9]{32}$/.test(values.zone.trim()) ||
      { path: ["zone"], issue: "Enter the 32-character zone ID from Cloudflare." }
    ),
    Schema.makeFilter((values) =>
      preview || values.step === "draft" || !managesDns(values, current) || secret(values.token) ||
      { path: ["token"], issue: "Enter the DNS token." }
    ),
    Schema.makeFilter((values) =>
      preview || values.step === "draft" || values.transport !== "tunnel" || secret(values.connector) ||
      { path: ["connector"], issue: "Enter the connector token." }
    )
  )

/**
 * The request that stages the move. `operation` is made once when review starts, so a retry after a failure sends
 * the same id and the host records the move once.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function domainRequest(values: DomainValues, context: {
  readonly operation: string
  readonly current: CurrentAddress
  readonly home: string
  readonly labels: ReadonlyArray<string>
  readonly preview: boolean
}): DomainRequest {
  const { operation, current, home, labels, preview } = context

  return {
    action: "domain",
    step: "stage",
    operation,
    address: domainAddress(values),
    current: home,
    labels,
    ...(!preview && managesDns(values, current) ?
      { cloudflare: { zone: values.zone.trim(), token: values.token.trim() } } :
      {}),
    ...(!preview && values.transport === "tunnel" ? { connector: values.connector.trim() } : {})
  }
}
