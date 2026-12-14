/**
 * The Journal editor owns unsaved text until the write succeeds.
 * @stability unstable
 * @since 0.0.1
 */

/** @internal */
export const entryFiles = {
  "web/src/features/entries/screens/Journal.tsx": `import { QueryResult, useQuery } from "@envoyos/react/Requests"
import { useState } from "react"
import { application } from "../../../../../app.ts"
import type { Entry } from "../../../../../shared/Api.ts"
import { Button } from "../../../components/Button.tsx"
import { preview } from "../../../preview/install.ts"
import { session } from "../../../providers/runtime.ts"
import { entries } from "../atoms/entries.ts"
import { Editor } from "../components/Editor.tsx"

export function Journal() {
  const reader = session?.actor.kind === "guest"
  const { result, refresh } = useQuery(entries)
  const [editing, edit] = useState<typeof Entry.Type | "new">()
  const [notice, announce] = useState("")

  return (
    <main className="mx-auto max-w-3xl px-5 pt-10 pb-24 sm:px-10 sm:pt-20">
      <header className="mb-9 flex items-center justify-between gap-4 border-b border-stone-500/25 pb-5">
        <h1 className="min-w-0 font-serif text-4xl tracking-tight wrap-anywhere">{session?.icon && <img className="mr-3 inline-block size-8" src={session.icon} alt="" />}{session?.name ?? application.name}</h1>
        {reader && <span className="shrink-0 text-sm opacity-70">Read only</span>}
        {!reader && !editing && <Button onClick={() => edit("new")}>New entry</Button>}
      </header>
      {preview && <p className="mb-6 text-sm opacity-75">Preview · Changes reset on reload</p>}
      {editing ? (
        <Editor
          entry={editing === "new" ? undefined : editing}
          close={(message) => {
            announce(message)
            edit(undefined)
          }}
        />
      ) : (
        <>
          <p role="status" className="mb-4 text-sm">{notice}</p>
          <QueryResult
            result={result}
            pending={<p role="status">Loading entries…</p>}
            failure={() => (
              <section className="space-y-4" role="alert">
                <p>Couldn’t load entries. Check your connection and try again.</p>
                <Button onClick={refresh}>Retry</Button>
              </section>
            )}
          >
            {(items, refreshing) => items.length === 0
              ? (
                <section className="rounded-xl border border-dashed border-stone-500/30 px-6 py-16 text-center">
                  <h2 className="font-serif text-2xl">No entries yet</h2>
                  {!reader && <p className="mt-2 opacity-70">Start your first one with New entry.</p>}
                </section>
              )
              : (
                <ul aria-busy={refreshing} className="divide-y divide-stone-500/20">
                  {items.map((entry) => (
                    <li key={entry.id}>
                      {reader ? (
                        <article className="grid gap-2 py-6">
                          <h2 className="font-serif text-2xl wrap-anywhere">{entry.title}</h2>
                          <p className="whitespace-pre-wrap wrap-anywhere">{entry.content}</p>
                        </article>
                      ) : <button
                        className="group -mx-3 grid w-[calc(100%+1.5rem)] gap-2 rounded-lg px-3 py-6 text-left hover:bg-stone-500/5 sm:grid-cols-[7rem_minmax(0,1fr)]"
                        onClick={() => edit(entry)}
                      >
                        <time className="mt-1 text-xs tabular-nums opacity-70" dateTime={new Date(entry.updatedAt).toISOString()}>
                          {new Date(entry.updatedAt).toLocaleDateString(undefined, { dateStyle: "medium" })}
                        </time>
                        <span className="min-w-0">
                          <span className="block truncate font-serif text-2xl">{entry.title}</span>
                          <span className="mt-1 line-clamp-2 wrap-anywhere opacity-70">{entry.content}</span>
                        </span>
                      </button>}
                    </li>
                  ))}
                </ul>
              )}
          </QueryResult>
        </>
      )}
    </main>
  )
}
`,
  "web/src/features/entries/components/Editor.tsx": `import { useMutation } from "@envoyos/react/Requests"
import { useForm } from "@tanstack/react-form"
import { Schema } from "effect"
import { useState } from "react"

import { Draft, type Entry } from "../../../../../shared/Api.ts"
import { Button } from "../../../components/Button.tsx"
import { remove, save } from "../atoms/entries.ts"

export function Editor({ entry, close }: {
  entry: typeof Entry.Type | undefined
  close: (message: string) => void
}) {
  const write = useMutation(save)
  const erase = useMutation(remove)
  const [confirming, confirm] = useState(false)
  const [error, report] = useState("")
  const busy = write.result.waiting || erase.result.waiting

  const form = useForm({
    defaultValues: { title: entry?.title ?? "", content: entry?.content ?? "" },
    validators: { onChange: Schema.toStandardSchemaV1(Draft) },
    onSubmit: ({ value }) => {
      report("")
      return write.submitExit({ draft: value, id: entry?.id }).then((exit) => {
        if (exit._tag === "Success") close("Entry saved")
        else report("Couldn’t save. Your draft is still here. Check the connection and try again.")
      })
    }
  })

  return (
    <form onSubmit={(event) => {
      event.preventDefault()
      if (!busy && !confirming) void form.handleSubmit()
    }}>
      <form.Field name="title">
        {(field) => (
          <input
            aria-label="Title"
            placeholder="Title"
            className="mb-5 w-full rounded-sm bg-transparent font-serif text-3xl placeholder:opacity-60"
            value={field.state.value}
            onChange={(event) => field.handleChange(event.target.value)}
            disabled={busy}
            maxLength={200}
            required
          />
        )}
      </form.Field>
      <form.Field name="content">
        {(field) => (
          <textarea
            aria-label="Content"
            placeholder="Write your entry…"
            className="min-h-[36dvh] w-full resize-y rounded-sm bg-transparent text-lg leading-8 placeholder:opacity-60"
            value={field.state.value}
            onChange={(event) => field.handleChange(event.target.value)}
            disabled={busy}
            maxLength={100000}
          />
        )}
      </form.Field>
      {error && <p role="alert" className="my-4 text-sm">{error}</p>}
      <footer className="mt-6 flex flex-wrap items-center gap-3 border-t border-stone-500/20 pt-5">
        {entry && confirming ? (
          <>
            <p className="mr-auto text-sm">Permanently delete this entry?</p>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => confirm(false)}>Keep entry</Button>
            <Button type="button" variant="danger" disabled={busy} onClick={() => {
              report("")
              return erase.submitExit(entry.id).then((exit) => {
                if (exit._tag === "Success") close("Entry deleted")
                else report("Couldn’t delete the entry. Try again.")
              })
            }}>Delete entry</Button>
          </>
        ) : (
          <>
            {entry && <Button type="button" variant="ghost" disabled={busy} onClick={() => confirm(true)}>Delete</Button>}
            <div className="ml-auto flex items-center gap-2">
              <Button type="button" variant="ghost" disabled={busy} onClick={() => close("")}>Cancel</Button>
              <form.Subscribe selector={({ canSubmit, values }) => canSubmit && !!values.title.trim()}>
                {(ready) => (
                  <Button type="submit" disabled={!ready || busy}>{write.result.waiting ? "Saving…" : "Save"}</Button>
                )}
              </form.Subscribe>
            </div>
          </>
        )}
      </footer>
    </form>
  )
}
`
}
