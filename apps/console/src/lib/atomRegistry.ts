/**
 * A registry per authenticated operator or isolated local scenario.
 * @stability unstable
 * @since 0.0.1
 */
import type { SystemBootstrap } from "@envoyos/api/Bootstrap"
import { apiConnectionAtom } from "@envoyos/client/Atoms"
import type { HostStatus } from "@envoyos/protocol/Agent"
import type { ConfigurationRequest, HostProviders } from "@envoyos/protocol/HostProviders"
import { createRuntime } from "@envoyos/react/Runtime"
import * as Requests from "@envoyos/telemetry-browser/Requests"
import type { HttpClient } from "effect/http"

import { type PreviewSource, previewSourceAtom } from "../atoms/preview.ts"
import type { registrationsAtom } from "../features/connections/atoms/accounts.ts"
import type { flowInputAtom, flowsAtom } from "../features/connections/atoms/flows.ts"
import type { toolPackagesAtom, toolSchemaAtom } from "../features/connections/atoms/tools.ts"
import type { SearchModelSource } from "../features/data/atoms/searchModels.ts"
import type { DomainPreview } from "../features/settings/model/domain.ts"

// A live source carries the connection. A preview source carries the fixture reads instead.
type Source =
  | {
    readonly connection: {
      readonly origin: string
      readonly csrf: string
      readonly observe?: (client: HttpClient.HttpClient) => HttpClient.HttpClient
    }
  }
  | PreviewSource & {
    readonly connection?: undefined
    readonly toolPreview?: {
      flows: typeof flowsAtom
      releases: typeof toolPackagesAtom
      input: typeof flowInputAtom
      schema: typeof toolSchemaAtom
      registrations: typeof registrationsAtom
    }
    readonly settingsPreview?: {
      connected: boolean
      domain: DomainPreview
      current: typeof HostProviders.Type
      apply: (request: typeof ConfigurationRequest.Type) => typeof HostProviders.Type | undefined
    }
    readonly searchPreview?: SearchModelSource
    readonly hostPreview?: () => typeof HostStatus.Type
  }

/**
 * Keep preview state and authenticated queries in separate registries.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function bind(principal: string, grantRevision: string, source: Source) {
  const runtime = createRuntime({ app: "system", principal, grantRevision })
  const { registry } = runtime

  if (source.connection) {
    registry.set(apiConnectionAtom, { _tag: "Live", ...source.connection, onUnauthorized: runtime.revoke })
  } else {
    registry.set(previewSourceAtom, source)
  }

  const preview = source.connection ? undefined : source

  return {
    runtime,
    origin: source.connection?.origin,
    preview: !source.connection,
    toolPreview: preview?.toolPreview,
    settingsPreview: preview?.settingsPreview,
    searchPreview: preview?.searchPreview,
    hostPreview: preview?.hostPreview
  }
}

/**
 * Bind endpoint atoms only after the owner session is verified.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function connect(origin: string, { actor, csrf, revision }: SystemBootstrap) {
  return bind(actor.id, revision, { connection: { origin, csrf, observe: Requests.observe(Requests.page) } })
}
