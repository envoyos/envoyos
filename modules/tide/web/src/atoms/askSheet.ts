// The Ask sheet is mounted once, by the shell's route; any feature opens it through this atom, so none imports `ask`.
import type { Subject } from "@envoyos/tide-domain/ask/Conversation"
import type { AccountId, ConversationId } from "@envoyos/tide-domain/Ids"
import * as Atom from "effect/reactivity/Atom"

/**
 * What the sheet opens on: a new conversation (about a subject, for an account, with its own first prompts by label
 * and what it is for), or a past one.
 */
export type AskOpening =
  | {
    readonly _tag: "New"
    readonly subject?: Subject
    readonly account?: AccountId
    /** The chips offered before anything is said, each label with the message it sends. */
    readonly starters?: Readonly<Record<string, string>>
    /** Repurposing a post: what is kept from it links back to the post. */
    readonly intent?: "repurpose"
  }
  | { readonly _tag: "Past"; readonly id: ConversationId }

/** The sheet's opening; `null` while it is closed. A fresh object each time opens it afresh. */
export const askSheetAtom = Atom.make<AskOpening | null>(null).pipe(Atom.keepAlive)
