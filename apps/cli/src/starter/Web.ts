/**
 * Browser-only utility and Notes pages.
 * @stability unstable
 * @since 0.0.1
 */
import { sharingPanel } from "./Sharing.ts"

/** @internal */
export const webDependencies: Record<string, string> = {
  "@tailwindcss/vite": "4.3.5",
  "@vitejs/plugin-react": "6.3.1",
  "tailwindcss": "4.3.5"
}

/** @internal */
export function webFiles(name: string, system: boolean, tool: boolean, jobs: boolean): Record<string, string> {
  const title = name.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")

  return {
    "web/index.html": `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex,nofollow" />
    <title>${title}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/client.tsx"></script>
  </body>
</html>
`,
    "web/vite.config.ts": `${tool ? "" : "import { assetDelivery } from \"@envoyos/runtime/Server\""}
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig({
  envDir: false,
  publicDir: false,
  plugins: [
    ${tool ? "" : "assetDelivery(),"}
    tailwindcss(),
    react(),
    {
      name: "browser-boundary",
      generateBundle(_, bundle) {
        for (const chunk of Object.values(bundle)) {
          if (chunk.type !== "chunk") continue
          for (const file of Object.keys(chunk.modules)) {
            if (file.includes("/@envoyos/runtime/") || file.includes("/@effect/platform-node/") ||
              file.includes("/server/") || file.startsWith("node:") || file.includes("__vite-browser-external")) {
              this.error("Server import in browser bundle: " + file)
            }
          }
        }
      }
    }
  ],
  server: {
    host: "127.0.0.1",
    strictPort: true,${
      tool
        ? ""
        : "\n    proxy: { \"/api\": { target: \"http://127.0.0.1:\" + (process.env.API_PORT ?? \"4100\"), changeOrigin: false } }"
    }
  },
  build: { outDir: "../dist/web", emptyOutDir: true }
})
`,
    "web/src/style.css": `@import "${system ? "@envoyos/ui/system.css" : "tailwindcss"}";
@source "./";
body { color-scheme: light dark; color: CanvasText; background: Canvas; }
main { max-width: 42rem; margin: 3rem auto; padding: 1rem }
h1 { font-size: 2rem; font-weight: 600 }
input, textarea { width: 100%; padding: .75rem; border: 1px solid; border-radius: .5rem; margin: .5rem 0 }
${
  tool ? "" : `input[type="checkbox"] { width:auto; margin-right:.3rem }
fieldset { min-width:0 }
label { display:block }
h2 { font-weight:600; margin-top:1rem }
`
}button, a { cursor: pointer; text-decoration: underline; margin-right: 1rem }
article { border-top: 1px solid; padding: 1rem 0 }
p { white-space: pre-wrap }
p, h1, strong { overflow-wrap:anywhere }
`,
    "web/src/client.tsx": `import { createRoot } from "react-dom/client"
import { App } from "./App.tsx"
import "./style.css"

createRoot(document.getElementById("root")!).render(<main><h1>{${JSON.stringify(name)}}</h1><App /></main>)
`,
    ...tool ?
      {
        "web/src/count.ts": `export const count = (text: string) => text.match(/\\S+/gu)?.length ?? 0
`,
        "test/Count.test.ts": `import { expect, it } from "vitest"
import { count } from "../web/src/count.ts"

it("ignores repeated whitespace", () => {
  expect(count("   ")).toBe(0)
  expect(count("one  two")).toBe(2)
})
`,
        "web/src/App.tsx": `import { useState } from "react"
import { count } from "./count.ts"

export function App() {
  const [text, setText] = useState("")
  return <>
    <label>Text<textarea rows={10} value={text} onChange={event => setText(event.target.value)}/></label>
    <output>{count(text)} words</output>
  </>
}
`
      } :
      { "web/src/App.tsx": notes(jobs), "web/src/SharingPanel.tsx": sharingPanel }
  }
}

const notes = (jobs: boolean) => `import { BrowserSession } from "@envoyos/sdk/Installation"
import { Effect, Fiber, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { HttpApiClient } from "effect/http-api"
import { useEffect, useState } from "react"
import { SharingPanel } from "./SharingPanel.tsx"
import { Api, type Bootstrap, type Note, type Page } from "../../shared/Api.ts"

const selected = new URL(location.href).searchParams.get("workspace")
const archive = "/api/archive" + (selected === null ? "" : "?workspace="+encodeURIComponent(selected))

const session = Effect.gen(function*(){
  const response = yield* HttpClient.get(location.origin+"/auth/session")
  if (response.status === 401) location.replace("/auth/login")
  return yield* Schema.decodeUnknownEffect(BrowserSession)(yield* response.json)
}).pipe(Effect.provide(FetchHttpClient.layer))

const connect = Effect.gen(function*(){
  const identity = import.meta.env.PROD ? yield* session : undefined
  const { notes, sharing } = yield* HttpApiClient.make(Api, {
    baseUrl: location.origin,
    transformClient: client => HttpClient.transformResponse(
      HttpClient.mapRequest(client, req => {
        const scoped = selected === null ? req : HttpClientRequest.setUrlParam(req,"workspace",selected)
        return identity ? HttpClientRequest.setHeader(scoped,"x-csrf",identity.csrf) : scoped
      }),
      response => Effect.tap(response, res => Effect.sync(() => {
        if (res.status === 401) location.replace("/auth/login")
      }))
    )
  })
  return {notes,sharing,identity}
}).pipe(Effect.provide(FetchHttpClient.layer))

const blank = () => ({title:"",content:"",operation:crypto.randomUUID()})

export function App() {
  const [page,setPage] = useState<typeof Page.Type>()
  const [reminders,setReminders] = useState(false)
  const [pending,setPending] = useState<Record<string,string>>({})
  const [compact,setCompact] = useState(false)
  const [draft,setDraft] = useState(blank)
  const [editing,setEditing] = useState<string>()
  const [busy,setBusy] = useState(false)
  const [message,setMessage] = useState("")
  const [client,setClient] = useState<Effect.Success<typeof connect>["notes"]>()
  const [sharing,setSharing] = useState<Effect.Success<typeof connect>["sharing"]>()
  const [identity,setIdentity] = useState<typeof BrowserSession.Type>()
  const [access,setAccess] = useState<Omit<typeof Bootstrap.Type,"notes" | "compact">>()
  const run = <A,E,>(task: Effect.Effect<A,E>, success:(value:A)=>void) => {
    setBusy(true)
    setMessage("")
    Effect.runFork(task.pipe(Effect.matchCause({
      onFailure:()=>setMessage("Request failed. Check your access and try again."),
      onSuccess:success
    }),Effect.ensuring(Effect.sync(()=>setBusy(false)))))
  }

  useEffect(()=>{
    run(Effect.gen(function*(){
      const {notes,sharing,identity} = yield* connect
      return {notes,sharing,identity,initial:yield* notes.bootstrap()}
    }),({notes,sharing,identity,initial})=>{
      setClient(notes)
      setSharing(sharing)
      setIdentity(identity)
      const {notes:page,compact,...scope} = initial
      setAccess(scope)
      setPage(page)
      setCompact(compact)
    })
  },[])

  useEffect(()=>{
    if (!identity) return
    let active = true
    const check = () => Effect.runFork(session.pipe(Effect.match({
      onFailure:()=>{
        if (!active) return
        setIdentity(undefined)
        setAccess(undefined)
        setPage(undefined)
        setDraft(blank())
        setMessage("Access could not be verified. Reconnect and try again.")
      },
      onSuccess:current=>{
        if (active && (current.actor.id!==identity.actor.id || current.csrf!==identity.csrf ||
          current.grant?.id!==identity.grant?.id || current.grant?.revision!==identity.grant?.revision)) location.reload()
      }
    })))
    const timer = identity.actor.kind==="guest" ? setInterval(check,15000) : undefined
    const expire = identity.grant && identity.grant.expires-Date.now()<=2147483647
      ? setTimeout(check,Math.max(0,identity.grant.expires-Date.now())) : undefined
    window.addEventListener("focus",check)
    window.addEventListener("pageshow",check)
    return ()=>{
      active=false
      clearInterval(timer)
      clearTimeout(expire)
      window.removeEventListener("focus",check)
      window.removeEventListener("pageshow",check)
    }
  },[identity])

  useEffect(()=>{
    if (!client || !access?.owner) return
    const request = Effect.runFork(client.reminders().pipe(Effect.match({
      onFailure:()=>setReminders(false),
      onSuccess:state=>setReminders(state._tag==="Available")
    })))
    return () => { Effect.runFork(Fiber.interrupt(request)) }
  },[client,access])

  if (!page || !client || !access) return <p role="status">{message || "Opening notes…"} {message && <button onClick={()=>location.reload()}>Retry</button>} {selected && <a href="/">Open default list</a>}</p>
  const edit = (note?:Note) => {
    setEditing(note?.id)
    setDraft({...blank(),title:note?.title ?? "",content:note?.content ?? ""})
  }
  return <>
    <p role="status">{message}</p>
    <p>{access.workspace==="_private" ? "Private notes" : access.workspace.startsWith("test-") ? "Test workspace" : "Workspace: "+access.workspace}
      {!access.writable && " · Read only"}
      {access.expires && new Date(access.expires).getUTCFullYear() < 9999 && " · Access ends "+new Date(access.expires).toLocaleString()}
    </p>
    <fieldset disabled={busy}>
      {access.owner && <form method="get">
        <label>Shared workspace<input required name="workspace" pattern="(?!test-)[a-z][a-z0-9\\-]*" maxLength={48}
          title="Lowercase letters, digits and hyphens. Start with a letter. The test- prefix is reserved."
          defaultValue={selected ?? ""} placeholder="family"/></label>
        <button>Open or create list</button>
        {selected && <a href="/">Private notes</a>}
      </form>}
      {access.writable && <form onSubmit={event=>{
        event.preventDefault()
        const task = editing ? client.update({params:{id:editing},payload:draft}) : client.create({payload:draft})
        run(task, saved=>{
          setPage({...page,items:[saved,...page.items.filter(note=>note.id!==saved.id)]})
          edit()
        })
      }}>
        <label>Title<input required maxLength={200} value={draft.title} onChange={event=>setDraft({...draft,title:event.target.value,operation:crypto.randomUUID()})}/></label>
        <label>Note<textarea maxLength={100000} value={draft.content} onChange={event=>setDraft({...draft,content:event.target.value,operation:crypto.randomUUID()})}/></label>
        <button disabled={!draft.title.trim()}>Save</button>
        {editing && <button type="button" onClick={()=>edit()}>Cancel</button>}
      </form>}
      <button aria-pressed={compact} onClick={()=>run(client.preferences({payload:{compact:!compact}}),value=>setCompact(value.compact))}>Compact view</button>
      {access.writable && <label>Import text into draft<input type="file" accept=".txt,text/plain" onChange={event=>{
        const file = event.target.files?.[0]
        event.target.value = ""
        if (!file) return
        if (file.size>100000) return setMessage("Choose a text file up to 100 KB.")
        if ((draft.content || draft.title) && !confirm("Replace this draft with the file?")) return
        run(Effect.tryPromise(async()=>new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer())),content=>{
          setEditing(undefined)
          setDraft({...blank(),title:file.name.slice(0,200),content})
        })
      }}/></label>}
      <a download="notes.json" href={archive}>Export notes</a>
      ${
        jobs
          ? "{access.owner && import.meta.env.PROD && <a href={\"https://console.\" + location.hostname.split(\".\").slice(1).join(\".\") + \"/runs\"}>Inspect jobs</a>}"
          : ""
      }
      {page.items.map(note=><article key={note.id}>
        <strong>{note.title}</strong>
        {!compact && <p>{note.content}</p>}
        {access.writable && <div>
          <button onClick={()=>edit(note)}>Edit</button>
          {reminders && <button onClick={()=>{
            const operation=pending[note.id] ?? crypto.randomUUID()
            setPending({...pending,[note.id]:operation})
            run(client.remind({params:{id:note.id},payload:{operation}}),receipt=>{
              if ("id" in receipt) {
                setMessage("Saved to your inbox.")
                setPending(previous=>Object.fromEntries(Object.entries(previous).filter(([id])=>id!==note.id)))
              } else {
                if (receipt._tag==="Denied") setReminders(false)
                setMessage("Reminder unavailable. Your note is saved.")
              }
            })
          }}>Remind me</button>}
          <button onClick={()=>{
            if (!confirm("Delete this note?")) return
            run(client.remove({params:{id:note.id}}),()=>{
              setPage({...page,items:page.items.filter(item=>item.id!==note.id)})
              if(editing===note.id) edit()
            })
          }}>Delete</button>
        </div>}
        {sharing && identity?.actor.kind==="owner" && access.workspace==="_private" &&
          <SharingPanel id={note.id} client={sharing} setBusy={setBusy}/>}
      </article>)}
      {page.next && <button onClick={()=>run(client.list({query:{before:page.next!}}),next=>setPage({...next,items:[...page.items,...next.items]}))}>Load more</button>}
    </fieldset>
  </>
}
`
