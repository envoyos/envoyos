import { ANGLES_EVENT, AnglesEvent, draftOfAngle } from "@envoyos/tide-domain/ask/Angles"
import { OVERLAY_MAX_IDS, type OverlayAnswer } from "@envoyos/tide-domain/overlay/Overlay"
import * as Cache from "effect/Cache"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as Request from "effect/Request"
import * as RequestResolver from "effect/RequestResolver"
import * as Schema from "effect/Schema"
import * as Stream from "effect/Stream"
import type {
  CheckAnswer,
  CheckRequest,
  Exchange,
  KeepAnswer,
  KeepRequest,
  OverlayRead,
  Reply,
  ResumeAnswer,
  ResumeRequest,
  Turn,
  View
} from "../shared/Overlay.ts"
import { readSettings } from "../shared/Settings.ts"
import { signedInViewer } from "./Recorder.ts"
import { Tide } from "./Tide.ts"
import { Uploader } from "./Uploader.ts"

class Lookup extends Request.Class<
  { readonly connection: string; readonly kind: "post" | "person" | "accounts"; readonly value: string },
  OverlayAnswer | null,
  never,
  never
> {}

const problemOf = (error: { readonly _tag: string }) => {
  switch (error._tag) {
    case "ModelsOff":
      return "Ask isn't set up yet."
    case "OverBudget":
      return "You've reached your AI budget."
    case "NotFound":
      return "tide hasn't seen this yet. Try again after the next upload."
    case "Forbidden":
      return "Pair the extension again in Settings, Devices."
    default:
      return "tide couldn't complete this. Try again."
  }
}

const off = "tide in X is off or disconnected."

export class Overlay extends Context.Service<Overlay, {
  readonly history: (input: ResumeRequest) => Effect.Effect<ResumeAnswer>
  readonly read: (query: OverlayRead) => Effect.Effect<View | null>
  readonly check: (input: CheckRequest) => Effect.Effect<CheckAnswer>
  readonly keep: (input: KeepRequest) => Effect.Effect<KeepAnswer>
  readonly turn: (input: Turn, send: (reply: Reply) => void) => Effect.Effect<void>
}>()("@envoyos/tide-extension/Overlay") {
  static readonly layer = Layer.effect(
    Overlay,
    Effect.gen(function*() {
      const uploader = yield* Uploader
      const tide = yield* Tide
      const enabled = Effect.fnUntraced(function*(part: "read" | "ask" | "check") {
        const settings = yield* Effect.promise(readSettings)
        if (settings.offline || !settings.overlay.on || (part !== "read" && !settings.overlay[part])) return null
        const paired = yield* uploader.current
        if (
          !paired || paired.connection.token !== settings.token || paired.connection.serverUrl !== settings.serverUrl
        ) return null
        return paired
      })

      // The key includes the pairing id. Even a change of owner during the batch delay can't mix two users' reads.
      const cache = yield* RequestResolver.make<Lookup>(Effect.fnUntraced(function*(entries) {
        const current = yield* enabled("read")
        const active = entries.filter(({ request }) => request.connection === current?.id)
        let answer: OverlayAnswer | null = null
        if (current && active.length) {
          const client = yield* tide.client(current.connection)
          const values = (kind: Lookup["kind"]) =>
            active.filter(({ request }) => request.kind === kind).map(({ request }) => request.value).join(",")
          answer = yield* client.overlay.read({ query: { postIds: values("post"), handles: values("person") } }).pipe(
            Effect.catch(() => Effect.succeed(null))
          )
        }
        for (const entry of entries) {
          entry.completeUnsafe(Exit.succeed(entry.request.connection === current?.id ? answer : null))
        }
      })).pipe(
        RequestResolver.setDelay("300 millis"),
        RequestResolver.batchN(OVERLAY_MAX_IDS),
        RequestResolver.asCache({
          capacity: 1024,
          timeToLive: (result) => Exit.isSuccess(result) && result.value !== null ? "1 minute" : 0
        })
      )

      const read = Effect.fn("Overlay.read")(function*(query: OverlayRead) {
        const current = yield* enabled("read")
        if (!current) return null
        const lookup = (kind: Lookup["kind"], value: string) =>
          Cache.get(cache, new Lookup({ connection: current.id, kind, value }))
        const handles = query.handles.map((handle) => handle.toLowerCase())
        const results = yield* Effect.all([
          lookup("accounts", ""),
          ...query.postIds.map((id) => lookup("post", id)),
          ...handles.map((handle) => lookup("person", handle))
        ], { concurrency: "unbounded" })
        const accounts = results[0]?.accounts
        if (!accounts) return null
        const viewerId = yield* signedInViewer
        const viewer = viewerId === null
          ? null
          : current.identity.accounts.find((account) => account.xUserId === viewerId)?.id ?? null
        const posts = query.postIds.flatMap((postId, i) => {
          const post = results[i + 1]?.posts.find((row) => row.postId === postId)
          if (!post) return []
          const { open, posted } = post
          return [{ postId, posted, open: open === null ? null : { accountId: open.accountId, angle: open.angle } }]
        })
        const people = handles.flatMap((handle, i) => {
          const person = results[query.postIds.length + 1 + i]?.people.find((row) =>
            row.handle.toLowerCase() === handle
          )
          if (!person) return []
          const { circle, reply, waiting } = person
          return [{
            handle,
            circle,
            reply,
            since: waiting.length ? Math.min(...waiting.map((w) => DateTime.toEpochMillis(w.since))) : null
          }]
        })
        return { accounts, viewer, posts, people }
      })

      const check = Effect.fn("Overlay.check")(function*(input: CheckRequest) {
        const current = yield* enabled("check")
        if (!current) return { problem: off }
        const client = yield* tide.client(current.connection)
        return yield* client.ask.check({
          payload: { account: input.account, draft: { kind: "post", text: input.text } }
        }).pipe(
          Effect.match({ onSuccess: (notes) => ({ notes }), onFailure: (error) => ({ problem: problemOf(error) }) })
        )
      })

      const history = Effect.fn("Overlay.history")(function*(input: ResumeRequest) {
        const current = yield* enabled("ask")
        if (!current) return { problem: off }
        const client = yield* tide.client(current.connection)
        return yield* Effect.gen(function*() {
          const [detail, result] = yield* Effect.all([
            client.library.get({ params: { id: input.postId } }).pipe(
              Effect.catchTag("NotFound", () => Effect.succeed(null))
            ),
            client.ask.conversations({
              query: { source: "extension", account: input.account, post: input.postId, pageSize: 1 }
            })
          ], { concurrency: 2 })
          const post = detail
            ? { handle: detail.card.author?.handle ?? null, text: detail.card.post.text.slice(0, 500) }
            : null
          const latest = result.items[0]
          if (
            !latest || latest.surface !== "extension" || latest.accountId !== input.account ||
            latest.subject?._tag !== "Post" || latest.subject.postId !== input.postId
          ) return { conversationId: null, turns: [], post }
          const { messages } = yield* client.ask.thread({ params: { id: latest.id } })
          if ((yield* enabled("ask"))?.id !== current.id) return { problem: off }
          const turns: Array<Exchange> = []
          for (const { id, role, parts } of messages) {
            const text = parts.flatMap((part) =>
              part.type === "text" ? [part.text] : part.type === "error" ? [part.message] : []
            ).join("")
            if (role === "user") {
              turns.push({ id, question: text, text: "", angles: [] })
              continue
            }
            const last = turns.at(-1)
            if (last) {
              turns[turns.length - 1] = {
                ...last,
                text: last.text + text,
                angles: [...last.angles, ...parts.flatMap((part) => part.type === "angles" ? part.angles : [])]
              }
            }
          }
          return { conversationId: latest.id, turns, post }
        }).pipe(Effect.catch((error) => Effect.succeed({ problem: problemOf(error) })))
      })

      const keep = Effect.fn("Overlay.keep")(function*(input: KeepRequest) {
        const current = yield* enabled("ask")
        if (!current) return { problem: off }
        const client = yield* tide.client(current.connection)
        return yield* client.ask.keepAngle({
          params: { id: input.conversationId, angleId: input.angleId },
          payload: {
            account: input.account,
            open: false,
            ...(input.edited ? { edited: draftOfAngle(input.edited) } : {})
          }
        }).pipe(
          Effect.match({
            onSuccess: () => ({ kept: true as const }),
            onFailure: (error) => ({ problem: problemOf(error) })
          })
        )
      })

      const turn = Effect.fn("Overlay.turn")(function*(input: Turn, send: (reply: Reply) => void) {
        const current = yield* enabled("ask")
        if (!current) return send({ type: "problem", problem: off })
        yield* uploader.sync(true)
        if ((yield* enabled("ask"))?.id !== current.id) return send({ type: "problem", problem: off })
        const client = yield* tide.client(current.connection)
        yield* Effect.gen(function*() {
          const id = input.conversationId ??
            (yield* client.ask.start({
              payload: { surface: "extension", account: input.account, subject: { _tag: "Post", postId: input.postId } }
            })).id
          send({ type: "started", id })
          const response = yield* client.ask.run({
            payload: {
              threadId: id,
              runId: crypto.randomUUID(),
              messages: [{ id: crypto.randomUUID(), role: "user", content: input.message }],
              tools: [],
              context: []
            }
          })
          yield* Stream.runForEach(response.body, (event) =>
            Effect.gen(function*() {
              if (event.type === "TEXT_MESSAGE_CONTENT") send({ type: "text", delta: event.delta })
              if (event.type === "RUN_ERROR") send({ type: "problem", problem: event.message })
              if (event.type === "CUSTOM" && event.name === ANGLES_EVENT) {
                const { angles } = yield* Schema.decodeUnknownEffect(AnglesEvent)(event.value)
                send({ type: "angles", angles })
              }
            }))
          send({ type: "done" })
        }).pipe(Effect.catch((error) => Effect.sync(() => send({ type: "problem", problem: problemOf(error) }))))
      })
      return Overlay.of({ history, read, check, keep, turn })
    })
  )
}
