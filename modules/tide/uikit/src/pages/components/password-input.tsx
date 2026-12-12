import { useCallback, useMemo, useState } from "react"

import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/tide-ui/field"
import { PasswordInput } from "@envoyos/tide-ui/password-input"
import { Progress } from "@envoyos/tide-ui/progress"
import { TextMorph } from "torph/react"

import { Preview, PropsTable, Section } from "../../docs/kit.tsx"
import { StatusBadge } from "../../docs/status-badge.tsx"
import type { PageMeta } from "../../registry.ts"

export const meta: PageMeta = {
  title: "Password input",
  group: "Forms",
  order: 6,
  lead: "An input with a show and hide toggle.",
  uses: ["@ui-sdk/react/password-input", "torph"]
}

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

function NewPassword() {
  const [password, setPassword] = useState("Sunrise2026")
  const change = useCallback((value: string) => setPassword(value), [])
  const passed = RULES.filter((rule) => rule.passes(password)).length
  const strength = useMemo(
    () => <TextMorph className="text-[13px] font-medium">{STRENGTH[passed] ?? "Strong"}</TextMorph>,
    [passed]
  )
  return (
    <Field className="max-w-96">
      <FieldLabel>New password</FieldLabel>
      <PasswordInput value={password} onValueChange={change} autoComplete="new-password" />
      <Progress
        value={(passed / RULES.length) * 100}
        size="sm"
        aria-label="Password strength"
        label={strength}
        className="mt-1"
      />
      <ul className="flex flex-col gap-1.5 pt-1">
        {RULES.map((rule) => {
          const ok = rule.passes(password)
          return (
            <li
              key={rule.label}
              className={ok
                ? "flex items-center gap-2 text-[13px] text-valid-fg dark:text-valid"
                : "flex items-center gap-2 text-[13px] text-fg-subtle"}
            >
              <StatusBadge met={ok} />
              {rule.label}
              <span className="sr-only">{ok ? ", done" : ", not yet"}</span>
            </li>
          )
        })}
      </ul>
    </Field>
  )
}

const PROPS = [
  {
    name: "visible / defaultVisible",
    type: "boolean",
    default: "false",
    description: "Whether the text shows."
  },
  {
    name: "onVisibleChange",
    type: "(visible, details) => void",
    description: "Runs when visibility changes."
  },
  {
    name: "autoComplete",
    type: "\"current-password\" | \"new-password\" | string",
    description: "Tells password managers what to fill."
  },
  { name: "size", type: "\"sm\" | \"md\" | \"lg\"", default: "\"md\"", description: "Matches Input." },
  { name: "placeholder / id", type: "string", description: "Passed to the inner input." }
] as const

export default function PasswordInputPage() {
  return (
    <>
      <Section title="Default">
        <Preview
          code={`<Field>\n  <FieldLabel>Secret API key</FieldLabel>\n  <PasswordInput placeholder="sk_live_…" />\n</Field>`}
        >
          <Field className="max-w-96">
            <FieldLabel>Secret API key</FieldLabel>
            <PasswordInput
              placeholder="sk_live_…"
              autoComplete="off"
              defaultValue="sk_live_8f2c41d09a"
            />
            <FieldDescription>Press the eye to check it before you copy it.</FieldDescription>
          </Field>
        </Preview>
      </Section>

      <Section title="With strength rules">
        <Preview
          height="lg"
          code={`<PasswordInput value={password} onValueChange={setPassword} autoComplete="new-password" />
<Progress value={(passed / 4) * 100} label={STRENGTH[passed]} />
<ul>{RULES.map((rule) => <li><StatusBadge met={rule.passes(password)} /> {rule.label}</li>)}</ul>`}
        >
          <NewPassword />
        </Preview>
      </Section>

      <Section title="Sizes">
        <Preview code={`<PasswordInput size="sm" />\n<PasswordInput size="lg" />`}>
          <div className="flex w-full max-w-96 flex-col gap-4">
            <PasswordInput size="sm" placeholder="Passphrase" aria-label="Passphrase, small" />
            <PasswordInput size="lg" placeholder="Passphrase" aria-label="Passphrase, large" />
          </div>
        </Preview>
      </Section>

      <Section title="States">
        <Preview code={`<PasswordInput disabled />\n<PasswordInput defaultVisible />`}>
          <div className="grid w-full max-w-[560px] grid-cols-1 gap-5 sm:grid-cols-2">
            <Field>
              <FieldLabel>Visible</FieldLabel>
              <PasswordInput defaultVisible defaultValue="correct horse battery" autoComplete="off" />
            </Field>
            <Field invalid>
              <FieldLabel>Invalid</FieldLabel>
              <PasswordInput defaultValue="hunter2" autoComplete="off" />
              <FieldError>Use at least 12 characters</FieldError>
            </Field>
            <Field disabled>
              <FieldLabel>Disabled</FieldLabel>
              <PasswordInput disabled defaultValue="locked" />
            </Field>
            <Field>
              <FieldLabel>Empty</FieldLabel>
              <PasswordInput placeholder="Passphrase" autoComplete="off" />
            </Field>
          </div>
        </Preview>
      </Section>

      <Section title="Props">
        <PropsTable rows={PROPS} />
      </Section>
    </>
  )
}
