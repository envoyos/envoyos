// The messages between the extension's parts: the relay hands the background what a tab captured; the popup and the
// options page ask for the status, an upload, to pair with a code, and to clear what is kept here.
import type { PageRecord } from "../capture/PageRecord.ts"
import type {
  CheckAnswer,
  CheckRequest,
  KeepAnswer,
  KeepRequest,
  OverlayRead,
  ResumeAnswer,
  ResumeRequest,
  View
} from "./Overlay.ts"
import type { PairOutcome, Status } from "./Status.ts"

/** Records a tab captured, with the handle of the X account signed in when the page showed it. */
export interface Captured {
  readonly type: "captured"
  readonly records: ReadonlyArray<PageRecord>
  readonly viewerHandle: string | undefined
}

/** Asks the background for the status the popup shows. */
export interface StatusRequest {
  readonly type: "status"
}

/** Asks the background to upload what is queued now, and to check the token again. */
export interface SyncRequest {
  readonly type: "sync"
}

/** Pairs with tide at `serverUrl` with the code from its Settings, Devices; the token it gives is kept. */
export interface PairRequest {
  readonly type: "pair"
  readonly serverUrl: string
  /** As typed: any case, with or without the dash. */
  readonly code: string
}

/** Removes every capture kept on this computer. */
export interface ClearRequest {
  readonly type: "clear"
}

export type Message =
  | Captured
  | StatusRequest
  | SyncRequest
  | PairRequest
  | ClearRequest
  | OverlayRead
  | ResumeRequest
  | CheckRequest
  | KeepRequest

/** What the background answers each message with. */
export interface Answers {
  readonly askHistory: ResumeAnswer
  readonly overlayRead: View | null
  readonly askCheck: CheckAnswer
  readonly keepAngle: KeepAnswer
  readonly captured: null
  readonly status: Status
  readonly sync: Status
  readonly pair: PairOutcome
  readonly clear: Status
}

/** Sends `message` to the background and returns its answer. */
export const ask = async <M extends Message>(message: M): Promise<Answers[M["type"]]> =>
  chrome.runtime.sendMessage(message)
