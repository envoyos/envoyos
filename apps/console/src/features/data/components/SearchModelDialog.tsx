/**
 * Prepare the model that finds things by meaning, after the owner reviews what it may read.
 * @stability unstable
 * @since 0.0.1
 */
import { origins } from "@envoyos/react/Branding"
import { useMutation } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@envoyos/ui/dialog"
import { Field, FieldLabel } from "@envoyos/ui/field"
import { Select, SelectContent, SelectItem, SelectTrigger } from "@envoyos/ui/select"
import { Exit } from "effect"
import { useState } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { failureTag } from "../../../lib/failureMessage.ts"
import type { SearchModelSource } from "../atoms/searchModels.ts"

const levels = { confidential: "Confidential", internal: "Internal", private: "Private" } as const

type Level = keyof typeof levels

function addFailure(tag: string | undefined, href: (page: "ai-access" | "budgets") => string) {
  switch (tag) {
    case "FreshSignInRequired":
      return (
        <>
          Adding a model sends your content to its provider, so it needs a recent sign-in.{" "}
          <a className="underline" href={origins("app").account + "?destination=console"}>Sign in again</a>
        </>
      )
    case "Conflict":
      return "Another model is still getting ready. Switch to it, or wait for it to finish."
    case "Invalid":
      return (
        <>
          No model for Search embeddings fits this privacy level. Choose one in{" "}
          <a className="underline" href={href("ai-access") + "&app=system"}>AI access</a>.
        </>
      )
    case "Budget":
      return (
        <>
          A spending limit stopped the test request. <a className="underline" href={href("budgets")}>Review budgets</a>
        </>
      )
    case "Malformed":
      return "The model’s answer has a different vector size than its profile. Check the vector size in Models."
    default:
      return "Couldn’t add the model. Check the provider connection and try again."
  }
}

/**
 * The search model dialog. Search keeps the current model until the owner switches to the new one.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SearchModelDialog({ source, first, close }: {
  source: SearchModelSource
  /** No model is in use yet. */
  first: boolean
  close: () => void
}) {
  const { operator, href } = useScreen()
  const [level, setLevel] = useState<Level>("confidential")
  const { result, submitExit } = useMutation({ atom: source.add, registry: operator.runtime.registry })
  const failed = result._tag === "Failure" && !result.waiting

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !result.waiting) close()
      }}
    >
      <DialogContent className="sm:w-[420px]" showClose={!result.waiting}>
        <DialogHeader>
          <DialogTitle>{first ? "Turn on smart search" : "Change search model"}</DialogTitle>
          <DialogDescription>
            Uses the model set for Search embeddings in{" "}
            <a className="underline" href={href("ai-access") + "&app=system"}>AI access</a>.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            void submitExit(level).then((exit) => {
              if (Exit.isSuccess(exit)) close()
            })
          }}
        >
          <DialogBody className="grid grid-cols-1 gap-3">
            <Field>
              <FieldLabel>Privacy level</FieldLabel>
              <Select<Level>
                value={level}
                disabled={result.waiting}
                onValueChange={(next) => {
                  if (next) setLevel(next)
                }}
              >
                <SelectTrigger>
                  <span className="min-w-0 flex-1 truncate">{levels[level]}</span>
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(levels) as ReadonlyArray<Level>).map((value) => (
                    <SelectItem key={value} value={value}>{levels[value]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <p role="note" className="rounded-lg bg-warning-tint px-3 py-2.5 text-xs leading-5 text-warning-fg">
              {level === "private"
                ? "The text of everything you can search goes to the model. Private allows only models on your own machines."
                : "The text of everything you can search goes to the model’s provider. A hosted provider gets it outside this machine."}
            </p>
            {failed && (
              <p role="alert" className="text-xs leading-5 text-danger-fg">
                {addFailure(failureTag(result), (page) => href(page))}
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button type="button" disabled={result.waiting} variant="secondary" />}>
              Cancel
            </DialogClose>
            <Button type="submit" loading={result.waiting} disabled={result.waiting}>Prepare model</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
