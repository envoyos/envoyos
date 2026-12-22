/**
 * OTP input example: a verification code that checks itself once every slot is filled.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/ui/field"
import { RotateCwIcon } from "@envoyos/ui/icons"
import { OTPInput } from "@envoyos/ui/otp-input"
import { Spinner } from "@envoyos/ui/spinner"
import { StatusMark } from "@envoyos/ui/status"
import { TextMorph } from "@envoyos/ui/text-morph"
import { toast } from "@envoyos/ui/toast"
import { useEffect, useState } from "react"

const EMAIL = "ana@example.com"

const RESEND_AFTER = 30

type Status = "idle" | "checking" | "verified" | "wrong"

const MESSAGES = {
  idle: "Any code passes; 000000 fails",
  checking: "Checking the code",
  verified: "Verified. You're signed in."
} as const

/**
 * A verification code that checks itself once every slot is filled.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Verify() {
  const [code, setCode] = useState("")
  const [status, setStatus] = useState<Status>("idle")
  const [wait, setWait] = useState(RESEND_AFTER)

  useEffect(() => {
    if (status !== "checking") return

    // Stands in for the request that checks the code.
    const timer = setTimeout(() => setStatus(code === "000000" ? "wrong" : "verified"), 700)

    return () => clearTimeout(timer)
  }, [code, status])

  useEffect(() => {
    if (wait === 0) return

    const timer = setTimeout(() => setWait((seconds) => seconds - 1), 1000)

    return () => clearTimeout(timer)
  }, [wait])

  const change = (value: string) => {
    setCode(value)
    setStatus("idle")
  }

  const resend = () => {
    setCode("")
    setStatus("idle")
    setWait(RESEND_AFTER)
    toast.success(`We sent a new code to ${EMAIL}`)
  }

  return (
    <div className="flex flex-col items-center gap-5">
      <Field className="items-center" invalid={status === "wrong"}>
        <FieldLabel>Enter the code we sent to {EMAIL}</FieldLabel>
        <OTPInput
          value={code}
          onValueChange={change}
          onValueCommit={() => setStatus("checking")}
          disabled={status === "checking" || status === "verified"}
          // Locked once verified, but not dimmed: the green row is the answer.
          className={status === "verified" ? "data-disabled:opacity-100" : ""}
        />
        {status === "wrong" ?
          <FieldError>That code didn't match. Check the email and try again.</FieldError> :
          (
            <FieldDescription
              className={status === "verified" ?
                "flex items-center gap-1.5 font-medium text-valid-fg dark:text-valid" :
                "flex items-center gap-1.5"}
            >
              {status === "checking" ? <Spinner size={14} /> : null}
              {status === "verified" ? <StatusMark kind="success" /> : null}
              <TextMorph>{MESSAGES[status]}</TextMorph>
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
