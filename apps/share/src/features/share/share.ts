/// <reference lib="dom" />

/**
 * Redeems share fragments and handles authorized previews and uploads on the share host.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { identityShare } from "@envoyos/api/IdentityShare"
import { DocumentView, type ShareAccess, SharedFile, type ShareRedeem } from "@envoyos/protocol/Sharing"
import { identity } from "@envoyos/react-host/IdentityMark"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as FiberSet from "effect/FiberSet"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as Schema from "effect/Schema"

import { bindFileDrop } from "./fileDrop.ts"
import { mount } from "./mount.tsx"
import { showCollection, showFileInfo, showMedia } from "./presentation.ts"

let fragment = location.hash.slice(1)
history.replaceState(null, "", "/")
window.addEventListener("hashchange", () => location.reload())
mount()

const checked = Schema.decodeUnknownEffect(Schema.Struct({
  valid: Schema.Literal(true),
  file: Schema.optionalKey(SharedFile),
  revision: Schema.optionalKey(DocumentView.fields.revision)
}))
const readDocument = Schema.decodeUnknownEffect(DocumentView)
const opened = Schema.decodeUnknownEffect(Schema.Struct({ content: Schema.String }))
const uploaded = Schema.decodeUnknownEffect(Schema.Struct({ id: Schema.String }))

const main = Effect.gen(function*() {
  const client = yield* HttpClient.HttpClient
  const run = yield* FiberSet.makeRuntime<HttpClient.HttpClient, void, never>()
  const controls = document.querySelector<HTMLFieldSetElement>("#controls")!
  const message = document.querySelector<HTMLElement>("#message")!
  const passphrase = document.querySelector<HTMLInputElement>("#passphrase")!
  const content = document.querySelector<HTMLTextAreaElement>("#content")!
  const redeem = document.querySelector<HTMLFormElement>("#redeem")!
  const download = document.querySelector<HTMLButtonElement>("#download")!
  const upload = document.querySelector<HTMLFormElement>("#upload")!
  const preview = document.querySelector<HTMLPreElement>("#preview")!

  const attachments = document.querySelector<HTMLElement>("#attachments")!
  const reader = document.getElementById("reader")!
  const title = document.getElementById("name")!
  const version = document.querySelector<HTMLElement>("#version")!
  const comment = document.querySelector<HTMLFormElement>("#comment")!
  const feedback = document.querySelector<HTMLTextAreaElement>("#feedback")!
  const verify = document.querySelector<HTMLButtonElement>("#verify")!

  if (!fragment) {
    controls.hidden = true
    message.textContent = "Open your original share link. If you just signed in, return to the original tab."
    return
  }

  const lifetime = new AbortController()
  const { signal } = lifetime
  const discard = () => {
    if (signal.aborted) return
    lifetime.abort()
    fragment = ""
    controls.hidden = true
    for (const player of controls.querySelectorAll<HTMLMediaElement>("video, audio")) {
      player.removeAttribute("src")
      player.load()
    }
    attachments.replaceChildren()
    controls.replaceChildren()
    verify.hidden = true
    document.querySelector<HTMLButtonElement>("#pause")!.hidden = true
    message.textContent = "Access ended. Ask the owner for a new link."
    document.querySelector<HTMLElement>("#unavailable h1")!.focus()
  }

  const authorized = (response: HttpClientResponse.HttpClientResponse) => {
    if (response.status === 401 || response.status === 403) discard()
    return HttpClientResponse.filterStatusOk(response)
  }

  // Storage answers Missing for an object or collection the share no longer covers.
  const readable = (response: HttpClientResponse.HttpClientResponse) => {
    if (response.status === 404) discard()
    return authorized(response)
  }

  // The share session travels in `x-share`, never in a body that a log could keep.
  const shareApi = (session?: string) =>
    HttpApiClient.fromGroup(identityShare, {
      baseUrl: location.origin,
      transformClient: (client) =>
        session ? HttpClient.mapRequest(client, HttpClientRequest.setHeader("x-share", session)) : client
    })

  const exchange = <A, E extends { readonly _tag: string }>(
    request: Effect.Effect<A, E, HttpClient.HttpClient>,
    endOnRefusal: boolean
  ) =>
    request.pipe(
      Effect.tapError((error) =>
        endOnRefusal && (error._tag === "Unauthorized" || error._tag === "Forbidden")
          ? Effect.sync(discard)
          : Effect.void
      ),
      Effect.provideService(FetchHttpClient.RequestInit, { cache: "no-store", redirect: "error" }),
      Effect.provideService(HttpClient.HttpClient, client),
      Effect.timeout(identity?.defaults?.shareRequestTimeoutMs ?? 15000)
    )

  const access = (session: string, payload: typeof ShareAccess.Type, endOnRefusal = true) =>
    exchange(Effect.flatMap(shareApi(session), (api) => api["share-access"]({ payload })), endOnRefusal)

  const redeemShare = (payload: typeof ShareRedeem.Type) =>
    exchange(Effect.flatMap(shareApi(), (api) => api["share-redeem"]({ payload })), false)

  const submit = (
    pending: string,
    request: Effect.Effect<void, unknown, HttpClient.HttpClient>,
    failure = "Check your connection and try again."
  ) => {
    if (signal.aborted || controls.disabled) return
    controls.disabled = true
    message.textContent = pending
    run(request.pipe(
      Effect.catch(() => Effect.sync(() => {
        if (signal.aborted) return
        message.textContent = failure
      })),
      Effect.ensuring(Effect.sync(() => {
        controls.disabled = false
      }))
    ))
  }

  const retry = document.querySelector<HTMLButtonElement>("#retry")!
  const loadingPreview = "Loading preview…"
  let retryPreview: Effect.Effect<void, unknown> | undefined
  retry.addEventListener("click", () => {
    if (retryPreview) submit(loadingPreview, retryPreview)
  }, { signal })
  const loadPreview = (read: Effect.Effect<void, unknown>) => {
    const attempt = Effect.andThen(
      Effect.sync(() => {
        message.textContent = loadingPreview
      }),
      read
    ).pipe(
      Effect.timeout(identity?.defaults?.sharePreviewTimeoutMs ?? 20000),
      Effect.match({
        onSuccess: () => {
          if (message.textContent === loadingPreview) message.textContent = ""
          retryPreview = undefined
          retry.hidden = true
        },
        onFailure: () => {
          if (signal.aborted) return
          message.textContent = "Couldn’t load this preview. Check your connection or ask for a new link."
          retry.hidden = false
          // A second redemption could consume another use of a limited link.
          retryPreview = attempt
        }
      })
    )
    return attempt
  }

  // Only recheck an existing session. Reopening a link can spend its final use.
  const watch = (
    session: string,
    refresh: (result: { revision?: string; file?: typeof SharedFile.Type }) => Effect.Effect<void, unknown>
  ) => {
    let checking = false
    const check = () => {
      if (checking || document.hidden || signal.aborted) return
      checking = true
      run(
        access(session, { check: true }).pipe(
          Effect.flatMap(checked),
          Effect.flatMap(refresh),
          Effect.match({
            onSuccess: () => {
              if (signal.aborted || document.hidden) return
              controls.classList.remove("hidden!")
              if (!verify.hidden) message.textContent = ""
              verify.hidden = true
            },
            onFailure: () => {
              if (signal.aborted) return
              controls.classList.add("hidden!")
              verify.hidden = false
              message.textContent = "Couldn’t verify access. Check your connection and try again."
            }
          }),
          Effect.ensuring(Effect.sync(() => {
            checking = false
          }))
        )
      )
    }

    const timer = window.setInterval(check, 30_000)
    signal.addEventListener("abort", () => window.clearInterval(timer))
    window.addEventListener("focus", check, { signal })
    verify.addEventListener("click", check, { signal })
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        controls.classList.add("hidden!")
        for (const player of controls.querySelectorAll<HTMLMediaElement>("video, audio")) player.pause()
        return
      }
      check()
    }, { signal })
    return check
  }

  const open = Effect.gen(function*() {
    const grant = yield* redeemShare({ fragment, ...(passphrase.value ? { passphrase: passphrase.value } : {}) })
    const { session, actions, file, drop, dropId, collectionId, document: note, live, expiresAt } = grant

    fragment = ""
    passphrase.value = ""
    redeem.hidden = true
    message.textContent = ""

    if (expiresAt !== undefined) {
      const delay = expiresAt - (yield* Clock.currentTimeMillis)
      if (delay <= 0) return discard()
      const timer = window.setTimeout(discard, delay)
      signal.addEventListener("abort", () => window.clearTimeout(timer))
    }

    if (!drop && !collectionId && (actions.includes("preview") || actions.includes("download"))) {
      reader.hidden = false
      version.textContent = live ? "Updates with the owner’s edits" : "Fixed version"

      if (note) title.textContent = "Shared document"
    }

    let revision: string | undefined
    const showDocument = Effect.gen(function*() {
      const view = yield* access(session, { action: "preview" }).pipe(Effect.flatMap(readDocument))
      if (signal.aborted) return
      if (revision && revision !== view.revision) {
        message.textContent = feedback.value
          ? "The owner updated the document. Check your comment before sending."
          : "The owner updated the document."
      }
      title.textContent = view.title
      preview.textContent = view.content
      attachments.replaceChildren(...(view.images ?? []).map((encoded, index) => {
        const image = document.createElement("img")
        image.alt = "Shared image " + (index + 1)
        image.className = "max-h-80 w-full rounded-lg object-contain"
        image.src = "data:image/jpeg;base64," + encoded
        return image
      }))
      revision = view.revision
      comment.hidden = !actions.includes("comment")
    })

    let currentFile: string | undefined
    const showFile = Effect.fnUntraced(function*(file: typeof SharedFile.Type) {
      currentFile = file.id
      preview.textContent = ""
      retry.hidden = true
      retryPreview = undefined

      const url = "/storage/objects/" + encodeURIComponent(file.id) + "/content"

      showFileInfo(file, actions.includes("download") ? url + "?download=1" : undefined)

      if (!actions.includes("preview")) return

      const textLimit = identity?.defaults?.textPreviewBytes ?? 65536
      const media = document.getElementById("media")!

      media.replaceChildren()

      if (file.mediaType === "text/plain" && textLimit > 0 && file.bytes <= textLimit) {
        yield* loadPreview(Effect.gen(function*() {
          const text = yield* client.get(new URL(url, location.origin)).pipe(
            Effect.flatMap(readable),
            Effect.flatMap((response) => response.text)
          )

          if (currentFile === file.id) preview.textContent = text
        }))
      } else {
        showMedia(media, file, url, signal)
      }
    })

    const check = watch(session, (next) => {
      if (!live) return Effect.void
      if (file && next.file && currentFile !== next.file.id) return showFile(next.file)
      return note && revision && next.revision !== revision ? showDocument : Effect.void
    })

    if (collectionId) {
      reader.hidden = false
      title.textContent = "Shared collection"

      return yield* loadPreview(Effect.gen(function*() {
        const response = yield* client.get(new URL("/storage/collections/" + collectionId, location.origin)).pipe(
          Effect.flatMap(readable)
        )
        const entries = yield* Schema.decodeUnknownEffect(
          Schema.Array(Schema.Struct({ id: Schema.String.check(Schema.isUUID()), name: Schema.String }))
        )(yield* response.json)

        const download = actions.includes("download")

        showCollection(
          entries.map((entry) => ({
            name: entry.name,
            href: "/storage/objects/" + entry.id + "/content" + (download ? "?download=1" : "")
          })),
          download
        )
      }))
    }
    if (file) return yield* showFile(file)

    if (drop && dropId && actions.includes("upload")) {
      bindFileDrop(session, dropId, message, submit)
      return
    }

    download.hidden = !actions.includes("download")
    upload.hidden = !actions.includes("upload")

    download.addEventListener("click", () =>
      submit(
        "Preparing download…",
        Effect.gen(function*() {
          const response = yield* access(session, { action: "download" })
          const result = note ? yield* readDocument(response) : yield* opened(response)
          const text = "title" in result ? result.title + "\n\n" + result.content : result.content

          const anchor = document.createElement("a")
          anchor.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }))
          anchor.download = "shared.txt"
          anchor.click()
          message.textContent = ""
          yield* Effect.sleep("1 second").pipe(Effect.ensuring(Effect.sync(() => URL.revokeObjectURL(anchor.href))))
        }),
        "Couldn’t download the text. Check your connection and try again."
      ))

    if (note) {
      comment.onsubmit = (event) => {
        event.preventDefault()
        if (!feedback.value.trim()) {
          message.textContent = "Write a comment before sending."
          feedback.focus()
          return
        }

        const body = { action: "comment" as const, content: feedback.value, ...(revision ? { revision } : {}) }
        submit(
          "Sending comment…",
          access(session, body, false).pipe(
            Effect.flatMap(uploaded),
            Effect.match({
              onSuccess: () => {
                comment.reset()
                message.textContent = "Comment sent."
              },
              onFailure: () => {
                // A revision conflict can refuse a comment while access remains valid.
                message.textContent = "Couldn’t send your comment. Check the document before trying again."
                controls.classList.add("hidden!")
                check()
              }
            })
          )
        )
      }
      if (actions.includes("preview")) yield* loadPreview(showDocument)
      return
    }

    upload.onsubmit = (event) => {
      event.preventDefault()
      submit(
        "Sending text…",
        Effect.gen(function*() {
          yield* access(session, { action: "upload", content: content.value }).pipe(Effect.flatMap(uploaded))
          upload.reset()
          message.textContent = "Text sent."
        }),
        "Couldn’t confirm delivery. Check with the owner before sending the text again."
      )
    }

    if (actions.includes("preview")) {
      yield* loadPreview(Effect.gen(function*() {
        const result = yield* access(session, { action: "preview" }).pipe(Effect.flatMap(opened))
        preview.textContent = result.content
      }))
    }
  })

  redeem.onsubmit = (event) => {
    event.preventDefault()
    submit(
      "Opening shared item…",
      open.pipe(Effect.tap(() => Effect.sync(() => {
        if (signal.aborted) return

        controls.querySelector<HTMLElement>(
          "#reader:not([hidden]) h1, #drop:not([hidden]) h1, #upload:not([hidden]) h1"
        )?.focus()
      }))),
      "Couldn’t open this link. Check the passphrase, sign in if invited, or ask the owner for a new link."
    )
  }

  yield* Effect.callback<void>((resume) => {
    // A history restoration must never repaint a private preview.
    window.addEventListener("pagehide", discard, { signal })
    signal.addEventListener("abort", () => resume(Effect.void))
  })
})

main.pipe(Effect.scoped, Effect.provide(FetchHttpClient.layer), Effect.runFork)
