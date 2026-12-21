/**
 * The host agent report the preview shows: one running app with a web surface and one background app the host put to
 * sleep. Preview never reads the live agent.
 * @stability unstable
 * @since 0.1.0
 */
import type { HostStatus, Managed } from "@envoyos/protocol/Agent"
import { InstallationId } from "@envoyos/sdk/Identifiers"

const app = (slug: string, id: string): typeof Managed.Type => ({
  id: InstallationId.make(id),
  slug,
  revision: 2,
  healthy: true,
  running: true,
  paused: false,
  status: "active",
  version: "1.2.0",
  origin: "https://" + slug + ".example.com",
  exportUntil: 0,
  fields: [],
  configured: [],
  cpu: "",
  memory: "",
  databaseBytes: 18874368
})

/** @internal */
export function previewHost(): typeof HostStatus.Type {
  const now = Date.now()

  return {
    at: now,
    offline: false,
    checkedAt: now,
    domain: "example.com",
    capacity: 64,
    review: null,
    history: [],
    catalog: [],
    managed: [
      { ...app("journal", "b394fa28-c785-448d-a928-2069b6251a00"), cpu: "0.40%", memory: "92MiB / 512MiB" },
      { ...app("digest", "5d0c8a43-7f21-4b8e-9c3a-0e6f2d1b7a95"), running: false, sleeping: true }
    ]
  }
}
