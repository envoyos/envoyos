/**
 * Open the link, with the passphrase when the owner set one.
 * @stability unstable
 * @since 0.0.1
 */
import { identity } from "@envoyos/react-host/IdentityMark"
import { Button } from "@envoyos/ui/button"
import { Field, FieldError, FieldLabel } from "@envoyos/ui/field"
import { ArrowRightIcon, ArrowUpRight, Link2, LockIcon } from "@envoyos/ui/icons"
import { Input } from "@envoyos/ui/input"
import { Schema } from "effect"
import { useState } from "react"

import { PassphraseForm as PassphraseValues } from "../model/passphraseForm.ts"
import { Envelope } from "./Envelope.tsx"

const standard = Schema.toStandardSchemaV1(PassphraseValues)["~standard"]

// The schema's first message for `passphrase`, or undefined when it passes. The schema has no async checks.
const problem = (passphrase: string) => {
  const result = standard.validate({ passphrase })

  return result instanceof Promise || !result.issues ? undefined : result.issues[0]?.message
}

/**
 * The form that opens a link. Most links have no passphrase, so its field appears when the recipient asks for it or
 * once the link was `refused`.
 * @internal
 */
export function PassphraseForm({ refused, onOpen, signIn, onSignIn }: {
  refused: boolean
  onOpen: (passphrase: string) => void
  signIn?: string | undefined
  onSignIn?: (() => void) | undefined
}) {
  const brand = identity?.apps.share
  const [passphrase, setPassphrase] = useState("")
  const [touched, setTouched] = useState(false)
  const [asking, setAsking] = useState(refused)
  if (refused && !asking) setAsking(true)

  const error = touched ? problem(passphrase) : undefined

  return (
    <form
      id="redeem"
      onSubmit={(event) => {
        event.preventDefault()
        setTouched(true)

        if (!problem(passphrase)) onOpen(Schema.decodeSync(PassphraseValues)({ passphrase }).passphrase)
      }}
    >
      <div className="grid gap-5 p-6 sm:p-8">
        <div className="text-center">
          <Envelope>
            <Link2 />
          </Envelope>
          <h1 className="share-title mt-3">{brand?.title ?? "Shared with you"}</h1>
          <p className="mt-2 text-balance text-fg-muted">
            {brand?.description ??
              (refused ? "This link may need a passphrase. Ask the owner for it." : "Open the link to see what it is.")}
          </p>
        </div>
        {asking && (
          <Field invalid={!!error} className="gap-2">
            <FieldLabel htmlFor="passphrase" className="text-fg">
              Passphrase
            </FieldLabel>
            <div className="relative">
              <LockIcon
                size={16}
                className="pointer-events-none absolute start-3 top-1/2 z-10 -translate-y-1/2 text-fg-muted"
              />
              <Input
                id="passphrase"
                placeholder="Enter passphrase"
                type="password"
                autoComplete="off"
                maxLength={256}
                autoFocus
                className="h-10 bg-bg ps-9"
                value={passphrase}
                onBlur={() => setTouched(true)}
                onChange={(event) => setPassphrase(event.currentTarget.value)}
              />
            </div>
            {error && <FieldError role="alert">{error}</FieldError>}
          </Field>
        )}
        <div className="grid gap-2">
          <Button type="submit" shape="rounded" size="xl" block>
            Open shared item<ArrowRightIcon className="rtl:rotate-180" />
          </Button>
          {!asking && (
            <Button type="button" variant="ghost" shape="rounded" size="lg" block onClick={() => setAsking(true)}>
              I have a passphrase
            </Button>
          )}
        </div>
      </div>
      {identity?.defaults?.invitationHint !== false && (
        <p className="border-t border-hairline bg-bg-2/50 px-5 py-4 text-center text-[13px] text-balance text-fg-muted">
          Invited as a guest?{" "}
          <a
            className="focus-ring inline-flex items-center gap-0.5 rounded-xs font-medium text-fg hover:underline"
            href={signIn ?? "/login?app=share"}
            target={onSignIn ? undefined : "_blank"}
            rel="noopener noreferrer"
            onClick={onSignIn && ((event) => {
              event.preventDefault()
              onSignIn()
            })}
          >
            Sign in <ArrowUpRight size={14} />
          </a>{" "}
          and return here.
        </p>
      )}
    </form>
  )
}
