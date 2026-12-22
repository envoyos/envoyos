/**
 * Password input example: a new password with a strength bar and a checklist of rules.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { Field, FieldLabel } from "@envoyos/ui/field"
import { PasswordInput } from "@envoyos/ui/password-input"
import { Progress } from "@envoyos/ui/progress"
import { StatusMark } from "@envoyos/ui/status"
import { TextMorph } from "@envoyos/ui/text-morph"

const RULES = [
  { label: "At least 12 characters", passes: (value: string) => value.length >= 12 },
  {
    label: "An uppercase and a lowercase letter",
    passes: (value: string) => /[a-z]/.test(value) && /[A-Z]/.test(value)
  },
  { label: "A number", passes: (value: string) => /\d/.test(value) },
  { label: "A symbol, like ! or #", passes: (value: string) => /[^a-zA-Z\d]/.test(value) }
] as const

const STRENGTH = ["Too weak", "Weak", "Fair", "Good", "Strong"] as const

/**
 * A new password with a strength bar and a checklist of rules.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function StrengthRules() {
  const [password, setPassword] = useState("Sunrise2026")

  const passed = RULES.filter((rule) => rule.passes(password)).length

  return (
    <Field className="max-w-96">
      <FieldLabel>New password</FieldLabel>
      <PasswordInput value={password} onValueChange={setPassword} autoComplete="new-password" />
      <Progress
        value={(passed / RULES.length) * 100}
        size="sm"
        aria-label="Password strength"
        label={<TextMorph className="text-[13px] font-medium">{STRENGTH[passed] ?? "Strong"}</TextMorph>}
        className="mt-1"
      />
      <ul className="flex flex-col gap-1.5 pt-1">
        {RULES.map((rule) => {
          const met = rule.passes(password)

          return (
            <li
              key={rule.label}
              className={met ?
                "flex items-center gap-2 text-[13px] text-valid-fg dark:text-valid" :
                "flex items-center gap-2 text-[13px] text-fg-subtle"}
            >
              <StatusMark kind={met ? "success" : "planned"} />
              {rule.label}
              <span className="sr-only">{met ? ", done" : ", not yet"}</span>
            </li>
          )
        })}
      </ul>
    </Field>
  )
}
