/**
 * Exercise one saved role with a public example and a per-request ceiling.
 * @stability unstable
 * @since 0.0.1
 */
import type { profile } from "@envoyos/protocol/ai/Profiles"
import { Evaluation } from "@envoyos/protocol/Knowledge"
import { useMutation } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { Checkbox } from "@envoyos/ui/checkbox"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { Input } from "@envoyos/ui/input"
import { Schema } from "effect"
import { Atom } from "effect/reactivity"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { microdollars, money, usd } from "../model/spend.ts"

function failure(reason: string | undefined, size: number | undefined) {
  switch (reason) {
    case "Malformed":
      return size === undefined
        ? "The model returned an answer the gateway couldn’t read. Check the model ID and capabilities."
        : "The model didn’t return " + size.toLocaleString() +
          "-dimension vectors. Change the vector size to the one the model returns, or choose another model."
    case "Budget":
      return "The request exceeds your ceiling or a spending limit. Review budgets before trying again."
    case "Unpriced":
      return "Refresh the pricing on this profile first."
    case "Denied":
      return "Check the app’s grant, model permissions and provider key."
    case "Limited":
      return "The model is busy. Try again later."
    case "Unavailable":
      return "The model is unavailable. Check the provider connection and try again."
    default:
      return "The test did not finish. Check usage for a possible charge before trying again."
  }
}

/** @internal */
export function ModelTest({ app, role, model, modes, capped }: {
  app: string
  role: string
  model: typeof profile.Type
  modes: ReadonlyArray<string>
  capped: boolean
}) {
  const { operator, href } = useScreen()
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState("")
  const [consent, setConsent] = useState(false)
  const command = operator.command("testModel")
  const { result, submit } = useMutation(command)
  const remote = model.provider !== "ollama"
  const mode = ["text", "structured", "embedding"].find((candidate) =>
    modes.includes(candidate) && model.modes.some((value) => value === candidate)
  )
  if (!mode) return null

  const maxCost = remote ? microdollars(amount) : 0
  const valid = !remote || (capped && consent && Schema.is(money)(amount) && maxCost > 0 && maxCost <= 1_000_000_000)
  const outcome = result._tag === "Success" && Schema.is(Evaluation)(result.value) ? result.value.report[0] : undefined
  const prompt = mode === "structured"
    ? "Return the number 1 as count."
    : mode === "embedding"
    ? "Search test"
    : "Reply with OK."
  function send() {
    if (!valid || result.waiting) return
    const key = crypto.randomUUID()
    const input = {
      key,
      profile: role,
      mode,
      prompt,
      privacy: model.privacy[0],
      revision: model.revision,
      maxTokens: Math.min(model.maxTokens, 32),
      ...(mode === "structured" &&
        {
          schema: {
            type: "object",
            properties: { count: { type: "integer" } },
            required: ["count"],
            additionalProperties: false
          }
        })
    }
    submit({
      key,
      value: "",
      row: {
        app,
        profiles: [role],
        pinnedProfile: model.name,
        consent: true,
        maxCost,
        cases: [{ name: "Console role test", input, expected: [], citations: [] }]
      }
    })
    setConsent(false)
  }
  return (
    <div className="min-w-0 text-right text-xs text-fg-muted">
      {remote && !capped
        ? (
          <a className="underline" href={href("budgets") + "&app=" + encodeURIComponent(app)}>
            Set a test budget
          </a>
        )
        : (
          <Button
            size="sm"
            variant="secondary"
            disabled={result.waiting}
            onClick={() => {
              command.registry.set(command.atom, Atom.Reset)
              setOpen(true)
            }}
          >
            Test model
          </Button>
        )}
      {open && (
        <Dialog
          open
          onOpenChange={(next) => {
            if (!next && !result.waiting) {
              command.registry.set(command.atom, Atom.Reset)
              setOpen(false)
              setConsent(false)
            }
          }}
        >
          <DialogContent showClose={!result.waiting}>
            <DialogHeader>
              <DialogTitle>Test {role}</DialogTitle>
              <DialogDescription>
                {mode === "embedding" ? "Embed" : "Send"} “{prompt}” once to {model.provider} /{" "}
                {model.model}. No app data or fallback models are used.
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="grid gap-3">
              {remote && (
                <>
                  <label className="grid gap-1.5">
                    Maximum charge (USD)
                    <Input
                      value={amount}
                      disabled={result.waiting}
                      inputMode="decimal"
                      placeholder="0.50"
                      onChange={(event) => {
                        setAmount(event.target.value)
                        setConsent(false)
                      }}
                    />
                  </label>
                  <p className="text-xs text-fg-muted">
                    The gateway reserves the full context window at the profile’s rates. Actual usage is settled after
                    the response.
                  </p>
                  <label className="flex items-start gap-2">
                    <Checkbox
                      checked={consent}
                      disabled={result.waiting}
                      onCheckedChange={(value) => setConsent(value === true)}
                    />I authorize one paid test within this limit.
                  </label>
                </>
              )}
              {!result.waiting && outcome?.success && (
                <p role="status" className="flex flex-wrap justify-between gap-2">
                  <span>
                    {operator.preview ? "Simulated test" : "Model responded"}
                    {outcome.dimension !== undefined &&
                      " with " + outcome.dimension.toLocaleString() + "-dimension vectors"}
                  </span>
                  <span className="tabular-nums">{usd(outcome.cost ?? 0)}</span>
                </p>
              )}
              {!result.waiting && result._tag !== "Initial" && !outcome?.success && (
                <p role="alert">
                  {failure(
                    outcome && !outcome.success ? outcome.reason : undefined,
                    mode === "embedding" ? model.dimension : undefined
                  )}
                </p>
              )}
            </DialogBody>
            <DialogFooter>
              <Button loading={result.waiting} disabled={!valid || result.waiting} onClick={send}>
                Run test
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
