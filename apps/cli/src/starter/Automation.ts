/**
 * Notes cleanup runs only after a soft delete commits.
 * @stability unstable
 * @since 0.0.1
 */
import { make } from "@envoyos/sdk/Jobs"
import { Schema } from "effect"

/** @internal */
export const automationManifest = {
  jobs: [make({
    name: "note.cleanup",
    version: 1,
    timeout: 60000,
    attempts: 3,
    concurrency: 1,
    input: Schema.Struct({ id: Schema.String, workspace: Schema.String }),
    output: Schema.Struct({ id: Schema.String }),
    capabilities: ["notes.write"]
  })]
}

/** @internal */
export const automationFiles = {
  "server/Automation.ts": `import { dispatchOutbox, run } from "@envoyos/runtime/Worker"
import { Effect, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { application } from "../app.ts"

export const intent = (installation:string, owner:string, revision:number, id:string, workspace:string) => ({
  installation, owner, revision, request:{job:"note.cleanup",version:1,key:id,input:{id,workspace}}
})

export const cleanup = Effect.fn("Notes.cleanup")(function*(id:string,workspace:string) {
  const sql = yield* SqlClient.SqlClient
  yield* sql\`DELETE FROM notes WHERE workspace=\${workspace} AND id=\${id} AND trashed\`
})

const work = run(application, {
  "note.cleanup": assignment => Effect.gen(function*(){
    const {id,workspace} = yield* Schema.decodeUnknownEffect(Schema.Struct({id:Schema.String.check(Schema.isUUID()),workspace:Schema.String}))(assignment.input)
    yield* cleanup(id,workspace)
    return {id}
  })
})

export const worker = Effect.raceFirst(work,dispatchOutbox(application))
`
}
