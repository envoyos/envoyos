import { useCallback, useEffect, useState } from "react"

import { Button } from "@envoyos/tide-ui/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/tide-ui/field"
import { OTPInput } from "@envoyos/tide-ui/otp-input"
import { Spinner } from "@envoyos/tide-ui/spinner"
import { toast } from "@envoyos/tide-ui/toast"
import { RotateCwIcon } from "lucide-react"
import { TextMorph } from "torph/react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { StatusBadge } from "../../docs/status-badge.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "OTP input",
  group: "Forms",
  order: 8,
  lead: "One slot per digit of a verification code.",
  uses: ["@ui-sdk/react/otp-input", "web-haptics", "torph"]
}

const FOUR = [4] as const
const PAIRS = [2, 2, 2] as const

const PROPS = [
  {
    name: "groups",
    type: "readonly number[]",
    default: "[3, 3]",
    description: "Slots per group, split by a dash."
  },
  { name: "value / defaultValue", type: "string", description: "The code." },
  {
    name: "onValueCommit",
    type: "(value, details) => void",
    description: "Runs once every slot is filled. Verify here."
  },
  {
    name: "pattern",
    type: "\"digits\" | \"letters\" | \"alphanumeric\" | RegExp",
    default: "\"digits\"",
    description: "What it accepts."
  },
  { name: "aria-invalid", type: "boolean", description: "Tints every slot red." }
] as const

const RESEND_AFTER = 30

type Status = "idle" | "checking" | "verified" | "wrong"

function Verify() {
  const [code, setCode] = useState("")
  const [status, setStatus] = useState<Status>("idle")
  const [wait, setWait] = useState(RESEND_AFTER)

  useEffect(() => {
    if (status !== "checking") {
      return
    }
    const timer = setTimeout(() => setStatus(code === "000000" ? "wrong" : "verified"), 700)
    return () => clearTimeout(timer)
  }, [code, status])

  useEffect(() => {
    if (wait === 0) {
      return
    }
    const timer = setTimeout(() => setWait((seconds) => seconds - 1), 1000)
    return () => clearTimeout(timer)
  }, [wait])

  const commit = useCallback(() => setStatus("checking"), [])
  const change = useCallback((value: string) => {
    setCode(value)
    setStatus("idle")
  }, [])
  const resend = useCallback(() => {
    setCode("")
    setStatus("idle")
    setWait(RESEND_AFTER)
    toast.success("We sent a new code to guillermo@example.com")
  }, [])

  return (
    <div className="flex flex-col items-center gap-5">
      <Field className="items-center" invalid={status === "wrong"}>
        <FieldLabel>Enter the code we sent to guillermo@example.com</FieldLabel>
        <OTPInput
          value={code}
          onValueChange={change}
          onValueCommit={commit}
          disabled={status === "checking" || status === "verified"}
          // Locked once verified, but not dimmed: the green row is the answer.
          className={status === "verified" ? "data-disabled:opacity-100" : ""}
        />
        {status === "wrong" ?
          <FieldError>That code didn&apos;t match. Check the email and try again.</FieldError> :
          (
            <FieldDescription
              className={status === "verified" ?
                "flex items-center gap-1.5 font-medium text-valid-fg dark:text-valid" :
                "flex items-center gap-1.5"}
            >
              {status === "checking" ? <Spinner size={14} /> : null}
              {status === "verified" ? <StatusBadge met /> : null}
              <TextMorph>
                {status === "checking" ?
                  "Checking the code" :
                  status === "verified" ?
                  "Verified. You're signed in." :
                  "Any code passes; 000000 fails"}
              </TextMorph>
            </FieldDescription>
          )}
      </Field>
      <Button variant="ghost" disabled={wait > 0} onClick={resend}>
        <RotateCwIcon aria-hidden="true" />
        <span className="tabular-nums">{wait > 0 ? `Resend code in ${wait}s` : "Resend code"}</span>
      </Button>
    </div>
  )
}

export default function OTPInputPage() {
  return (
    <>
      <Section title="Default">
        <Preview code={`<OTPInput value={code} onValueChange={setCode} onValueCommit={verify} />`}>
          <Verify />
        </Preview>
      </Section>

      <Section title="Groups">
        <Preview code={`<OTPInput groups={[4]} />\n<OTPInput groups={[2, 2, 2]} />`}>
          <div className="flex flex-col items-center gap-6">
            <OTPInput groups={FOUR} aria-label="PIN" />
            <OTPInput groups={PAIRS} aria-label="Pairing code" />
          </div>
        </Preview>
      </Section>

      <Section title="Invalid and disabled">
        <Preview code={`<OTPInput aria-invalid defaultValue="482913" />\n<OTPInput disabled />`}>
          <div className="flex flex-col items-center gap-6">
            <OTPInput aria-invalid defaultValue="482913" aria-label="Wrong code" />
            <OTPInput disabled aria-label="Disabled code" />
          </div>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
