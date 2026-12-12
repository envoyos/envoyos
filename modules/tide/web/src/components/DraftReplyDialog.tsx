import { useAtomSet } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import type { PostCard } from "@envoyos/tide-domain/library/PostCard"
import { postLimit, PREMIUM_POST_LIMIT } from "@envoyos/tide-domain/text/PostLength"
import { Button } from "@envoyos/tide-ui/button"
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/tide-ui/dialog"
import { useHaptics } from "@envoyos/tide-ui/haptics"
import { cn } from "@envoyos/tide-ui/lib/cn"
import { AccountAvatar } from "@envoyos/tide-ui/tide/account-avatar"
import { PostCard as PostCardView } from "@envoyos/tide-ui/tide/post/post-card"
import { toast } from "@envoyos/tide-ui/toast"
import { Toggle } from "@envoyos/tide-ui/toggle"
import { useField, useForm, useStore } from "@tanstack/react-form"
import { useNavigate } from "@tanstack/react-router"
import * as Exit from "effect/Exit"
import * as Schema from "effect/Schema"
import { type ChangeEvent, type KeyboardEvent, useCallback, useMemo, useState } from "react"
import { createSuggestionAtom } from "../atoms/suggestions.ts"
import { useAccountRef, useAccountRefs } from "../hooks/useAccountRef.ts"
import { suggestionsReactivityKey } from "../lib/api/client.ts"
import { charactersLeft, DraftReply, replyInput } from "../lib/draftReply.ts"

const validateText = Schema.toStandardSchemaV1(DraftReply.fields.text)
const TEXT_CHECKS = { onChange: validateText, onSubmit: validateText }
const REPLIES = { show: "replies" } as const

function AccountOption({
  account,
  picked,
  onPick
}: {
  readonly account: Account
  readonly picked: boolean
  readonly onPick: (id: AccountId) => void
}) {
  const ref = useAccountRef(account)
  const press = useCallback(() => onPick(account.id), [account.id, onPick])
  return (
    <Toggle
      pressed={picked}
      onPressedChange={press}
      className="h-9 shrink-0 gap-2 rounded-full bg-bg-3/60 ps-1.5 pe-3.5 text-[14px] font-medium text-fg-muted hover:text-fg data-pressed:bg-accent-100 data-pressed:text-accent-700 dark:data-pressed:text-accent"
    >
      <AccountAvatar account={ref} size="xs" className="size-6" />@{account.handle}
    </Toggle>
  )
}

function Composer({
  target,
  accounts,
  preferred,
  onDone
}: {
  readonly target: PostCard
  readonly accounts: ReadonlyArray<Account>
  readonly preferred: AccountId | undefined
  readonly onDone: () => void
}) {
  const navigate = useNavigate()
  const haptic = useHaptics()
  const create = useAtomSet(createSuggestionAtom, { mode: "promiseExit" })
  const refs = useAccountRefs(accounts)
  const [failed, setFailed] = useState(false)
  const start = useMemo((): DraftReply => ({
    account: accounts.find((account) => account.id === preferred)?.id ?? accounts[0]!.id,
    text: ""
  }), [accounts, preferred])

  const form = useForm({
    defaultValues: start,
    onSubmit: async ({ value }) => {
      setFailed(false)
      const exit = await create({
        payload: replyInput(value, target.post.id),
        reactivityKeys: [suggestionsReactivityKey]
      })
      if (Exit.isFailure(exit)) {
        haptic("error")
        setFailed(true)
        return
      }
      onDone()
      toast.success({
        title: "Reply saved to Suggestions",
        action: { label: "Open replies", onAction: () => void navigate({ to: "/suggestions", search: REPLIES }) }
      })
    }
  })
  const account = useStore(form.store, (state) => state.values.account)
  // Checked again as it changes, so "Write the reply first" clears once it is written.
  const textField = useField({ form, name: "text", validators: TEXT_CHECKS })
  const text = textField.state.value
  const invalid = textField.state.meta.errors.length > 0
  const submitting = useStore(form.store, (state) => state.isSubmitting)
  const ref = refs.get(account)!
  const limit = postLimit(ref.verified ?? false)
  const left = charactersLeft(text, limit)

  const pick = useCallback((id: AccountId) => form.setFieldValue("account", id), [form])
  const type = useCallback(
    (event: ChangeEvent<HTMLTextAreaElement>) => textField.handleChange(event.currentTarget.value),
    [textField]
  )
  const submit = useCallback(() => void form.handleSubmit(), [form])
  const keys = useCallback((event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      void form.handleSubmit()
    }
  }, [form])

  const problem = invalid ? "Write the reply first." : null
  const editor = (
    <textarea
      // The dialog opens to write: the field takes focus at once.
      // oxlint-disable-next-line jsx-a11y/no-autofocus
      autoFocus
      aria-label={`Reply as @${ref.handle}`}
      aria-invalid={problem !== null || undefined}
      aria-describedby="draft-reply-count"
      value={text}
      onChange={type}
      onKeyDown={keys}
      placeholder="Post your reply"
      maxLength={PREMIUM_POST_LIMIT}
      rows={3}
      className="field-sizing-content min-h-[66px] w-full resize-none bg-transparent text-[15px] leading-5 text-fg outline-none placeholder:text-fg-subtle"
    />
  )

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-5 pb-2 sm:px-6">
        {accounts.length > 1 ?
          (
            <fieldset className="flex min-w-0 flex-wrap gap-2">
              <legend className="sr-only">Reply as</legend>
              {accounts.map((each) => (
                <AccountOption key={each.id} account={each} picked={each.id === account} onPick={pick} />
              ))}
            </fieldset>
          ) :
          null}
        <PostCardView card={target} variant="compact" className="rounded-[14px]" />
        <div className="flex gap-3">
          <AccountAvatar account={ref} size="md" className="size-10 shrink-0" />
          <div className="min-w-0 flex-1">{editor}</div>
        </div>
        <div className="flex items-center justify-between gap-3 text-[13px] leading-[18px]">
          <span className={cn("text-fg-muted", problem !== null && "text-danger-fg", failed && "text-danger-fg")}>
            {failed ? "Couldn't save it. Try again." : problem ?? "It waits in Suggestions until you post it yourself."}
          </span>
          <span
            id="draft-reply-count"
            className={cn("shrink-0 tabular", left < 0 ? "font-medium text-warning-fg" : "text-fg-muted")}
          >
            {left < 0 ? `${-left} over ${limit.toLocaleString()}` : `${left} left`}
          </span>
        </div>
      </div>
      <DialogFooter>
        <DialogClose>Cancel</DialogClose>
        <Button size="lg" block onClick={submit} loading={submitting}>Save reply</Button>
      </DialogFooter>
    </>
  )
}

/**
 * Drafting a reply to a post by hand: pick the account that replies, write it under the post as it will look on X, and
 * save it as the user's own suggestion. tide never posts it; a toast offers Home's replies.
 */
export function DraftReplyDialog({
  target,
  accounts,
  preferred,
  onClose
}: {
  /** The post replied to; `null` keeps the dialog closed. */
  readonly target: PostCard | null
  readonly accounts: ReadonlyArray<Account>
  /** The account picked first: the one that saw the post. */
  readonly preferred?: AccountId | undefined
  readonly onClose: () => void
}) {
  const change = useCallback((open: boolean) => {
    if (!open) onClose()
  }, [onClose])
  return (
    <Dialog open={target !== null && accounts.length > 0} onOpenChange={change}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader className="items-start px-5 text-start sm:px-6">
          <DialogTitle>Draft a reply</DialogTitle>
        </DialogHeader>
        {target === null || accounts.length === 0 ?
          null :
          <Composer target={target} accounts={accounts} preferred={preferred} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  )
}
