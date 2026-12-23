/**
 * Tests which app quick capture sends to.
 */
import { assert, it } from "@effect/vitest"
import type { HomeHandler } from "@envoyos/api/Intents"
import type { InstallationId } from "@envoyos/sdk/Identifiers"

import { defaultHandler, handlerKey } from "../../src/features/capture/model/handlers.ts"

const handler = (manifest: string, app: string): typeof HomeHandler.Type => ({
  installation: (manifest + "-installation") as InstallationId,
  app,
  manifest,
  name: manifest,
  origin: "https://" + app + ".example.com",
  handler: { id: "capture", action: "capture", title: "New note", accepts: { text: true } }
})

it("keeps the owner's choice across a reinstall under another slug, and falls back when the app is gone", () => {
  const notes = handler("com.example.notes", "notes")
  const tide = handler("com.example.tide", "tide")
  const chosen = handlerKey(handler("com.example.tide", "tide-old"))

  assert.strictEqual(defaultHandler([notes, tide], chosen), tide)
  assert.strictEqual(defaultHandler([notes], chosen), notes)
})
