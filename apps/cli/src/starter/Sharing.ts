/**
 * Single-note publication for the installed Notes starter.
 * @stability unstable
 * @since 0.0.1
 */

/** @internal */
export const sharingServer = (jobs: boolean) => `import { InstalledSession } from "@envoyos/runtime/Installed"
import { listDocuments, publishDocument, revokeDocument } from "@envoyos/runtime/Sharing"
import { AccessDenied } from "@envoyos/sdk/Access"
import { Effect, Option } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { SqlClient } from "effect/sql"
import { createHash } from "node:crypto"

import { Api, Conflict, Forbidden, Missing, Unavailable } from "../shared/Api.ts"
import { workspace } from "./Workspace.ts"

// The signed resolver and the owner's review use the same projection. No browser session travels with a share.
export const resolveNote = Effect.fnUntraced(function*(resource:string,id:string) {
  if (resource !== "note") return undefined

  const sql = yield* SqlClient.SqlClient
  const [note] = yield* sql<{title:string,content:string}>\`
    SELECT title,content FROM notes WHERE workspace='_private' AND id=\${id}${jobs ? " AND NOT trashed" : ""}
  \`
  if (!note) return undefined

  const { title, content } = note
  const revision = createHash("sha256").update(JSON.stringify([title,content])).digest("hex")
  return {title,content,revision}
})

const failure = (error:unknown) => {
  if (error instanceof AccessDenied) return new Forbidden()
  if (error instanceof Forbidden || error instanceof Missing || error instanceof Conflict) return error
  return new Unavailable()
}

const privateNote = Effect.fnUntraced(function*(id:string) {
  const session = yield* Effect.serviceOption(InstalledSession)
  if (Option.isNone(session) || session.value.actor.kind !== "owner") return yield* new Forbidden()
  if ((yield* workspace).name !== "_private") return yield* new Forbidden()

  const view = yield* resolveNote("note",id)
  if (!view) return yield* new Missing()

  return {session:session.value,view}
})

export const sharing = HttpApiBuilder.group(Api,"sharing",api=>api.handleAll({
  review: ({params}) => Effect.gen(function*(){
    const {session,view} = yield* privateNote(params.id)
    const shares = yield* listDocuments("note",params.id).pipe(Effect.provideService(InstalledSession,session))

    return {view,shares}
  }).pipe(Effect.mapError(failure)),
  publish: ({params,payload}) => Effect.gen(function*(){
    const {session,view} = yield* privateNote(params.id)
    if (view.revision !== payload.revision) return yield* new Conflict()

    const {id,url} = yield* publishDocument("note",params.id,view.revision,payload.options)
      .pipe(Effect.provideService(InstalledSession,session))
    return {id,url}
  }).pipe(Effect.mapError(failure)),
  revoke: ({params}) => Effect.gen(function*(){
    const {session} = yield* privateNote(params.id)

    yield* revokeDocument("note",params.id,params.share).pipe(Effect.provideService(InstalledSession,session))
    return {id:params.share}
  }).pipe(Effect.mapError(failure))
}))
`

/** @internal */
export const sharingPanel = `import { DocumentGrant } from "@envoyos/sdk/Sharing"
import { Effect, Schema } from "effect"
import type { HttpApiClient } from "effect/http-api"
import { useState } from "react"

import { type Api, Conflict, Forbidden, type Review } from "../../shared/Api.ts"

type Props = {
  client: HttpApiClient.ForApi<typeof Api>["sharing"]
  id: string
  setBusy: (pending:boolean)=>void
}

export function SharingPanel({client,id,setBusy}:Props) {
  const [review,setReview] = useState<typeof Review.Type>()
  const [link,setLink] = useState<{id:string,url:string}>()
  const [message,setMessage] = useState("")
  const [named,setNamed] = useState(false)
  const [live,setLive] = useState(false)
  const [read,setRead] = useState(true)
  const params = {id}

  const resetChoices = () => {
    setLive(false)
    setNamed(false)
    setRead(true)
  }

  const refresh = (change:Effect.Effect<void,unknown> = Effect.void) => {
    setBusy(true)
    setMessage("")
    Effect.runFork(change.pipe(
      Effect.andThen(client.review({params})),
      Effect.match({
        onSuccess:setReview,
        onFailure:error=>{
          setReview(undefined)
          resetChoices()
          setMessage(error instanceof Conflict ? "This note changed. Open Share and review it again." :
            error instanceof Forbidden ? "Sharing requires the owner's sharing.documents permission." :
            "Couldn’t verify sharing. Check active links in Console before trying again.")
        }
      }),
      Effect.ensuring(Effect.sync(()=>setBusy(false)))
    ))
  }

  return <section aria-label="Share note">
    {!review && <button onClick={()=>refresh()}>Share</button>}
    <p role="status">{message}</p>
    {link && <>
      <label>Recipient link<input readOnly value={link.url} onFocus={event=>event.currentTarget.select()}/></label>
      <p>Save this link now. Send any passphrase separately.</p>
      <button onClick={()=>setLink(undefined)}>Hide link</button>
    </>}
    {review && <>
      <h2>Active shares</h2>
      {!review.shares.length && <p>No active shares.</p>}
      {review.shares.map(share=><div key={share.id}>
        <p>{share.live ? "Includes edits" : "Fixed version"}. Allowed actions include {share.actions.join(", ")}. Used {share.uses} {share.uses === 1 ? "time" : "times"}.</p>
        <p>Expires {new Date(share.expiresAt).toLocaleString()}</p>
        <p>Share ID {share.id}</p>
        {share.comments.length>0 && <details><summary>Comments ({share.comments.length})</summary>
          {share.comments.map((comment,index)=><p key={index}>{comment}</p>)}
        </details>}
        <button onClick={()=>{
          if (!confirm("Revoke access? Recipients keep any copies they saved.")) return
          refresh(client.revoke({params:{id,share:share.id}}).pipe(Effect.map(()=>{
            if (share.id===link?.id) setLink(undefined)
          })))
        }}>Revoke</button>
      </div>)}
      <button onClick={()=>refresh()}>Refresh shares</button>
      <button onClick={()=>{setReview(undefined);setLink(undefined);resetChoices()}}>Close</button>

      <h2>{read ? "Recipient preview" : "Download only"}</h2>
      {!read && <p>Downloads give recipients access to both the title and text.</p>}
      <div className="my-2 rounded border p-3">
        <p><strong>{review.view.title}</strong></p>
        <p>{review.view.content}</p>
      </div>
      <form onSubmit={event=>{
        event.preventDefault()
        const form = event.currentTarget
        const fields = new FormData(form)
        const actions = ["preview","download","comment"].filter(action=>fields.has(action))
        const options = Schema.decodeUnknownOption(DocumentGrant)({
          actions,live,expiresAt:Date.now()+Number(fields.get("days"))*86400000,
          ...(fields.get("limit") ? {limit:Number(fields.get("limit"))} : {}),
          ...(named ? {guestId:fields.get("guest")} : fields.get("passphrase") ? {passphrase:fields.get("passphrase")} : {})
        })
        if (options._tag==="None") {
          setMessage("Choose allowed actions and check the recipient and expiry.")
          return
        }
        const payload = {revision:review.view.revision,options:options.value}
        setLink(undefined)
        refresh(client.publish({params,payload}).pipe(Effect.map(created=>{
          setLink(created)
          form.reset()
          resetChoices()
        })))
      }}>
        <label>Recipient <select value={named ? "guest":"link"} onChange={event=>setNamed(event.target.value==="guest")}>
          <option value="link">Anyone with the link</option>
          <option value="guest">Named guest only</option>
        </select></label>
        {named
          ? <label>Guest ID from Console<input key="guest" name="guest" required/></label>
          : <label>Optional passphrase<input key="passphrase" type="password" autoComplete="new-password" name="passphrase" minLength={8} maxLength={256}/></label>}
        <label>Days until expiry<input type="number" required name="days" min={1} max={365} defaultValue={7}/></label>
        <label>Maximum opens (optional)<input type="number" name="limit" min={1} max={1000000}/></label>
        <fieldset>
          <legend>Permissions</legend>
          <label><input type="checkbox" name="preview" checked={read} onChange={event=>setRead(event.target.checked)}/> Read</label>
          <label><input type="checkbox" name="download" required={!read}/> Download the text</label>
          {read && <label><input type="checkbox" name="comment"/> Comment</label>}
        </fieldset>
        <label><input type="checkbox" checked={live} onChange={event=>setLive(event.target.checked)}/> Include future edits</label>
        <p>{live ? "Later edits will be visible to recipients." : "Only this revision will be shared."}</p>
        <button>Create link</button>
        <p>Revoking a link stops new requests. Recipients can keep copies they saved.</p>
      </form>
    </>}
  </section>
}
`
