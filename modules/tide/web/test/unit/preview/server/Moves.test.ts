import { assert, describe, layer } from "@effect/vitest"
import { Conflict } from "@envoyos/tide-domain/Errors"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { makeUnsure } from "../../../../src/preview/world/session.ts"
import { arriveSuggestion, publishNext } from "../../../../src/preview/world/toggles.ts"
import { PreviewApi } from "../../../utils/PreviewApi.ts"

// What the app's moves do to the world, read back through the typed client: the lifecycle the server keeps, the
// refusals the panel turns on, and a suggestion arriving. Each test adds its own account to New person's world and
// moves only that account's suggestions.
layer(PreviewApi.layer("newPerson"))("the mock API's suggestion moves", (it) => {
  const accountNamed = (handle: string) =>
    Effect.gen(function*() {
      const { client } = yield* PreviewApi
      return yield* client.accounts.create({
        payload: { handle, colour: "#6461e8" }
      })
    })
  const postOf = (account: AccountId) => (text: string) =>
    Effect.gen(function*() {
      const { client } = yield* PreviewApi
      const created = yield* client.suggestions.create({
        payload: { account, kind: "post", draft: { kind: "post", text } }
      })
      return created.suggestion
    })

  describe("POST /suggestions/:id/keep", () => {
    it.effect("keeps a proposed suggestion and keeps the move in its history", () =>
      Effect.gen(function*() {
        const { client } = yield* PreviewApi
        const account = yield* accountNamed("keeping")
        const proposed = yield* postOf(account.id)("Shipped the CSV import.")
        yield* client.suggestions.keep({ params: { id: proposed.id } })
        const detail = yield* client.suggestions.get({ params: { id: proposed.id } })
        assert.deepStrictEqual(
          [detail.suggestion.status, detail.events.map((event) => event.data.kind)],
          ["kept", ["created", "kept"]]
        )
      }))
  })

  describe("POST /suggestions/:id/schedule", () => {
    it.effect("schedules a suggestion still proposed", () =>
      Effect.gen(function*() {
        const { client } = yield* PreviewApi
        const account = yield* accountNamed("scheduling")
        const proposed = yield* postOf(account.id)("Pricing is a feature.")
        const at = DateTime.makeUnsafe(Date.now() + 86_400_000)
        const scheduled = yield* client.suggestions.schedule({ params: { id: proposed.id }, payload: { at } })
        assert.deepStrictEqual([scheduled.suggestion.status, scheduled.suggestion.scheduledAt], ["scheduled", at])
      }))

    it.effect("warns when the time is within 90 minutes of another scheduled post", () =>
      Effect.gen(function*() {
        const { client } = yield* PreviewApi
        const account = yield* accountNamed("crowded")
        const [first, second] = yield* Effect.forEach(["One post.", "Another post."], postOf(account.id))
        const at = DateTime.makeUnsafe(Date.now() + 86_400_000)
        yield* client.suggestions.schedule({ params: { id: first!.id }, payload: { at } })
        const scheduled = yield* client.suggestions.schedule({
          params: { id: second!.id },
          payload: { at: DateTime.add(at, { minutes: 30 }) }
        })
        assert.deepStrictEqual(
          [scheduled.suggestion.status, scheduled.warnings.some((warning) => warning.rule === "tooClose")],
          ["scheduled", true]
        )
      }))
  })

  describe("PATCH /suggestions/:id", () => {
    it.effect("keeps the person's thread beside the author's, still proposed", () =>
      Effect.gen(function*() {
        const { client, store } = yield* PreviewApi
        const account = yield* accountNamed("editing")
        store.act(arriveSuggestion(account.id, "thread", Date.now()))
        const { items: [thread] } = yield* client.suggestions.list({ query: { account: account.id } })
        const mine = { kind: "thread" as const, parts: [{ text: "My first post." }, { text: "My second post." }] }
        const edited = yield* client.suggestions.edit({ params: { id: thread!.id }, payload: { draft: mine } })
        assert.deepStrictEqual([edited.status, edited.draft, edited.yourDraft], ["proposed", thread!.draft, mine])
      }))
  })

  describe("POST /suggestions/:id/note", () => {
    it.effect("keeps the note, then removes it", () =>
      Effect.gen(function*() {
        const { client } = yield* PreviewApi
        const account = yield* accountNamed("noting")
        const proposed = yield* postOf(account.id)("Docs are a product.")
        const noted = yield* client.suggestions.note({ params: { id: proposed.id }, payload: { text: "Shorter." } })
        const cleared = yield* client.suggestions.note({ params: { id: proposed.id }, payload: { text: null } })
        assert.deepStrictEqual([noted.lastNote, cleared.lastNote, cleared.status], ["Shorter.", null, "proposed"])
      }))
  })

  describe("POST /suggestions/:id/posted/confirm", () => {
    it.effect("a confirmed match closes the suggestion as posted", () =>
      Effect.gen(function*() {
        const preview = yield* PreviewApi
        const account = yield* accountNamed("confirming")
        const proposed = yield* postOf(account.id)("Typed errors are the docs nobody skips.")
        preview.store.act(makeUnsure(Date.now()))
        const { suggestion } = yield* preview.client.suggestions.get({ params: { id: proposed.id } })
        const candidate = suggestion.match?.candidates?.[0]?.postId
        const confirmed = yield* preview.client.suggestions.confirmPost({
          params: { id: proposed.id },
          payload: { postId: candidate! }
        })
        assert.deepStrictEqual(
          [suggestion.match?.confidence, confirmed.status, confirmed.postedPostId],
          ["unsure", "posted", candidate]
        )
      }))
  })

  describe("POST /suggestions/:id/skip and /restore", () => {
    it.effect("a skipped suggestion restored is proposed again", () =>
      Effect.gen(function*() {
        const { client } = yield* PreviewApi
        const account = yield* accountNamed("restoring")
        const proposed = yield* postOf(account.id)("Ship it on a Friday.")
        const skipped = yield* client.suggestions.skip({
          params: { id: proposed.id },
          payload: { reasons: ["notNow"] }
        })
        const restored = yield* client.suggestions.restore({ params: { id: proposed.id } })
        assert.deepStrictEqual([skipped.status, restored.status], ["skipped", "proposed"])
      }))
  })

  describe("GET /suggestions/feedback", () => {
    it.effect("lists an agent's suggestion skipped with reasons and words", () =>
      Effect.gen(function*() {
        const { client, store } = yield* PreviewApi
        const account = yield* accountNamed("skipping")
        store.act(arriveSuggestion(account.id, "post", Date.now()))
        const { items: [post] } = yield* client.suggestions.list({ query: { account: account.id } })
        yield* client.suggestions.skip({
          params: { id: post!.id },
          payload: { reasons: ["notMyVoice", "wrongTopic"], note: "Too salesy." }
        })
        const feedback = yield* client.suggestions.feedback({ query: { account: account.id } })
        assert.deepStrictEqual(
          feedback.skips.map((skip) => [skip.id, skip.reasons, skip.note]),
          [[post!.id, ["notMyVoice", "wrongTopic"], "Too salesy."]]
        )
      }))
  })

  describe("POST /suggestions", () => {
    it.effect("a second open reply to one post on one account: a conflict naming the first", () =>
      Effect.gen(function*() {
        const { client, store } = yield* PreviewApi
        const account = yield* accountNamed("replying")
        // A post of the account's own goes out, so there is a post in the world to reply to.
        const post = yield* postOf(account.id)("Going out now.")
        const at = DateTime.makeUnsafe(Date.now() + 60_000)
        yield* client.suggestions.schedule({ params: { id: post.id }, payload: { at } })
        store.act(publishNext(Date.now()))
        const { suggestion: { postedPostId } } = yield* client.suggestions.get({ params: { id: post.id } })
        const reply = {
          account: account.id,
          kind: "reply" as const,
          draft: { kind: "reply" as const, angle: "Add the numbers." },
          targetPostId: postedPostId!
        }
        const first = yield* client.suggestions.create({ payload: reply })
        const refused = yield* Effect.flip(client.suggestions.create({ payload: reply }))
        assert.deepStrictEqual(refused, new Conflict({ reason: "openTarget", existingId: first.suggestion.id }))
      }))
  })

  describe("refused moves", () => {
    it.effect("a skip fails with a conflict and leaves the suggestion as it was", () =>
      Effect.gen(function*() {
        const { client, store } = yield* PreviewApi
        const account = yield* accountNamed("refusing")
        const proposed = yield* postOf(account.id)("Nobody reads changelogs.")
        store.set("refuseMoves", true)
        const refused = yield* Effect.flip(
          client.suggestions.skip({ params: { id: proposed.id }, payload: { reasons: ["notMyVoice"] } })
        ).pipe(Effect.ensuring(Effect.sync(() => store.set("refuseMoves", false))))
        const detail = yield* client.suggestions.get({ params: { id: proposed.id } })
        assert.deepStrictEqual([refused._tag, detail.suggestion.status], ["Conflict", "proposed"])
      }))
  })

  describe("a suggestion arriving", () => {
    it.effect("shows first in its account's list, proposed", () =>
      Effect.gen(function*() {
        const { client, store } = yield* PreviewApi
        const account = yield* accountNamed("arriving")
        store.act(arriveSuggestion(account.id, "thread", Date.now()))
        const { items: [newest] } = yield* client.suggestions.list({ query: { account: account.id } })
        assert.deepStrictEqual([newest!.kind, newest!.status], ["thread", "proposed"])
      }))
  })
})
