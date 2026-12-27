/**
 * Change the workspace domain: the address first, then the DNS records and any provider credentials.
 * @stability unstable
 * @since 0.0.1
 */
import type { DomainRequest } from "@envoyos/protocol/Domains"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import { Disclosure } from "@envoyos/ui/collapsible"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/ui/field"
import { Input } from "@envoyos/ui/input"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { type ReactNode, useState } from "react"

import { Choice } from "../../../components/Choice.tsx"
import { fieldError } from "../../../lib/fieldError.ts"
import type { DomainHost } from "../model/domain.ts"
import {
  domainAddress,
  domainForm,
  domainRequest,
  DomainValues,
  domainValues,
  managesDns
} from "../model/domainForm.ts"
import { DomainRecords } from "./DomainRecords.tsx"

const connections = {
  managed: { name: "Straight to this server", target: "Server address", example: "203.0.113.10" },
  proxy: { name: "Through my own proxy", target: "Proxy address", example: "203.0.113.10 or proxy.example.com" },
  tunnel: { name: "Through a Cloudflare tunnel", target: "Tunnel address", example: "UUID.cfargotunnel.com" }
}

/**
 * Collects a new domain in two steps and submits the domain request.
 * @internal
 */
export function DomainDraft(
  { host, setup, busy, notice, submit, close }: {
    host: DomainHost
    /** How the host was installed. A host without one can't change its domain. */
    setup: NonNullable<DomainHost["setup"]>
    busy: boolean
    /** Why the last attempt failed. */
    notice: ReactNode
    /** Resolves `true` once the host accepted the step. */
    submit: (request: DomainRequest) => Promise<boolean>
    close: () => void
  }
) {
  // A host always reports its home host first. Without one the domain itself is home.
  const home = setup.hosts[0] ?? host.domain
  const current = {
    domain: host.domain,
    subdomain: home !== host.domain,
    wildcard: setup.routing === "wildcard"
  }
  const labels = host.managed.map((app) => new URL(app.origin).hostname.split(".")[0] ?? "")
  const initial = domainValues(setup.method === "portable" ? "managed" : "proxy")
  // Made once when review starts and kept across retries, so the host records one move.
  const [operation, setOperation] = useState<string>()

  const schema = domainForm(current, labels)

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
        labels
      })

      return submit(request).then((accepted) => {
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
    hint?: string
  } = {}) => (
    <form.Field name={name}>
      {(field) => {
        const error = fieldError(field.state.meta)

        return (
          <Field className="grid min-w-0 content-start gap-1.5" invalid={!!error}>
            <FieldLabel>{label}</FieldLabel>
            <Input
              value={field.state.value}
              placeholder={props.placeholder}
              type={props.secret ? "password" : "text"}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
            />
            {error
              ? <FieldError role="alert">{error}</FieldError>
              : props.hint && <FieldDescription>{props.hint}</FieldDescription>}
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
          <span className="min-w-0 wrap-anywhere">{label}</span>
        </label>
      )}
    </form.Field>
  )

  const address = (values: DomainValues) => {
    const { target, example } = connections[values.transport]

    return (
      <>
        {text("domain", "Domain", { placeholder: "example.com" })}
        <form.Field name="transport">
          {(field) => (
            <Choice
              label="How visitors reach it"
              value={field.state.value}
              options={(["managed", "proxy", "tunnel"] as const)
                .filter((id) => id !== "managed" || setup.method === "portable")
                .map((id) => ({ id, name: connections[id].name }))}
              change={(transport) => {
                if (Schema.is(DomainValues.fields.transport)(transport)) field.handleChange(transport)
              }}
            />
          )}
        </form.Field>
        {text("target", target, { placeholder: example })}
        {domainAddress(values).domain !== current.domain &&
          check("automatic", "Add the DNS records for me (Cloudflare)")}
        <Disclosure label="More options">
          {check("subdomain", "Put Home at home." + (values.domain.trim() || "example.com"))}
          {values.transport === "managed"
            ? text("bind", "Private server address", { hint: "Only if it differs from the address above." })
            : check("wildcard", "One wildcard record and certificate for every app")}
        </Disclosure>
      </>
    )
  }

  const records = (values: DomainValues) => (
    <>
      <DomainRecords address={domainAddress(values)} labels={labels} />
      {managesDns(values, current) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {text("zone", "Cloudflare zone ID")}
          {text("token", "Cloudflare API token", { secret: true, hint: "Needs DNS Edit for this zone only." })}
        </div>
      )}
      {values.transport === "tunnel" && text("connector", "Tunnel token", { secret: true })}
    </>
  )

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close()
      }}
    >
      <DialogContent className="sm:w-[520px]" showClose={!busy}>
        <form
          noValidate
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <form.Subscribe selector={(state) => state.values}>
            {(values) => {
              const draft = values.step === "draft"
              const cloudflare = managesDns(values, current)

              return (
                <>
                  <DialogHeader>
                    <DialogTitle>{draft ? "Change domain" : "Set up " + domainAddress(values).domain}</DialogTitle>
                    <DialogDescription>
                      {draft
                        ? "Your workspace stays where it is until you confirm the new address."
                        : cloudflare
                        ? "EnvoyOS adds these records after you approve them."
                        : "Add these records where you manage the domain. You have 24 hours."}
                    </DialogDescription>
                  </DialogHeader>
                  <DialogBody className="grid grid-cols-1 gap-4 text-[13px]">
                    {draft ? address(values) : records(values)}
                    {notice}
                  </DialogBody>
                  <DialogFooter>
                    {draft
                      ? <Button type="button" variant="ghost" disabled={busy} onClick={close}>Cancel</Button>
                      : (
                        <Button
                          type="button"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => form.setFieldValue("step", "draft")}
                        >
                          Back
                        </Button>
                      )}
                    <Button type="submit" loading={busy && !draft} disabled={busy}>
                      {draft ? "Continue" : cloudflare ? "Preview DNS changes" : "Start the move"}
                    </Button>
                  </DialogFooter>
                </>
              )
            }}
          </form.Subscribe>
        </form>
      </DialogContent>
    </Dialog>
  )
}
