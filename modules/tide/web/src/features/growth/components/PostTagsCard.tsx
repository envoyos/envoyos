import { useAtomSet } from "@effect/atom-react/Hooks"
import type { XPostId } from "@envoyos/tide-domain/Ids"
import { PostFormat, type PostTags } from "@envoyos/tide-domain/tags/Tags"
import { Badge } from "@envoyos/tide-ui/badge"
import { Button } from "@envoyos/tide-ui/button"
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@envoyos/tide-ui/dialog"
import { Field, FieldDescription, FieldError, FieldLabel } from "@envoyos/tide-ui/field"
import { Input } from "@envoyos/tide-ui/input"
import { NativeSelect, NativeSelectOption } from "@envoyos/tide-ui/native-select"
import { toast } from "@envoyos/tide-ui/toast"
import { useForm } from "@tanstack/react-form"
import * as Exit from "effect/Exit"
import * as Schema from "effect/Schema"
import { PencilIcon } from "lucide-react"
import { type ChangeEvent, type FormEvent, useCallback, useMemo, useState } from "react"
import { DataCard } from "../../../components/DataCard.tsx"
import { appName } from "../../../lib/identity.ts"
import { setPostTagsAtom } from "../atoms/whatWorks.ts"
import { tagWords } from "../model/byTag.ts"

const LENGTHS = ["short", "medium", "long"] as const

// The form's fields as typed; topics are typed with commas and kept as a list of one to three.
const TagsForm = Schema.Struct({
  format: PostFormat,
  length: Schema.Literals(LENGTHS),
  hook: Schema.Trim.check(
    Schema.isMinLength(1, { message: "Say how it opens, in a few words." }),
    Schema.isMaxLength(60, { message: "Keep it to 60 characters." })
  ),
  topics: Schema.String.check(
    Schema.makeFilter((text: string) => topicsOf(text).length <= 3 || "Keep it to three topics."),
    Schema.makeFilter((text: string) => topicsOf(text).every((topic) => topic.length <= 40) || "Keep each topic short.")
  )
})

const topicsOf = (text: string): ReadonlyArray<string> =>
  text.split(",").map((topic) => topic.trim().toLowerCase()).filter((topic) => topic !== "")

const isSubmitting = (state: { readonly isSubmitting: boolean }) => state.isSubmitting

const shown = (meta: { readonly isTouched: boolean; readonly errors: ReadonlyArray<unknown> }, sent: boolean) => {
  const first = meta.errors[0] as { readonly message?: string } | undefined
  return meta.isTouched || sent ? first?.message : undefined
}

function ChoiceField({ label, value, options, onChange }: {
  readonly label: string
  readonly value: string
  readonly options: ReadonlyArray<readonly [string, string]>
  readonly onChange: (value: string) => void
}) {
  const change = useCallback((event: ChangeEvent<HTMLSelectElement>) => onChange(event.target.value), [onChange])
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <NativeSelect value={value} onChange={change}>
        {options.map(([option, words]) => <NativeSelectOption key={option} value={option}>{words}</NativeSelectOption>)}
      </NativeSelect>
    </Field>
  )
}

function WordsField({ label, value, error, hint, placeholder, onChange, onBlur }: {
  readonly label: string
  readonly value: string
  readonly error: string | undefined
  readonly hint?: string
  readonly placeholder: string
  readonly onChange: (value: string) => void
  readonly onBlur: () => void
}) {
  const change = useCallback((event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value), [onChange])
  return (
    <Field invalid={error !== undefined}>
      <FieldLabel>{label}</FieldLabel>
      <Input value={value} onChange={change} onBlur={onBlur} placeholder={placeholder} />
      {error === undefined ?
        (hint === undefined ? null : <FieldDescription>{hint}</FieldDescription>) :
        <FieldError match>{error}</FieldError>}
    </Field>
  )
}

const FORMATS = PostFormat.literals.map((format) => [format, tagWords("format", format)] as const)
const LENGTH_CHOICES = LENGTHS.map((length) => [length, tagWords("length", length)] as const)

function TagsDialog({ open, onOpenChange, tags, onSave }: {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly tags: PostTags | null
  readonly onSave: (value: typeof TagsForm.Type) => Promise<boolean>
}) {
  const form = useForm({
    defaultValues: {
      format: tags?.format ?? "take",
      length: (tags?.length ?? "short") as (typeof LENGTHS)[number],
      hook: tags?.hook ?? "",
      topics: tags?.topics.join(", ") ?? ""
    },
    validators: { onChange: Schema.toStandardSchemaV1(TagsForm) },
    onSubmit: async ({ value }) => {
      if (await onSave(value)) onOpenChange(false)
    }
  })
  const submit = useCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void form.handleSubmit()
  }, [form])
  const close = useCallback(() => onOpenChange(false), [onOpenChange])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:w-[460px]">
        <form noValidate onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>Tag this post</DialogTitle>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <form.Field name="format">
                {(field) => (
                  <ChoiceField
                    label="Format"
                    value={field.state.value}
                    options={FORMATS}
                    onChange={field.handleChange as (value: string) => void}
                  />
                )}
              </form.Field>
              <form.Field name="length">
                {(field) => (
                  <ChoiceField
                    label="Length"
                    value={field.state.value}
                    options={LENGTH_CHOICES}
                    onChange={field.handleChange as (value: string) => void}
                  />
                )}
              </form.Field>
            </div>
            <form.Field name="hook">
              {(field) => (
                <WordsField
                  label="How it opens"
                  value={field.state.value}
                  error={shown(field.state.meta, field.form.state.submissionAttempts > 0)}
                  placeholder="a number in the first line"
                  onChange={field.handleChange}
                  onBlur={field.handleBlur}
                />
              )}
            </form.Field>
            <form.Field name="topics">
              {(field) => (
                <WordsField
                  label="Topics"
                  value={field.state.value}
                  error={shown(field.state.meta, field.form.state.submissionAttempts > 0)}
                  hint="Up to three, with commas between."
                  placeholder="pricing, onboarding"
                  onChange={field.handleChange}
                  onBlur={field.handleBlur}
                />
              )}
            </form.Field>
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={close}>Cancel</Button>
            <form.Subscribe selector={isSubmitting}>
              {(submitting) => <Button type="submit" loading={submitting}>Save tags</Button>}
            </form.Subscribe>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/**
 * One of the account's own posts' tags, as chips: its format, length, how it opens and its topics. Edit tags sets all
 * four as the owner's, which What works counts from then and the nightly tagger never changes.
 */
export function PostTagsCard({ postId, tags }: {
  readonly postId: XPostId
  /** The post's tags as known; `null` shows none until the owner sets them. */
  readonly tags: PostTags | null
}) {
  const [open, setOpen] = useState(false)
  const [saved, setSaved] = useState<PostTags | null>(null)
  const save = useAtomSet(setPostTagsAtom, { mode: "promiseExit" })
  const current = saved ?? tags
  const edit = useCallback(() => setOpen(true), [])

  const onSave = useCallback(async (value: typeof TagsForm.Type) => {
    const exit = await save({
      params: { id: postId },
      payload: { format: value.format, length: value.length, hook: value.hook, topics: topicsOf(value.topics) }
    })
    if (Exit.isSuccess(exit)) {
      setSaved(exit.value)
      toast.success({ title: "Tags saved", description: "What works counts this post by them from now on." })
      return true
    }
    toast.error({ title: "The tags weren't saved", description: "Try again in a moment." })
    return false
  }, [postId, save])

  const action = useMemo(() => (
    <Button variant="ghost" size="sm" onClick={edit}>
      <PencilIcon aria-hidden="true" />
      Edit tags
    </Button>
  ), [edit])
  return (
    <DataCard
      title="Tags"
      line={current?.byOwner === true ? `Set by you; ${appName} keeps them.` : "What What works groups this post by."}
      action={action}
    >
      {current === null ?
        <p className="text-[14px] leading-5 text-fg-muted">No tags shown yet. Edit tags to set them yourself.</p> :
        (
          <ul aria-label="Tags" className="flex flex-wrap gap-1.5">
            <li>
              <Badge>{tagWords("format", current.format)}</Badge>
            </li>
            <li>
              <Badge>{tagWords("length", current.length)}</Badge>
            </li>
            <li>
              <Badge>{tagWords("hook", current.hook)}</Badge>
            </li>
            {current.topics.map((topic) => (
              <li key={topic}>
                <Badge tone="accent">{topic}</Badge>
              </li>
            ))}
          </ul>
        )}
      {open ? <TagsDialog open={open} onOpenChange={setOpen} tags={current} onSave={onSave} /> : null}
    </DataCard>
  )
}
