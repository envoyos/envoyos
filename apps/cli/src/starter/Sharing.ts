/**
 * Journal attachment links stay outside the document replica and portable archives.
 * @stability unstable
 * @since 0.0.1
 */

/** @internal */
export const sharingFiles = {
  "web/src/features/entries/atoms/sharing.ts": `import { Effect } from "effect"

import { runtime } from "../../../providers/runtime.ts"
import { api } from "./entries.ts"

export const links = runtime.query("links", () => api.pipe(Effect.flatMap((client) => client.entries.links())))("all")

export const share = runtime.mutation(
  Effect.fn("Journal.share")(function*(id: string) {
    return yield* (yield* api).entries.share({ params: { id } })
  }),
  [links]
)

export const unshare = runtime.mutation(
  Effect.fn("Journal.unshare")(function*(id: string) {
    yield* (yield* api).entries.unshare({ params: { id } })
  }),
  [links]
)
`,
  "web/src/features/entries/components/Links.tsx":
    `import { QueryResult, useMutation, useQuery } from "@envoyos/react/Requests"
import { useState } from "react"

import { Button } from "../../../components/Button.tsx"
import { links, share, unshare } from "../atoms/sharing.ts"

export function NewLink({ id }: { id: string }) {
  const [confirming, confirm] = useState(false)
  const create = useMutation(share)
  if (!confirming) return <Button type="button" variant="ghost" onClick={() => confirm(true)}>Share file</Button>
  return (
    <div className="basis-full space-y-2 rounded-lg border border-stone-500/25 p-4">
      <p>Anyone with this link can download this version for 24 hours. Only the file is shared.</p>
      {create.result._tag === "Success" ?
        (
          <>
            <input
              className="w-full rounded border border-stone-500/25 px-3 py-2"
              aria-label="Private download link"
              readOnly
              onFocus={(event) => event.target.select()}
              value={create.result.value.url}
            />
            <p>Copy the link now. To revoke it, open Devices &amp; export.</p>
          </>
        ) :
        (
          <>
            <Button type="button" disabled={create.result.waiting} onClick={() => create.submit(id)}>
              Create link
            </Button>
            <Button type="button" variant="ghost" disabled={create.result.waiting} onClick={() => confirm(false)}>
              Cancel
            </Button>
            {create.result._tag === "Failure" && <p role="alert">Couldn’t create the link. Check sharing access.</p>}
          </>
        )}
    </div>
  )
}

export function Links() {
  const all = useQuery(links)
  const remove = useMutation(unshare)
  return (
    <>
      <h2 className="border-t border-stone-500/25 pt-4 font-medium">File links</h2>
      <QueryResult result={all.result} pending={<p>Checking links…</p>} failure={() => <p>Links unavailable.</p>}>
        {(rows) =>
          rows.length === 0 ?
            <p className="opacity-75">No active links</p> :
            (
              <ul>
                {rows.map(({ id, name, expiresAt }) => (
                  <li key={id} className="flex items-center justify-between gap-3 py-1">
                    <span className="min-w-0 wrap-anywhere">
                      {name} · expires {new Date(expiresAt).toLocaleString()}
                    </span>
                    <Button variant="ghost" disabled={remove.result.waiting} onClick={() => remove.submit(id)}>
                      Revoke
                    </Button>
                  </li>
                ))}
              </ul>
            )}
      </QueryResult>
      {remove.result._tag === "Failure" && <p role="alert">Couldn’t revoke the link. Try again.</p>}
    </>
  )
}
`
}
