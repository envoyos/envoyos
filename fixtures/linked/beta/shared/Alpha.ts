/**
 * The contract Linked Beta calls Linked Alpha through, from Alpha's own declarations. `envoyos app contract` writes
 * the same shape from a signed release; the fixtures share the source instead, so they cannot drift.
 * @stability unstable
 * @since 0.0.1
 */
import type { Contract } from "@envoyos/sdk/Contracts"
import { canonical, type Provided } from "@envoyos/sdk/Operations"
import type { Schema } from "effect"
import { createHash } from "node:crypto"

import { alpha, CreateInput, createNote, GetInput, getNote, Note } from "../../alpha/shared/Notes.ts"

// The digest Core pins on a grant: SHA-256 of the canonical job schemas and the risk.
const digest = (
  declared: { readonly job: { readonly input: Schema.Json; readonly output: Schema.Json } } & {
    readonly provided: Provided
  }
) =>
  createHash("sha256").update(canonical([declared.job.input, declared.job.output, declared.provided.risk])).digest(
    "hex"
  )

/**
 * Linked Alpha's operations, as `client` binds them.
 * @stability unstable
 * @category contracts
 * @since 0.0.1
 */
export const Alpha = {
  app: alpha,
  operations: {
    create_note: {
      v1: {
        name: "create_note",
        version: 1,
        risk: "write",
        digest: digest(createNote),
        input: CreateInput,
        output: Note
      }
    },
    get_note: {
      v1: { name: "get_note", version: 1, risk: "read", digest: digest(getNote), input: GetInput, output: Note }
    }
  }
} as const satisfies Contract
