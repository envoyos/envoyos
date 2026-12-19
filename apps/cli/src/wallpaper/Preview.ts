/**
 * Local hot reload for web packages. Serve validated bytes only to this loopback page.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeHttpServer } from "@effect/platform-node"
import { contentSecurityPolicy } from "@envoyos/protocol/SecurityPolicy"
import { wallpaperFrame } from "@envoyos/protocol/WallpaperFrame"
import { Console, Effect, FileSystem } from "effect"
import { HttpServer, HttpServerRequest, HttpServerResponse } from "effect/http"
import { createServer } from "node:http"

import { project, revision } from "./Project.ts"

const html = `<!doctype html>
<meta charset="utf-8">
<title>Wallpaper preview</title>
<style>body{background:#151515;color:white;font:14px system-ui;margin:0}iframe{display:block;border:0;width:100vw;height:100vh}
aside{position:fixed;bottom:16px;left:16px;background:#111c;border-radius:12px;padding:10px;display:flex;align-items:center;gap:10px}
button,select{color:inherit;background:#333;border:0;padding:6px 12px;border-radius:6px}</style>
<iframe inert sandbox="allow-scripts" referrerpolicy="no-referrer"></iframe>
<aside><span id="status">Loading…</span><button>Pause</button><button>Theme</button><select><option>15</option><option selected>30</option><option>60</option></select> FPS</aside>
<script type="module">
const frame=document.querySelector("iframe")
const status=document.querySelector("#status")
const [pause,theme]=document.querySelectorAll("button")
const rate=document.querySelector("select")
const reduced=matchMedia("(prefers-reduced-motion: reduce)")
let paused=false, dark=matchMedia("(prefers-color-scheme: dark)").matches
const bridge=new MessageChannel()
const load=async url=>{
  const result=await fetch(url)
  if(!result.ok)throw new Error(await result.text())
  return result.json()
}
const version=await load("/version")
async function check(){
  try{
    if(version!==await load("/version")) location.reload()
  }catch{status.textContent="Waiting for project files"}
  setTimeout(check,1200)
}
check()
try{
  const {manifest,assets}=await load("/project")
  const files=new Map(assets.map(([path,content])=>[path,new Blob([Uint8Array.fromBase64(content)])]))
  const fields=Object.entries(manifest.settings||{})
  const settings=Object.fromEntries(fields.map(([key,field])=>[key,field.default]))
  const images=fields.filter(([,field])=>field.type==="image").map(([key])=>key)
  const options=()=>({paused:paused||document.hidden||reduced.matches,dark,fps:Number(rate.value),speed:100,settings,images})
  const update=()=>bridge.port1.postMessage(options())
  bridge.port1.onmessage=({data})=>status.textContent=data==="ready"?manifest.name:"Wallpaper failed to load"
  frame.onload=()=>frame.contentWindow.postMessage({files,entry:manifest.entry,options:options()},"*",[bridge.port2])
  frame.src="/frame"
  pause.onclick=()=>{paused=!paused;pause.textContent=paused?"Resume":"Pause";update()}
  theme.onclick=()=>{dark=!dark;update()}
  rate.onchange=update
  document.addEventListener("visibilitychange",update)
  reduced.addEventListener("change",update)
}catch(error){status.textContent=error.message}
</script>`

/** @internal */
export const preview = Effect.fnUntraced(function*(directory: string, port: number) {
  if (port < 1024 || port > 65535) return yield* Effect.fail("Choose a port from 1024 to 65535.")

  const fs = yield* FileSystem.FileSystem
  if ((yield* fs.lstat(directory)).type !== "Directory") return yield* Effect.fail("Choose a web wallpaper folder.")

  const host = "127.0.0.1:" + port
  const headers = {
    "cache-control": "no-store",
    "content-security-policy": "frame-ancestors 'none'",
    "cross-origin-resource-policy": "same-origin",
    "x-content-type-options": "nosniff"
  }
  const serve = Effect.gen(function*() {
    const request = yield* HttpServerRequest.HttpServerRequest
    if (request.headers.host !== host || request.method !== "GET") return HttpServerResponse.empty({ status: 403 })
    if (request.url === "/") return HttpServerResponse.text(html, { contentType: "text/html", headers })
    if (request.url === "/frame") {
      return HttpServerResponse.text(wallpaperFrame, {
        contentType: "text/html",
        headers: {
          ...headers,
          "content-security-policy": contentSecurityPolicy("frame", { api: "", home: "http://" + host, scripts: [] })
        }
      })
    }
    if (request.headers["sec-fetch-site"] !== "same-origin") return HttpServerResponse.empty({ status: 403 })
    if (request.url === "/version") {
      const snapshot = yield* revision(directory)

      return HttpServerResponse.jsonUnsafe(snapshot, { headers })
    }
    if (request.url !== "/project") return HttpServerResponse.empty({ status: 404 })

    const { manifest, files } = yield* project(directory)
    if (!files || manifest?.type !== "web") return yield* Effect.fail("Use Home to preview this wallpaper type.")

    const assets = Object.entries(files).map(([key, value]) => [key, Buffer.from(value).toString("base64")])

    return HttpServerResponse.jsonUnsafe({ manifest, assets }, { headers })
  }).pipe(Effect.catch((error) => Effect.succeed(HttpServerResponse.text(String(error), { status: 400, headers }))))

  return yield* Effect.gen(function*() {
    yield* HttpServer.serveEffect(serve)
    yield* Console.log("Wallpaper preview at http://" + host + "/")
    return yield* Effect.never
  }).pipe(Effect.provide(NodeHttpServer.layer(() => createServer(), { host: "127.0.0.1", port })))
})
