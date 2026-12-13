// The background service worker: wires Chrome's events to the recorder and the uploader. A sync and a sweep run every
// 30 seconds (Chrome's shortest alarm), a sync also when much is queued and when the popup asks.
import { pairingCodeOf } from "@envoyos/tide-domain/devices/Pairing"
import * as Effect from "effect/Effect"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as Layer from "effect/Layer"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as Option from "effect/Option"
import { Archive } from "../archive/Archive.ts"
import type { Message } from "../shared/Messages.ts"
import type { Turn } from "../shared/Overlay.ts"
import { onSettingsChanged, readSettings, serverOrigin } from "../shared/Settings.ts"
import { Overlay } from "./Overlay.ts"
import { Queue } from "./Queue.ts"
import { Recorder } from "./Recorder.ts"
import { Tally } from "./Tally.ts"
import { Tide } from "./Tide.ts"
import { Uploader } from "./Uploader.ts"

const TideLive = Tide.layer.pipe(Layer.provide(FetchHttpClient.layer))
const UploaderLive = Uploader.layer.pipe(Layer.provideMerge(Layer.mergeAll(Queue.layer, TideLive)))

const runtime = ManagedRuntime.make(
  Layer.merge(Recorder.layer, Overlay.layer).pipe(
    Layer.provideMerge(Layer.mergeAll(UploaderLive, Archive.layer, Tally.layer))
  )
)

const configure = () =>
  readSettings().then((settings) =>
    runtime.runPromise(Effect.gen(function*() {
      yield* (yield* Uploader).configure(settings)
    }))
  )

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create("sync", { periodInMinutes: 0.5 })
  void configure()
})
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name !== "sync") return
  void runtime.runPromise(Effect.gen(function*() {
    yield* (yield* Uploader).sync(false)
    yield* (yield* Recorder).sweep
  }))
})
onSettingsChanged((settings) =>
  void runtime.runPromise(Effect.gen(function*() {
    yield* (yield* Uploader).configure(settings)
    // A shorter keep-local duration applies at once.
    yield* (yield* Recorder).sweep
  }))
)

const answer = (message: Message, sender: chrome.runtime.MessageSender): Promise<unknown> => {
  switch (message.type) {
    case "askHistory":
      return runtime.runPromise(Effect.flatMap(Overlay, (overlay) => overlay.history(message)))
    case "overlayRead":
      return runtime.runPromise(Effect.flatMap(Overlay, (overlay) => overlay.read(message)))
    case "askCheck":
      return runtime.runPromise(Effect.flatMap(Overlay, (overlay) => overlay.check(message)))
    case "keepAngle":
      return runtime.runPromise(Effect.flatMap(Overlay, (overlay) => overlay.keep(message)))
    case "captured":
      // Only the extension's own scripts in a tab capture.
      if (sender.tab === undefined || sender.id !== chrome.runtime.id) return Promise.resolve(null)
      return runtime.runPromise(Effect.gen(function*() {
        yield* (yield* Recorder).capture(message.records, message.viewerHandle)
        return null
      }))
    case "status":
      return runtime.runPromise(Effect.gen(function*() {
        return yield* (yield* Recorder).status
      }))
    case "sync":
      return configure().then(() =>
        runtime.runPromise(Effect.gen(function*() {
          yield* (yield* Uploader).sync(true)
          return yield* (yield* Recorder).status
        }))
      )
    case "pair": {
      const serverUrl = serverOrigin(message.serverUrl)
      const code = pairingCodeOf(message.code)
      if (serverUrl === undefined) return Promise.resolve({ outcome: "unreachable" })
      if (Option.isNone(code)) return Promise.resolve({ outcome: "unknownCode" })
      return runtime.runPromise(Effect.gen(function*() {
        return yield* (yield* Uploader).pair(serverUrl, code.value)
      }))
    }
    case "clear":
      return runtime.runPromise(Effect.gen(function*() {
        yield* (yield* Archive).clear
        return yield* (yield* Recorder).status
      }))
  }
}

chrome.runtime.onMessage.addListener((message: Message, sender, respond) => {
  answer(message, sender).then(respond, (error: unknown) => {
    runtime.runFork(Effect.logError("The background failed to answer", { type: message.type, error }))
    respond(null)
  })
  return true
})

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== "ask" || port.sender?.id !== chrome.runtime.id || !port.sender.tab) return
  const controller = new AbortController()
  port.onDisconnect.addListener(() => controller.abort())
  const start = (input: Turn) => {
    port.onMessage.removeListener(start)
    void runtime.runPromise(
      Effect.flatMap(Overlay, (overlay) =>
        overlay.turn(input, (reply) => {
          if (!controller.signal.aborted) port.postMessage(reply)
        })),
      { signal: controller.signal }
    ).catch(() => {
      if (!controller.signal.aborted) port.disconnect()
    })
  }
  port.onMessage.addListener(start)
})
