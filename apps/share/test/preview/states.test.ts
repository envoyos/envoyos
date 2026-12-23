/**
 * Tests the recipient screens that Share reaches against the preview server.
 */
// oxlint-disable-next-line import/no-unassigned-import -- the share atoms read `location` when they load
import "./browser.ts"

import { assert, describe, it } from "@effect/vitest"
import * as Settings from "@envoyos/preview/Settings"
import * as Store from "@envoyos/preview/Store"
import { Effect } from "effect"
import { AsyncResult, Atom, type AtomRegistry } from "effect/reactivity"

import { commentAtom, itemAtom, sendTextAtom } from "../../src/features/share/atoms/access.ts"
import { redeemAtom } from "../../src/features/share/atoms/redeem.ts"
import { sendFileAtom, uploadAtom } from "../../src/features/share/atoms/upload.ts"
import { Item, ShareState, Upload } from "../../src/features/share/model/shareState.ts"
import { expire, failPreview, refuseUploads, revoke, updateDocument } from "../../src/preview/actions/share.ts"
import type { Scenario } from "../../src/preview/cast.ts"
import type { World } from "../../src/preview/world/share.ts"
import { link, open, page, render, settled, stateOf, tab, until } from "./harness.ts"

// Each test opens one tab of a scenario and reaches its screens through the served API and the panel's actions.
const inTab = <A, E>(
  scenario: Scenario,
  body: (registry: AtomRegistry.AtomRegistry) => Effect.Effect<A, E, Store.Store>
) => Effect.flatMap(page, body).pipe(Effect.scoped, Effect.provide(tab(scenario)))

const setNetwork = (mode: Settings.NetworkMode) =>
  Store.configure((settings) => Settings.setNetwork(settings, "identityShare", mode))

describe("opening a link", () => {
  it.live("shows NoKey without a fragment and asks for a passphrase with one", () =>
    inTab("file", (registry) =>
      Effect.gen(function*() {
        assert.strictEqual(stateOf(registry, "")._tag, "NoKey")
        assert.deepStrictEqual(stateOf(registry, (yield* link("notes")).fragment)._tag, "NeedsPassphrase")
      })))

  it.live("refuses a wrong passphrase, then opens with the right one", () =>
    inTab("file", (registry) =>
      Effect.gen(function*() {
        assert.strictEqual((yield* open(registry, "budget", "south-harbor"))._tag, "WrongPassphrase")

        const opened = yield* open(registry, "budget")
        assert.strictEqual(opened._tag, "Ready")
        assert.include(render(registry, opened), "Budget.csv")
      })))

  it.live("shows Checking while the host is slow, and a failed opening when it errors", () =>
    inTab("file", (registry) =>
      Effect.gen(function*() {
        const { fragment } = yield* link("notes")

        yield* setNetwork("loading")
        registry.set(redeemAtom, { fragment })
        assert.strictEqual(stateOf(registry, fragment)._tag, "Checking")

        yield* setNetwork("error")
        registry.set(redeemAtom, { fragment })
        const failed = yield* until(
          () => stateOf(registry, fragment),
          (state) => state._tag === "NeedsPassphrase" && state.attempts > 0
        )
        assert.include(render(registry, failed), "Couldn’t open this link.")
      })))

  it.live("shows each kind of item", () =>
    Effect.gen(function*() {
      const opened = (scenario: Scenario, id: string) =>
        inTab(
          scenario,
          (registry) => Effect.map(open(registry, id), (state) => state._tag === "Ready" ? state.item : state)
        )

      const file = yield* opened("file", "notes")
      assert.isTrue(file._tag === "File" && file.text?.startsWith("Release checklist"))
      const collection = yield* opened("file", "kit")
      assert.isTrue(collection._tag === "Collection" && collection.entries?.length === 3)
      const empty = yield* opened("file", "empty")
      assert.isTrue(empty._tag === "Collection" && empty.entries?.length === 0)
      const text = yield* opened("file", "meet")
      assert.deepStrictEqual(text, { _tag: "Text", content: "Meet at the north entrance at 10." })
      const document = yield* opened("document", "itinerary")
      assert.isTrue(document._tag === "Document" && document.view?.title === "Trip itinerary")
      assert.strictEqual((yield* opened("drop", "inbox"))._tag, "Drop")
      assert.strictEqual((yield* opened("drop", "note"))._tag, "Text")
    }))

  it.live("opens a view-only collection's files in a new tab, so the share page keeps its access", () =>
    inTab("file", (registry) =>
      Effect.sync(() => {
        const entries = [{ name: "Plan.pdf", href: "/storage/objects/plan/content" }]
        const shown = (actions: ReadonlyArray<"preview" | "download">) =>
          render(
            registry,
            ShareState.Ready({
              grant: { session: "session", actions, collectionId: crypto.randomUUID() },
              item: Item.Collection({ entries }),
              loading: false
            })
          )

        assert.include(shown(["preview"]), "target=\"_blank\"")
        assert.notInclude(shown(["preview", "download"]), "target=\"_blank\"")
      })))

  it.live("refuses expired and revoked links", () =>
    inTab("expired", (registry) =>
      Effect.gen(function*() {
        assert.strictEqual((yield* open(registry, "invoice"))._tag, "WrongPassphrase")
        assert.strictEqual((yield* open(registry, "contract"))._tag, "WrongPassphrase")
      })))
})

describe("the owner's changes", () => {
  it.live("fails the preview until the owner lets it load, then Retry shows it", () =>
    inTab("file", (registry) =>
      Effect.gen(function*() {
        yield* Store.act(failPreview, "notes", true)
        const failed = yield* open(registry, "notes")
        assert.strictEqual(failed._tag, "PreviewFailed")
        assert.include(render(registry, failed), "Retry preview")

        yield* Store.act(failPreview, "notes", false)
        registry.refresh(itemAtom)
        const fragment = (yield* link("notes")).fragment
        assert.strictEqual((yield* until(() => stateOf(registry, fragment), settled))._tag, "Ready")
      })))

  it.live("shows Updated when the owner edits a live document, and CommentSent after a comment", () =>
    inTab("document", (registry) =>
      Effect.gen(function*() {
        const opened = yield* open(registry, "itinerary")
        if (opened._tag !== "Ready" || opened.item._tag !== "Document") return assert.fail(opened._tag)
        const { fragment, target } = yield* link("itinerary")

        registry.set(commentAtom, { content: "Looks good.", revision: opened.item.view!.revision })
        yield* until(() => stateOf(registry, fragment, true), (state) => state._tag === "CommentSent")
        assert.strictEqual((yield* Store.read<World>()).sent[0]!.content, "Looks good.")

        yield* Store.act(updateDocument, target)
        const updated = yield* until(() => stateOf(registry, fragment), (state) => state._tag === "Updated")
        assert.include(render(registry, updated), "The owner updated the document.")
      })))

  it.live("ends access when the owner expires or revokes an open link", () =>
    Effect.gen(function*() {
      for (const action of [expire, revoke]) {
        yield* inTab("expired", (registry) =>
          Effect.gen(function*() {
            assert.strictEqual((yield* open(registry, "plan"))._tag, "Ready")

            yield* Store.act(action, "plan")
            const { fragment } = yield* link("plan")
            const ended = yield* until(() => stateOf(registry, fragment), (state) => state._tag === "Expired")
            assert.include(render(registry, ended), "Link unavailable")
          }))
      }
    }))

  it.live("shows Unverified when an access check cannot reach the host", () =>
    inTab("file", (registry) =>
      Effect.gen(function*() {
        yield* open(registry, "notes")
        yield* setNetwork("error")

        const { fragment } = yield* link("notes")
        const state = yield* until(() => stateOf(registry, fragment), (current) => current._tag === "Unverified")
        assert.include(render(registry, state), "Retry access check")
      })))
})

describe("uploads", () => {
  // Five bytes go in five one-byte parts, three at a time, so a pause lands between parts.
  const draft = () => new File(["Draft"], "draft.txt", { type: "text/plain" })

  it.live("sends a note to the owner", () =>
    inTab("drop", (registry) =>
      Effect.gen(function*() {
        yield* open(registry, "note")
        registry.set(sendTextAtom, "See you Friday.")
        yield* until(() => stateOf(registry, ""), () => AsyncResult.isSuccess(registry.get(sendTextAtom)))

        assert.deepStrictEqual((yield* Store.read<World>()).sent.map((entry) => entry.content), ["See you Friday."])
      })))

  it.live("accepts a blank note and refuses one with a NUL, as Core does", () =>
    inTab("drop", (registry) =>
      Effect.gen(function*() {
        yield* open(registry, "note")
        registry.set(sendTextAtom, "   ")
        yield* until(
          () => stateOf(registry, ""),
          () => !AsyncResult.isInitial(registry.get(sendTextAtom)) && !registry.get(sendTextAtom).waiting
        )
        assert.isTrue(AsyncResult.isSuccess(registry.get(sendTextAtom)))

        registry.set(sendTextAtom, "a\0b")
        yield* until(() => stateOf(registry, ""), () => AsyncResult.isFailure(registry.get(sendTextAtom)))
        assert.deepStrictEqual((yield* Store.read<World>()).sent.map((entry) => entry.content), ["   "])
      })))

  it.live(
    "pauses an upload and resumes it from the parts the server kept",
    () =>
      inTab("drop", (registry) =>
        Effect.gen(function*() {
          yield* open(registry, "inbox")
          const { fragment } = yield* link("inbox")
          const file = draft()

          registry.set(sendFileAtom, file)
          yield* until(
            () => stateOf(registry, fragment),
            (state) => state._tag === "Uploading" && state.progress.transferred > 0
          )
          const upload = registry.get(uploadAtom)
          if (upload._tag === "Running") registry.set(uploadAtom, Upload.Paused({ progress: upload.progress }))
          registry.set(sendFileAtom, Atom.Interrupt)
          assert.strictEqual(stateOf(registry, fragment)._tag, "UploadPaused")

          const kept = (yield* Store.read<World>()).uploads[0]!.received.length
          assert.isAbove(kept, 0)

          registry.set(sendFileAtom, file)
          const sent = yield* until(() => stateOf(registry, fragment), (state) => state._tag === "Uploaded")
          assert.include(render(registry, sent), "File sent.")

          const world = yield* Store.read<World>()
          assert.strictEqual(world.uploads.length, 1)
          assert.strictEqual(world.uploads[0]!.state, "completed")
          assert.deepStrictEqual(world.sent.map((entry) => entry.content), ["draft.txt"])
        }))
  )

  it.live(
    "shows the scan limit when the scanner refuses the file",
    () =>
      inTab("drop", (registry) =>
        Effect.gen(function*() {
          yield* Store.act(refuseUploads, "inbox", true)
          yield* open(registry, "inbox")
          const { fragment } = yield* link("inbox")

          registry.set(sendFileAtom, draft())
          yield* until(() => stateOf(registry, fragment), (state) => state._tag === "Uploading")
          yield* until(() => stateOf(registry, fragment), (state) => state._tag === "Ready")
          assert.deepStrictEqual(
            registry.get(uploadAtom),
            Upload.Idle({
              notice: "This file is larger than the 16 MB scan limit.",
              discard: true,
              resume: false,
              cleared: false
            })
          )
        }))
  )
})
