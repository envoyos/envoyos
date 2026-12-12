/// <reference lib="dom" />

/**
 * Redeems share fragments and handles authorized previews and uploads on the share host.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { abortUpload, upload as sendFile, type UploadOptions } from "@envoyos/client/Uploads"
import * as Effect from "effect/Effect"
import * as FiberSet from "effect/FiberSet"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as Schema from "effect/Schema"

import { mount } from "./Mount.tsx"

mount()

const fragment = location.hash.slice(1)
history.replaceState(null, "", "/")

const granted = Schema.decodeUnknownEffect(Schema.Struct({
  session: Schema.String,
  file: Schema.optional(Schema.Struct({
    id: Schema.String,
    name: Schema.String,
    mediaType: Schema.String,
    bytes: Schema.Number
  })),
  drop: Schema.optional(Schema.Boolean),
  collectionId: Schema.optional(Schema.String),
  dropId: Schema.optional(Schema.String),
  actions: Schema.Array(Schema.Literals(["preview", "download", "upload"]))
}))
const opened = Schema.decodeUnknownEffect(Schema.Struct({ content: Schema.String }))
const uploaded = Schema.decodeUnknownEffect(Schema.Struct({ id: Schema.String }))

const main = Effect.gen(function*() {
  const client = yield* HttpClient.HttpClient
  const run = yield* FiberSet.makeRuntime<never, void, never>()
  const controls = document.querySelector<HTMLFieldSetElement>("#controls")!
  const message = document.querySelector<HTMLElement>("#message")!
  const passphrase = document.querySelector<HTMLInputElement>("#passphrase")!
  const content = document.querySelector<HTMLTextAreaElement>("#content")!
  const redeem = document.querySelector<HTMLFormElement>("#redeem")!
  const download = document.querySelector<HTMLButtonElement>("#download")!
  const upload = document.querySelector<HTMLFormElement>("#upload")!
  const preview = document.querySelector<HTMLPreElement>("#preview")!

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
    const { session, actions, file, drop, dropId, collectionId } = yield* post("redeem", input).pipe(
      Effect.flatMap(granted)
    )
    redeem.hidden = true
    message.textContent = ""
    if (collectionId) {
      const response = yield* client.get(new URL("/storage/collections/" + collectionId, location.origin)).pipe(
        Effect.flatMap(HttpClientResponse.filterStatusOk)
      )
      const entries = yield* Schema.decodeUnknownEffect(
        Schema.Array(Schema.Struct({ id: Schema.String, name: Schema.String }))
      )(yield* response.json)
      const list = document.createElement("ul")
      for (const entry of entries) {
        const item = document.createElement("li")
        const link = document.createElement("a")
        link.href = "/storage/objects/" + entry.id + "/content" + (actions.includes("download") ? "?download=1" : "")
        link.textContent = entry.name
        item.append(link)
        list.append(item)
      }
      controls.append(list)
      if (!entries.length) message.textContent = "This collection is empty."
      return
    }
    if (file) {
      document.querySelector<HTMLElement>("#file")!.hidden = false
      document.querySelector<HTMLElement>("#name")!.textContent = file.name
      const url = "/storage/objects/" + encodeURIComponent(file.id) + "/content"

      if (actions.includes("download")) {
        const save = document.querySelector<HTMLAnchorElement>("#save")!
        save.href = url + "?download=1"
        save.download = file.name
        save.hidden = false
      }

      if (!actions.includes("preview")) return

      const media = document.querySelector<HTMLElement>("#media")!
      if (/^image\/(png|jpeg|gif|webp|avif)$/.test(file.mediaType)) {
        const image = document.createElement("img")
        image.alt = file.name
        image.src = url
        media.append(image)
      } else if (/^(audio|video)\//.test(file.mediaType)) {
        const player = document.createElement(file.mediaType.startsWith("audio/") ? "audio" : "video")
        player.controls = true
        player.src = url
        media.append(player)
      } else if (file.mediaType === "text/plain" && file.bytes <= 65536) {
        preview.textContent = yield* client.get(new URL(url, location.origin)).pipe(
          Effect.flatMap(HttpClientResponse.filterStatusOk),
          Effect.flatMap((response) => response.text)
        )
      } else {
        media.textContent = "Preview unavailable for this file."
      }
      return
    }

    if (drop && dropId && actions.includes("upload")) {
      const form = document.querySelector<HTMLFormElement>("#drop")!
      const source = document.querySelector<HTMLInputElement>("#source")!
      const discard = document.querySelector<HTMLButtonElement>("#discard")!
      const transfer = document.querySelector<HTMLProgressElement>("#transfer")!
      const options: UploadOptions = {
        base: location.origin + "/storage",
        authorization: { share: session },
        slot: dropId,
        onProgress: ({ phase, transferred, verified }) => {
          transfer.hidden = false
          transfer.value = transferred

          message.textContent = phase === "hashing"
            ? "Checking file…"
            : transferred + " bytes sent, " + verified + " verified."
        }
      }

      form.hidden = false
      discard.onclick = () =>
        submit(
          abortUpload(options).pipe(Effect.map(() => {
            discard.hidden = true
            source.value = ""
            message.textContent = "Upload discarded."
          }))
        )

      form.onsubmit = (event) => {
        event.preventDefault()
        const selected = source.files?.[0]
        if (!selected) return

        transfer.max = Math.max(1, selected.size)

        submit(
          sendFile(selected, options).pipe(Effect.match({
            onSuccess: () => {
              transfer.hidden = true
              discard.hidden = true
              source.value = ""
              message.textContent = "File sent."
            },
            onFailure: (error) => {
              transfer.hidden = true
              discard.hidden = false
              message.textContent = error.reason === "mismatch"
                ? "Select the original file to resume."
                : "Upload failed. Check your link and file, then try again."
            }
          }))
        )
      }
      return
    }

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
