/**
 * The Notes API, its schema and the contract the browser shares, one template module per generated file.
 * @stability unstable
 * @since 0.0.1
 */
import { api, apiTest } from "./server/Api.ts"
import { failures } from "./server/Failures.ts"
import { main, migrate } from "./server/Main.ts"
import { migrations } from "./server/Migrations.ts"
import { notes } from "./server/Notes.ts"
import { sharing } from "./server/Sharing.ts"
import { workspace } from "./server/Workspace.ts"

/**
 * The generated server, shared contract and API test files. With `jobs`, Notes enqueues its cleanup job.
 * @internal
 */
export const serverFiles = (jobs: boolean) => ({
  "server/Main.ts": main(jobs),
  "server/Migrate.ts": migrate,
  "server/Migrations.ts": migrations(jobs),
  "server/Failures.ts": failures,
  "server/Notes.ts": notes(jobs),
  "server/Sharing.ts": sharing(jobs),
  "server/Workspace.ts": workspace,
  "shared/Api.ts": api,
  "test/Api.test.ts": apiTest
})
