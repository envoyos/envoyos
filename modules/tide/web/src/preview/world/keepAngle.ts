// Keeping one of Ask's angles in the preview: a suggestion from Ask, kept, so it shows on Home.
import type { AccountId, ConversationId, XPostId } from "@envoyos/tide-domain/Ids"
import type { Origin } from "@envoyos/tide-domain/Origin"
import type { Draft } from "@envoyos/tide-domain/suggestions/Draft"
import { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import { defineAction } from "../store.ts"
import { ASK_MODEL } from "./asks.ts"
import { createSuggestion, moveSuggestion, type NewSuggestion } from "./moves.ts"

/** What keeping an angle needs, as JSON: who keeps it, about what, and the owner's version if edited. */
export interface KeptAngleInput {
  readonly account: AccountId
  readonly conversationId: ConversationId
  readonly draft: Draft
  readonly edited: Draft | null
  readonly why: string
  readonly targetPostId: XPostId | null
  /** The post a repurposing conversation is about: what is kept links back to it. Older saved actions lack it. */
  readonly repurposes?: XPostId | null
}

/** Keeps an angle (`input` as JSON): a suggestion from Ask, kept, with the owner's version when edited. */
export const keepAngle = defineAction("keepAngle", (world, json) => {
  const input = JSON.parse(String(json)) as KeptAngleInput
  const by: Origin = { kind: "ask", conversationId: input.conversationId, model: ASK_MODEL }
  const made: NewSuggestion = {
    account: input.account,
    kind: input.draft.kind,
    draft: input.draft,
    why: input.why,
    by,
    ...(input.targetPostId === null ? {} : { targetPostId: input.targetPostId })
  }
  const created = createSuggestion.def.apply(world, JSON.stringify(made)) ?? []
  const record = world.suggestions[0]!
  const id = record.suggestion.id
  const kept = moveSuggestion.def.apply(world, id, JSON.stringify({ _tag: "keep" })) ?? []
  const edited = input.edited === null ?
    [] :
    moveSuggestion.def.apply(world, id, JSON.stringify({ _tag: "edit", draft: input.edited })) ?? []
  const index = world.suggestions.findIndex((each) => each.suggestion.id === id)
  const now = world.suggestions[index]!
  world.suggestions[index] = {
    ...now,
    suggestion: new Suggestion({
      ...now.suggestion,
      conversationId: input.conversationId,
      ...(input.repurposes === undefined || input.repurposes === null ?
        {} :
        { links: [{ type: "repurposes" as const, id: input.repurposes }] })
    })
  }
  return [...created, ...kept, ...edited]
})
