/**
 * The frame and the key field every provider dialog shares.
 * @stability unstable
 * @since 0.0.1
 */
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@envoyos/ui/dialog"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { ArrowUpRight } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { ProviderMark } from "@envoyos/ui/provider-mark"
import type { ReactNode } from "react"

import { fieldError } from "../../../lib/fieldError.ts"

// Where each provider hands out keys. An endpoint of the owner's own has no such page.
const keyPages = new Map([
  ["anthropic", "https://console.anthropic.com/settings/keys"],
  ["google", "https://aistudio.google.com/apikey"],
  ["openai", "https://platform.openai.com/api-keys"],
  ["openrouter", "https://openrouter.ai/settings/keys"],
  ["cloudflare", "https://dash.cloudflare.com/profile/api-tokens"]
])

/**
 * A dialog about one provider. It stays open while a write runs.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ProviderDialog(
  { title, provider, pending, wide = false, close, children }: {
    title: string
    provider?: string | undefined
    pending: boolean
    wide?: boolean
    close: () => void
    children: ReactNode
  }
) {
  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !pending) close()
      }}
    >
      <DialogContent showClose={!pending} className={wide ? "sm:w-[520px]" : "sm:w-[440px]"}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {provider && (
              <span className="grid size-4 shrink-0 place-items-center [&>*]:size-4">
                <ProviderMark provider={provider} />
              </span>
            )}
            {title}
          </DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}

/**
 * A field for an API key, with a link to the page that hands one out.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function KeyField(
  { label, provider, field }: {
    label: string
    provider: string
    field: {
      state: { value: string; meta: { isTouched: boolean; errors: ReadonlyArray<unknown> } }
      handleChange: (value: string) => void
      handleBlur: () => void
    }
  }
) {
  const error = fieldError(field.state.meta)
  const page = keyPages.get(provider)

  return (
    <Field invalid={!!error}>
      <div className="flex items-center justify-between gap-3">
        <FieldLabel>{label}</FieldLabel>
        {page && (
          <a
            className="focus-ring inline-flex items-center gap-0.5 rounded-sm text-xs text-fg-muted hover:text-fg"
            href={page}
            target="_blank"
            rel="noreferrer"
          >
            Get a key
            <ArrowUpRight size={14} />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        )}
      </div>
      <Input
        type="password"
        autoComplete="off"
        spellCheck={false}
        maxLength={4096}
        placeholder="Paste the key"
        value={field.state.value}
        onBlur={field.handleBlur}
        onChange={(event) => field.handleChange(event.currentTarget.value)}
      />
      {error ?
        <FieldError role="alert">{error}</FieldError> :
        <p className="text-xs text-fg-muted">Stored encrypted. Apps never see it.</p>}
    </Field>
  )
}
