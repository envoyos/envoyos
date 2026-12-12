import { Context } from "effect"
import { randomUUID } from "node:crypto"

export const RequestId = Context.Reference<string>("@envoyos/server/RequestId", { defaultValue: () => randomUUID() })
