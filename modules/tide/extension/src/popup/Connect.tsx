import { pairingCodeOf } from "@envoyos/tide-domain/devices/Pairing"
import { Alert } from "@envoyos/tide-ui/alert"
import { Button } from "@envoyos/tide-ui/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/tide-ui/field"
import { Input } from "@envoyos/tide-ui/input"
import * as Option from "effect/Option"
import { type FormEvent, useCallback, useState } from "react"
import { ask } from "../shared/Messages.ts"
import { serverOrigin } from "../shared/Settings.ts"
import type { PairOutcome } from "../shared/Status.ts"

type Problem = { readonly tone: "danger" | "warning"; readonly message: string }

// What tide answered a code, said for the person who typed it.
const problemOf = (outcome: Exclude<PairOutcome["outcome"], "paired">): Problem => {
  switch (outcome) {
    case "unknownCode":
      return {
        tone: "danger",
        message: "That code didn't work. It may be used or past its 10 minutes. Make a new one in tide."
      }
    case "deviceLimit":
      return { tone: "danger", message: "You have as many devices as tide allows. Remove one in Settings, Devices." }
    case "tooManyTries":
      return { tone: "warning", message: "Too many codes tried from here. Try again in an hour." }
    case "unreachable":
      return { tone: "warning", message: "Can't reach tide at this address." }
  }
}

// The extension may call only the addresses it was given, so tide's is asked for before pairing. Where the browser
// can't ask (Orion may have no `permissions.request`, or it throws), pairing goes ahead and its answer says whether
// tide can be reached.
const allow = async (origin: string): Promise<boolean> => {
  if (chrome.permissions?.request === undefined) return true
  const host = new URL(origin)
  try {
    return await chrome.permissions.request({ origins: [`${host.protocol}//${host.hostname}/*`] })
  } catch {
    return true
  }
}

/**
 * Pairs the extension with tide: tide's address and the 8-character code from its Settings, Devices, Pair the
 * extension. The background redeems the code, keeps the token and uploads what waits.
 */
export function Connect({ serverUrl: initialUrl, onPaired }: {
  readonly serverUrl: string
  readonly onPaired: (outcome: Extract<PairOutcome, { readonly outcome: "paired" }>) => void
}) {
  const [serverUrl, setServerUrl] = useState(initialUrl)
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Problem | null>(null)

  const origin = serverOrigin(serverUrl)
  const valid = Option.isSome(pairingCodeOf(code))
  const badAddress = serverUrl !== "" && origin === undefined
  // Said once eight characters are in, not while typing.
  const badCode = code.replace(/[\s-]/g, "").length >= 8 && !valid
  const ready = origin !== undefined && valid && !busy

  const pair = useCallback(async (event: FormEvent) => {
    event.preventDefault()
    if (origin === undefined || !valid) return
    setBusy(true)
    setProblem(null)
    try {
      if (!(await allow(origin))) {
        setProblem({ tone: "warning", message: "The extension needs to reach tide at this address." })
        return
      }
      const answer = await ask({ type: "pair", serverUrl: origin, code })
      if (answer.outcome === "paired") onPaired(answer)
      else setProblem(problemOf(answer.outcome))
    } finally {
      setBusy(false)
    }
  }, [code, onPaired, origin, valid])

  const submit = useCallback((event: FormEvent) => void pair(event), [pair])

  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      <Field invalid={badAddress}>
        <FieldLabel>workspace API address</FieldLabel>
        <Input
          value={serverUrl}
          onValueChange={setServerUrl}
          placeholder="https://api.example.com"
          inputMode="url"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
        <FieldError match={badAddress}>Use an address starting with http or https.</FieldError>
      </Field>
      <Field invalid={badCode}>
        <FieldLabel>Pairing code</FieldLabel>
        <Input
          value={code}
          onValueChange={setCode}
          placeholder="ABCD-2345"
          autoComplete="one-time-code"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          maxLength={9}
          className="font-mono tracking-[0.08em] uppercase"
        />
        <FieldDescription>In tide, open Settings, Devices and choose Pair the extension.</FieldDescription>
        <FieldError match={badCode}>A code has 8 letters and digits, like ABCD-2345.</FieldError>
      </Field>
      {problem !== null && <Alert tone={problem.tone}>{problem.message}</Alert>}
      <div>
        <Button type="submit" variant="accent" disabled={!ready}>
          {busy ? "Pairing" : "Pair"}
        </Button>
      </div>
    </form>
  )
}
