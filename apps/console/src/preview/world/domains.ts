/**
 * Rehearse a move in memory. Preview never uses DNS credentials or opens another origin.
 * @stability unstable
 * @since 0.0.1
 */
import {
  type Address,
  type DomainRequest,
  type DomainStatus,
  hostsFor,
  pendingDomain,
  recordsFor
} from "@envoyos/protocol/Domains"
import { OwnerId } from "@envoyos/sdk/Identifiers"

import type { DomainHost } from "../../features/settings/model/domain.ts"
import type { DisplayRecord } from "../../lib/displayRecord.ts"

/** @internal */
export function domainPreview(apps: ReadonlyArray<DisplayRecord>): {
  host: DomainHost
  change: (request: DomainRequest, automatic?: boolean) => DomainHost
} {
  let current: Address = {
    domain: "example.com",
    subdomain: true,
    wildcard: false,
    transport: "managed",
    target: "existing"
  }
  const labels = [...new Set(apps.map((app) => String(app.host).split(".")[0]!))]

  function snapshot(domainChange?: DomainStatus) {
    return {
      domain: current.domain,
      setup: {
        hosts: hostsFor(current),
        method: "portable" as const,
        routing: current.wildcard ? "wildcard" as const : "explicit" as const
      },
      managed: labels.map((label) => ({ origin: "https://" + label + "." + current.domain })),
      history: [],
      ...(domainChange ? { domainChange } : {})
    }
  }

  return {
    host: snapshot(),
    change(request, automatic = false) {
      const pending = pendingDomain(this.host.domainChange)
      const now = Date.now()

      if (request.step === "stage") {
        const { address, labels, operation } = request

        this.host = snapshot({
          operation,
          revision: 1,
          owner: OwnerId.make(crypto.randomUUID()),
          before: current,
          address,
          labels,
          stage: "dns",
          expires: now + 86400000,
          checked: now,
          switched: 0,
          automatic,
          approved: false,
          message: automatic ? "Review the proposed records." : "Check the DNS records to continue.",
          changes: automatic
            ? recordsFor(address, labels).map((record) => "Set " + record.type + " for " + record.name)
            : []
        })
      } else if (pending && pending.operation === request.operation) {
        const stage = request.step === "cancel"
          ? "rolledBack"
          : request.step === "confirm"
          ? "confirmed"
          : request.step === "activate"
          ? "verify"
          : pending.stage === "dns"
          ? "tls"
          : "ready"

        if (stage === "confirmed") current = pending.address

        const message = {
          rolledBack: "Your original address is still in use.",
          confirmed: "The preview now uses the new address.",
          verify: "Confirm the address to finish the preview.",
          tls: "DNS check complete. Check HTTPS next.",
          ready: "HTTPS check complete. Open the new Home to continue."
        }[stage]

        this.host = snapshot({
          ...pending,
          stage,
          message,
          approved: pending.approved || request.step === "approve",
          checked: now,
          revision: pending.revision + 1
        })
      }

      return this.host
    }
  }
}
