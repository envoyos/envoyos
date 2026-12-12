// What the page sends the background: a capture record before it is stamped with when, as whom and by which build (the
// background adds `capturedAt`, `viewerId`, `viewerHandle`, `extensionVersion` and `recordVersion`).
import type { BrowsingRecord, ResponseRecord, UnknownOperationRecord } from "@envoyos/tide-domain/capture/Capture"

type Stamped = "capturedAt" | "viewerId" | "viewerHandle" | "extensionVersion" | "recordVersion"

type Unstamped<A> = A extends unknown ? Omit<A, Stamped> : never

/** A record as the page captured it. */
export type PageRecord = Unstamped<ResponseRecord | BrowsingRecord | UnknownOperationRecord>

/** A response as the page captured it. */
export type PageResponse = Unstamped<ResponseRecord>

/** A report of a request tide doesn't read, as the page made it. */
export type PageUnknown = Unstamped<UnknownOperationRecord>
