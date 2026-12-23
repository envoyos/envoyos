/**
 * Share sessions: resolving a viewer's session and checking, reading or adding to the share behind it.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { CurrentTransaction } from "@envoyos/database/Database"
import { audit, RequestContext } from "@envoyos/identity/Contract"
import { type ShareAccess, ShareCheck, ShareRequest } from "@envoyos/protocol/Sharing"
import { Conflict, Forbidden, Invalid, Malformed, QuotaExceeded, Unauthorized } from "@envoyos/sdk/Errors"
import { and, eq, gt, isNull } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { shares, shareSessions, shareUploads } from "../Schema.ts"
import { active, decodeDocument, decodeFile, resource, sessionIdle, type Share, type Transact } from "./Resolution.ts"

const session = Schema.String.check(Schema.isBetweenLength(32, 128))
const accessInput = Schema.Struct({ session, ...ShareRequest.fields })
const checkInput = Schema.Struct({ session, ...ShareCheck.fields })

/**
 * Resolves the viewer's session and checks that its share still permits access. An unknown or expired session, or
 * a share that no longer grants access, fails with `Unauthorized`: the share session is the caller's credential.
 *
 * Each use slides the session to 15 minutes from now, never past its deadline or the share's expiry. It writes only
 * when that moves the expiry by more than a minute, so a burst of requests costs one update. It returns the share with
 * the session's new `sessionExpiresAt`.
 *
 * @stability unstable
 * @category validation
 * @since 0.0.1
 */
export const sessionShare = Effect.fnUntraced(function*(token: string) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  const [session] = yield* tx.select().from(shareSessions)
    .where(and(eq(shareSessions.digest, sha256Base64Url(token)), gt(shareSessions.expiresAt, now)))
  if (!session) return yield* new Unauthorized()

  const row = yield* active(session.shareId)
  if (!row) return yield* new Unauthorized()

  const slid = Math.min(now + sessionIdle, session.deadline, row.expiresAt)
  const moved = slid - session.expiresAt > 60_000
  if (moved) yield* tx.update(shareSessions).set({ expiresAt: slid }).where(eq(shareSessions.digest, session.digest))

  return { ...row, sessionExpiresAt: Math.min(moved ? slid : session.expiresAt, row.expiresAt) }
})

// Reads the session's share and its content. A document read runs after the transaction commits.
const opened = <E = never, R = never>(
  transact: Transact<E, R>,
  session: string,
  admit: (row: Share) => boolean
) =>
  Effect.flatMap(
    transact((resolve) =>
      Effect.gen(function*() {
        const row = yield* sessionShare(session)
        if (!admit(row)) return yield* new Forbidden()

        return { row, read: yield* resource(row, resolve) }
      })
    ),
    ({ row, read }) => Effect.map(read, (content) => ({ row, content }))
  )

// A link takes 10 texts in its life, and 50 comments on each revision of a document, so a recipient cannot flood
// the owner while a revised document can still be discussed.
const textLimit = 10
const commentLimit = 50

const check = Effect.fnUntraced(function*<E = never, R = never>(transact: Transact<E, R>, session: string) {
  const { row, content } = yield* opened(transact, session, () => true)
  if (content === undefined) return yield* new Forbidden()

  const valid = { valid: true as const, expiresAt: row.sessionExpiresAt }
  if (row.resourceType === "file" && row.live) {
    return { ...valid, file: yield* decodeFile(content).pipe(Effect.mapError(() => new Malformed())) }
  }
  if (row.resourceType !== "document") return valid

  const view = yield* decodeDocument(content).pipe(Effect.mapError(() => new Malformed()))
  return { ...valid, revision: view.revision }
})

const act = Effect.fnUntraced(
  function*<E = never, R = never>(transact: Transact<E, R>, input: typeof accessInput.Type) {
    const { row, content } = yield* opened(
      transact,
      input.session,
      (row) => row.actions.includes(input.action) && (row.resourceType === "text" || row.resourceType === "document")
    )
    if (content === undefined) return yield* new Forbidden()

    const viewed = input.action === "preview" || input.action === "download"

    if (row.resourceType === "document") {
      const view = yield* decodeDocument(content).pipe(Effect.mapError(() => new Malformed()))
      if (viewed) return yield* transact(() => Effect.as(audit("share." + input.action, row.id), view))
      if (input.action !== "comment") return yield* new Forbidden()
      if (view.revision !== input.revision) return yield* new Conflict()
    } else if (input.action !== "upload") {
      if (viewed) yield* transact(() => audit("share." + input.action, row.id))
      return { content }
    }
    if (!input.content || (input.action === "comment" && !input.content.trim()) || input.content.includes("\0")) {
      return yield* new Invalid({ field: "content" })
    }
    const text = input.content

    return yield* transact(() =>
      Effect.gen(function*() {
        const tx = yield* CurrentTransaction
        const { now } = yield* RequestContext
        // The lock keeps parallel uploads under the limit and refuses a share revoked since it was read.
        const [current] = yield* tx.select({ id: shares.id }).from(shares)
          .where(and(eq(shares.id, row.id), isNull(shares.revokedAt), gt(shares.expiresAt, now))).for("update")
        if (!current) return yield* new Unauthorized()

        const comment = input.action === "comment" ? input.revision : undefined
        const count = yield* tx.$count(
          shareUploads,
          and(
            eq(shareUploads.shareId, row.id),
            comment === undefined ? isNull(shareUploads.revision) : eq(shareUploads.revision, comment)
          )
        )
        if (count >= (comment === undefined ? textLimit : commentLimit)) return yield* new QuotaExceeded()

        const id = randomUUID()
        yield* tx.insert(shareUploads).values({
          id,
          shareId: row.id,
          content: text,
          revision: input.action === "comment" ? input.revision : null
        })
        yield* audit("share." + input.action, row.id)
        return { id, uploaded: true as const }
      })
    )
  }
)

const access = Effect.fnUntraced(function*<E = never, R = never>(transact: Transact<E, R>, input: unknown) {
  if (Schema.is(checkInput)(input)) return yield* check(transact, input.session)
  if (!Schema.is(accessInput)(input)) return yield* new Invalid()

  return yield* act(transact, input)
})

/**
 * Checks, reads or adds to the share behind the share session `token`. A session that no longer resolves fails with
 * `Unauthorized`, a share that refuses the action or whose source is gone with `Forbidden`, and a link that takes no
 * more texts, or no more comments on this revision, with `QuotaExceeded`. A document is read
 * from its app between two short transactions, so viewers of one share never wait on each other.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const accessShare = <E = never, R = never>(
  transact: Transact<E, R>,
  token: string,
  input: typeof ShareAccess.Type
) => access(transact, { ...input, session: token })
