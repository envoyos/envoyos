/// <reference lib="dom" />

import * as Effect from "effect/Effect"
import * as FiberSet from "effect/FiberSet"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as Schema from "effect/Schema"

const fragment = location.hash.slice(1)
history.replaceState(null, "", "/")

const granted = Schema.decodeUnknownEffect(Schema.Struct({
  session: Schema.String,
  actions: Schema.Array(Schema.Literals(["preview", "download", "upload"]))
}))
const opened = Schema.decodeUnknownEffect(Schema.Struct({ content: Schema.String }))
const uploaded = Schema.decodeUnknownEffect(Schema.Struct({ id: Schema.String }))

const main = Effect.gen(function*() {
  const client = yield* HttpClient.HttpClient
  const run = yield* FiberSet.makeRuntime<never, void, never>()
  const controls = document.querySelector("fieldset")!
  const message = document.querySelector<HTMLElement>("#message")!
  const passphrase = document.querySelector("input")!
  const content = document.querySelector("textarea")!
  const redeem = document.querySelector<HTMLFormElement>("#redeem")!
  const download = document.querySelector<HTMLButtonElement>("#download")!
  const upload = document.querySelector<HTMLFormElement>("#upload")!
  const preview = document.querySelector("pre")!

  if (!fragment) {
    controls.hidden = true
    message.textContent = "Open your original share link. If you just signed in, return to the original tab."
    return
  }

  const post = (operation: string, input: unknown) =>
    client.post(new URL("/identity/share-" + operation, location.origin), {
      body: HttpBody.jsonUnsafe(input)
    }).pipe(
      Effect.flatMap(HttpClientResponse.filterStatusOk),
      Effect.flatMap((response) => response.json),
      Effect.timeout("15 seconds")
    )

  const submit = (request: Effect.Effect<void, unknown>) => {
    if (controls.disabled) return
    controls.disabled = true
    message.textContent = "Please wait…"
    run(request.pipe(
      Effect.catch(() => Effect.sync(() => {
        message.textContent = "Access failed. Check your link, sign-in and passphrase."
      })),
      Effect.ensuring(Effect.sync(() => {
        controls.disabled = false
      }))
    ))
  }

  const open = Effect.gen(function*() {
    const input = { fragment, passphrase: passphrase.value || undefined }
    passphrase.value = ""
    const { session, actions } = yield* post("redeem", input).pipe(Effect.flatMap(granted))
    redeem.hidden = true
    message.textContent = ""
    download.hidden = !actions.includes("download")
    upload.hidden = !actions.includes("upload")

    download.onclick = () => submit(Effect.gen(function*() {
      const result = yield* post("access", { session, action: "download" }).pipe(Effect.flatMap(opened))
      const anchor = document.createElement("a")
      anchor.href = URL.createObjectURL(new Blob([result.content], { type: "text/plain" }))
      anchor.download = "shared.txt"
      anchor.click()
      message.textContent = ""
      yield* Effect.sleep("1 second").pipe(Effect.ensuring(Effect.sync(() => URL.revokeObjectURL(anchor.href))))
    }))

    upload.onsubmit = (event) => {
      event.preventDefault()
      submit(Effect.gen(function*() {
        yield* post("access", { session, action: "upload", content: content.value }).pipe(Effect.flatMap(uploaded))
        content.value = ""
        message.textContent = "Text sent."
      }))
    }

    if (actions.includes("preview")) {
      const result = yield* post("access", { session, action: "preview" }).pipe(Effect.flatMap(opened))
      preview.textContent = result.content
    }
  })

  redeem.onsubmit = (event) => {
    event.preventDefault()
    submit(open)
  }

  yield* Effect.callback<void>((resume) => {
    window.addEventListener("pagehide", (event) => {
      if (!event.persisted) resume(Effect.void)
    })
  })
})

main.pipe(Effect.scoped, Effect.provide(FetchHttpClient.layer), Effect.runFork)
