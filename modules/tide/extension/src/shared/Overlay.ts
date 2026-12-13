import type { DraftNote } from "@envoyos/tide-domain/api/AskApi"
import type { Angle } from "@envoyos/tide-domain/ask/Angles"
import type { AccountId, ConversationId, XPostId } from "@envoyos/tide-domain/Ids"
import type { OverlayAccount, OverlayPerson, OverlayPost } from "@envoyos/tide-domain/overlay/Overlay"

export interface OverlayRead {
  readonly type: "overlayRead"
  readonly postIds: ReadonlyArray<XPostId>
  readonly handles: ReadonlyArray<string>
}

// Chrome serializes messages as JSON, so send only the fields the view needs and dates in milliseconds.
export interface View {
  readonly accounts: ReadonlyArray<OverlayAccount>
  readonly viewer: AccountId | null
  readonly posts: ReadonlyArray<
    Pick<OverlayPost, "postId" | "posted"> & {
      readonly open: Pick<NonNullable<OverlayPost["open"]>, "angle" | "accountId"> | null
    }
  >
  readonly people: ReadonlyArray<
    Pick<OverlayPerson, "circle" | "reply" | "handle"> & {
      readonly since: number | null
    }
  >
}

export interface CheckRequest {
  readonly type: "askCheck"
  readonly text: string
  readonly account: AccountId
}

export interface KeepRequest {
  readonly type: "keepAngle"
  readonly conversationId: ConversationId
  readonly account: AccountId
  readonly angleId: string
  readonly edited: Angle | null
}

export type CheckAnswer = { readonly notes: ReadonlyArray<DraftNote> } | { readonly problem: string }
export type KeepAnswer = { readonly kept: true } | { readonly problem: string }

export interface Turn {
  readonly account: AccountId
  readonly conversationId: ConversationId | null
  readonly postId: XPostId
  readonly message: string
}

export type Reply =
  | { readonly type: "started"; readonly id: ConversationId }
  | { readonly type: "text"; readonly delta: string }
  | { readonly type: "angles"; readonly angles: ReadonlyArray<Angle> }
  | { readonly type: "problem"; readonly problem: string }
  | { readonly type: "done" }

export interface Exchange {
  readonly question: string
  readonly text: string
  readonly angles: ReadonlyArray<Angle>
  readonly id: string
}

export interface ResumeRequest {
  readonly type: "askHistory"
  readonly account: AccountId
  readonly postId: XPostId
}

export type ResumeAnswer = {
  readonly conversationId: ConversationId | null
  readonly turns: ReadonlyArray<Exchange>
  readonly post: { readonly handle: string | null; readonly text: string } | null
} | { readonly problem: string }
