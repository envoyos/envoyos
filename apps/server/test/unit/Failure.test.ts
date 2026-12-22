/**
 * Tests the mapping from domain errors to HTTP failures and the defect fallback.
 */
import { assert, it } from "@effect/vitest"
import { AIError } from "@envoyos/ai/Errors"
import { InstallationConflict, QuotaConflict } from "@envoyos/applications/Conflicts"
import { Conflict as RegistryConflict } from "@envoyos/applications/Registry"
import { EventError } from "@envoyos/events/Events"
import { IntegrationError } from "@envoyos/integrations/Authority"
import { ProviderError } from "@envoyos/integrations/providers/Contract"
import { WebhookError } from "@envoyos/integrations/webhooks/Endpoints"
import { RecoveryError } from "@envoyos/recovery/RecoveryPoint"
import { Missing, Unauthorized } from "@envoyos/sdk/Errors"
import { SearchError } from "@envoyos/search/Providers"
import { SettingsError } from "@envoyos/settings/Settings"
import { UploadError } from "@envoyos/storage/Contract"
import { MigrationError } from "@envoyos/storage/maintenance/Migration"
import { JobError } from "@envoyos/workflows/Jobs"
import { ScheduleError } from "@envoyos/workflows/scheduling/Recurrence"
import { Cause, Effect, Exit } from "effect"

import * as AIFailure from "../../src/modules/ai/Failure.ts"
import * as IntegrationsFailure from "../../src/modules/integrations/Failure.ts"
import * as RecoveryFailure from "../../src/modules/recovery/Failure.ts"
import * as StorageFailure from "../../src/modules/storage/Failure.ts"
import * as SystemFailure from "../../src/modules/system/Failure.ts"
import * as WebhooksFailure from "../../src/modules/webhooks/Failure.ts"
import * as WorkflowsFailure from "../../src/modules/workflows/Failure.ts"
import * as WorkspaceFailure from "../../src/modules/workspace/Failure.ts"
import * as Failure from "../../src/platform/http/Failure.ts"

const map = (error: unknown) =>
  Failure.passthrough(error) ?? WorkflowsFailure.job(error) ?? SystemFailure.registry(error) ??
    StorageFailure.upload(error) ??
    IntegrationsFailure.integration(error) ?? AIFailure.ai(error) ?? WorkspaceFailure.settings(error) ??
    WorkspaceFailure.search(error) ??
    WebhooksFailure.webhook(error) ?? RecoveryFailure.recovery(error)

// `undefined` means the failure dies and Ingress answers 503 after reporting it.
const cases: ReadonlyArray<readonly [unknown, string | undefined]> = [
  [new Unauthorized(), "Unauthorized"],
  [new Missing(), "Missing"],
  [new JobError({ reason: "Invalid" }), "Invalid"],
  [new JobError({ reason: "Denied" }), "Forbidden"],
  [new JobError({ reason: "Missing" }), "Missing"],
  [new JobError({ reason: "Busy" }), "Unavailable"],
  [new JobError({ reason: "Conflict" }), "Conflict"],
  [new JobError({ reason: "Expired" }), "Conflict"],
  [new EventError({ reason: "Invalid" }), "Invalid"],
  [new EventError({ reason: "Missing" }), "Missing"],
  [new EventError({ reason: "Conflict" }), "Conflict"],
  [new ScheduleError({ reason: "Invalid" }), "Invalid"],
  [new ScheduleError({ reason: "Missing" }), "Missing"],
  [new ScheduleError({ reason: "Conflict" }), "Conflict"],
  [new RegistryConflict(), "Conflict"],
  [new MigrationError({ reason: "Conflict" }), "Conflict"],
  [new MigrationError({ reason: "Expired" }), "Conflict"],
  [new MigrationError({ reason: "InvalidLocation" }), "Invalid"],
  [new MigrationError({ reason: "Integrity" }), undefined],
  [new UploadError({ reason: "Invalid" }), "Invalid"],
  [new UploadError({ reason: "QuotaExceeded" }), "QuotaExceeded"],
  [new UploadError({ reason: "Unscannable" }), "PayloadTooLarge"],
  [new UploadError({ reason: "Conflict" }), "Conflict"],
  [new UploadError({ reason: "Incomplete" }), "UploadRejected"],
  [new UploadError({ reason: "Integrity" }), "UploadRejected"],
  [new UploadError({ reason: "Rejected" }), "UploadRejected"],
  [new IntegrationError({ reason: "Invalid" }), "Invalid"],
  [new IntegrationError({ reason: "Missing" }), "Missing"],
  [new IntegrationError({ reason: "Conflict" }), "Conflict"],
  [new IntegrationError({ reason: "IdentityChanged" }), "Conflict"],
  [new IntegrationError({ reason: "Denied" }), "Forbidden"],
  [new IntegrationError({ reason: "Reauthorize" }), "Reauthorize"],
  [new IntegrationError({ reason: "UnsupportedScope" }), "Reauthorize"],
  [new IntegrationError({ reason: "Limited" }), "RateLimited"],
  [new IntegrationError({ reason: "Unavailable" }), "Unavailable"],
  [new IntegrationError({ reason: "Unknown" }), undefined],
  [new ProviderError({ reason: "Invalid" }), "Invalid"],
  [new ProviderError({ reason: "Denied" }), "Forbidden"],
  [new ProviderError({ reason: "Unauthorized" }), "Reauthorize"],
  [new ProviderError({ reason: "Missing" }), "Missing"],
  [new ProviderError({ reason: "Limited" }), "RateLimited"],
  [new ProviderError({ reason: "Temporary" }), "Unavailable"],
  [new ProviderError({ reason: "Rejected" }), "Malformed"],
  [new ProviderError({ reason: "Unknown" }), undefined],
  [new AIError({ reason: "Invalid" }), "Invalid"],
  [new AIError({ reason: "Denied" }), "Forbidden"],
  [new AIError({ reason: "Budget" }), "Budget"],
  [new AIError({ reason: "Unpriced" }), "Budget"],
  [new AIError({ reason: "Malformed" }), "Malformed"],
  [new AIError({ reason: "Limited" }), "RateLimited"],
  [new AIError({ reason: "Conflict" }), "Conflict"],
  [new AIError({ reason: "Unavailable" }), "Unavailable"],
  [new AIError({ reason: "Interrupted" }), "Unavailable"],
  [new AIError({ reason: "Unknown" }), undefined],
  [new SettingsError({ reason: "Invalid" }), "Invalid"],
  [new SettingsError({ reason: "Conflict" }), "Conflict"],
  [new SettingsError({ reason: "Corrupt" }), undefined],
  [new QuotaConflict(), "Conflict"],
  [new InstallationConflict(), "Conflict"],
  [new SearchError({ reason: "InvalidProvider" }), "Invalid"],
  [new SearchError({ reason: "InvalidRecord" }), "Invalid"],
  [new SearchError({ reason: "InvalidPage" }), "Invalid"],
  [new SearchError({ reason: "UnknownModel" }), "Invalid"],
  [new SearchError({ reason: "Incomplete" }), "Conflict"],
  [new SearchError({ reason: "RegistryChanged" }), "Conflict"],
  [new SearchError({ reason: "Busy" }), "Unavailable"],
  [new WebhookError({ reason: "Invalid" }), "Invalid"],
  [new WebhookError({ reason: "Missing" }), "Missing"],
  [new WebhookError({ reason: "Conflict" }), "Conflict"],
  [new RecoveryError({ reason: "Conflict" }), "Conflict"],
  [new RecoveryError({ reason: "Isolation" }), "Conflict"],
  [new RecoveryError({ reason: "Review" }), "Conflict"]
]

it.each(cases)("maps %o to %s", (error, tag) => {
  assert.strictEqual(map(error)?._tag, tag)
})

it("keeps the retry delay, budget constraint and provider detail the client shows", () => {
  const constraint = { id: crypto.randomUUID(), kind: "spend", period: "day", resetsAt: 1 } as const

  assert.deepInclude(IntegrationsFailure.integration(new IntegrationError({ reason: "Limited", retryAfter: 86400 })), {
    retryAfter: 3600
  })
  assert.deepInclude(AIFailure.ai(new AIError({ reason: "Budget", constraint })), { constraint })
  assert.deepInclude(AIFailure.ai(new AIError({ reason: "Invalid", detail: "model_not_found: No such model" })), {
    detail: "model_not_found: No such model"
  })
})

it.effect("turns an unrecognized failure into a defect", () =>
  Effect.gen(function*() {
    const exit = yield* Effect.fail(new Error("private provider text")).pipe(
      Failure.declare(Failure.passthrough),
      Effect.exit
    )

    assert.isTrue(Exit.isFailure(exit) && Cause.hasDies(exit.cause))
  }))
