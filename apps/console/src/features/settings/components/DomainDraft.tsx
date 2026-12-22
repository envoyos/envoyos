/**
 * Review proposed DNS records before collecting provider credentials.
 * @stability unstable
 * @since 0.0.1
 */
import { type Address, type DomainRequest, hostsFor, recordsFor } from "@envoyos/protocol/Domains"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { NativeSelect } from "@envoyos/ui/native-select"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { type ReactNode, useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { fieldError } from "../../../lib/fieldError.ts"
import type { DomainHost } from "../model/domain.ts"
import { domainAddress, domainForm, domainRequest, domainValues, managesDns } from "../model/domainForm.ts"

/** @internal */
export function Records({ address, labels }: { address: Address; labels: ReadonlyArray<string> }) {
  const names = hostsFor(address, labels)
  return (
    <div className="grid gap-2 text-xs">
      <h4 className="font-medium text-ink">DNS records</h4>
      <div className="overflow-x-auto rounded-lg border border-hairline">
        <table className="w-full text-left">
          <thead className="text-fg-muted">
            <tr>
              <th className="p-2">Name</th>
              <th>Type</th>
              <th>Target</th>
            </tr>
          </thead>
          <tbody>
            {recordsFor(address, labels).map((record) => (
              <tr key={record.name} className="border-t border-hairline">
                <td className="p-2">{record.name}</td>
                <td className="pr-3">{record.type}</td>
                <td className="pr-2">{record.content}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="break-words">
        HTTPS is required for {names.join(", ")}
        {address.wildcard ? " and a random wildcard name" : ""}.
      </p>
      {address.transport === "managed" ?
        <p>Allow inbound TCP on 80 and 443. EnvoyOS requests and renews certificates.</p> :
        (
          <p>
            Forward these names to{" "}
            {address.transport === "tunnel" ? "http://edge:8080" : "the EnvoyOS edge on port 8080"}{" "}
            and preserve the Host header. Check automatic certificate renewal at your provider.
          </p>
        )}
      <div className="grid gap-1">
        <span className="font-medium">Google OAuth callback</span>
        <code className="select-all wrap-anywhere">https://api.{address.domain}/integrations/google/callback</code>
      </div>
      <p>Add the callback before switching. Update webhook URLs, MCP clients and app bookmarks after confirmation.</p>
    </div>
  )
}

/** @internal */
export function DomainDraft(
  { host, busy, submit }: {
    host: DomainHost
    busy: boolean
    /** Resolves `true` once the host accepted the step. */
    submit: (request: DomainRequest, automatic: boolean) => Promise<boolean>
  }
) {
  const { operator } = useScreen()
  const preview = operator.preview
  const home = host.setup!.hosts[0]!
  const current = {
    domain: host.domain,
    subdomain: home !== host.domain,
    wildcard: host.setup?.routing === "wildcard"
  }
  const labels = host.managed.map((app) => new URL(app.origin).hostname.split(".")[0]!)
  const initial = domainValues(host.setup?.method === "portable" ? "managed" : "proxy")
  // Made once when review starts and kept across retries, so the host records one move.
  const [operation, setOperation] = useState<string>()
  const schema = domainForm(current, labels, preview)

  const form = useForm({
    defaultValues: initial,
    validators: { onChange: Schema.toStandardSchemaV1(schema), onSubmit: Schema.toStandardSchemaV1(schema) },
    onSubmit: ({ value, formApi }) => {
      if (busy) return
      if (value.step === "draft") {
        setOperation(crypto.randomUUID())
        formApi.setFieldValue("step", "review")
        return
      }
      const request = domainRequest(value, {
        operation: operation ?? crypto.randomUUID(),
        current,
        home,
        labels,
        preview
      })
      return submit(request, managesDns(value, current)).then((accepted) => {
        // A failure keeps the draft, the secrets and the operation id for the retry.
        if (!accepted) return
        setOperation(undefined)
        formApi.reset(initial)
      })
    }
  })

  const text = (name: "domain" | "target" | "bind" | "zone" | "token" | "connector", label: string, props: {
    placeholder?: string
    secret?: boolean
  } = {}) => (
    <form.Field name={name}>
      {(field) => {
        const error = fieldError(field.state.meta)
        return (
          <Field className="grid gap-1" invalid={!!error}>
            <FieldLabel>{label}</FieldLabel>
            <Input
              value={field.state.value}
              placeholder={props.placeholder}
              type={props.secret ? "password" : "text"}
              autoComplete={props.secret ? "off" : undefined}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
            />
            {error && <FieldError role="alert">{error}</FieldError>}
          </Field>
        )
      }}
    </form.Field>
  )

  const check = (name: "subdomain" | "wildcard" | "automatic", label: ReactNode) => (
    <form.Field name={name}>
      {(field) => (
        <label className="flex items-center gap-2">
          <Checkbox checked={field.state.value} onCheckedChange={(checked) => field.handleChange(checked === true)} />
          {" "}
          {label}
        </label>
      )}
    </form.Field>
  )

  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Subscribe selector={(state) => ({ values: state.values, valid: state.canSubmit })}>
        {({ values, valid }) => {
          const cloudflare = managesDns(values, current)

          return values.step === "draft" ?
            (
              <>
                {text("domain", "Domain", { placeholder: "example.com" })}
                {check("subdomain", <>Use home.{values.domain || "example.com"} instead of the root</>)}
                <form.Field name="transport">
                  {(field) => (
                    <label className="grid gap-1">
                      Connection
                      <NativeSelect
                        value={field.state.value}
                        onChange={(event) => field.handleChange(event.target.value as Address["transport"])}
                      >
                        {host.setup?.method === "portable" && <option value="managed">Managed HTTPS</option>}
                        <option value="proxy">Existing HTTPS proxy</option>
                        <option value="tunnel">Cloudflare Tunnel</option>
                      </NativeSelect>
                    </label>
                  )}
                </form.Field>
                {text("target", values.transport === "tunnel" ? "Tunnel DNS target" : "DNS target", {
                  placeholder: values.transport === "tunnel" ? "UUID.cfargotunnel.com" : "Server IP or proxy hostname"
                })}
                {values.transport === "managed" &&
                  text("bind", "Server IPv4 if different from the DNS target", { placeholder: "Same as DNS target" })}
                {values.transport !== "managed" && check("wildcard", "Use a wildcard record and certificate")}
                {domainAddress(values).domain !== current.domain &&
                  check("automatic", "Manage DNS with Cloudflare")}
                <Button type="submit" disabled={!valid || busy}>Review addresses</Button>
              </>
            ) :
            (
              <>
                <Records address={domainAddress(values)} labels={labels} />
                {!preview && cloudflare && (
                  <>
                    <p>
                      Use a token with DNS Edit for this zone only. You’ll review any changes before EnvoyOS writes
                      them.
                    </p>
                    {text("zone", "Zone ID")}
                    {text("token", "DNS token", { secret: true })}
                  </>
                )}
                {!preview && values.transport === "tunnel" &&
                  text("connector", "Connector token for your remotely managed tunnel", { secret: true })}
                <p>
                  You can return to Settings during verification. The move expires after 24 hours.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="secondary" onClick={() => form.setFieldValue("step", "draft")}>
                    Back
                  </Button>
                  <Button type="submit" disabled={busy || !valid}>
                    {cloudflare ? "Preview DNS changes" : "Start verification"}
                  </Button>
                </div>
              </>
            )
        }}
      </form.Subscribe>
    </form>
  )
}
