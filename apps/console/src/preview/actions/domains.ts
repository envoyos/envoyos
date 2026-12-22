/**
 * The domain move's actions: stage a move, take it a step, or put it straight into any stage. Each step goes through
 * the host request, so the preview follows `nextDomainStage` as the host does.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import {
  type DomainStage,
  type DomainStatus,
  type DomainStep,
  hostsFor,
  pendingDomain
} from "@envoyos/protocol/Domains"
import { Conflict } from "@envoyos/sdk/Errors"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { Result } from "effect"

import { previewId } from "../ids.ts"
import { homeAddress } from "../world/host.ts"
import type { World } from "../world/World.ts"
import { currentAddress, hostRequest, withDomainStage } from "./host.ts"
import { withHost, withPlatform } from "./installations.ts"

/**
 * Stage a move of the workspace to `domain`, as the domain form does.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const addDomain = Store.defineAction("platform.domainAdd", (world: World, domain: string) => {
  const host = world.platform.host
  if (!host) return Result.fail(new Conflict({}))

  return hostRequest(world, previewId("operation", 100 + host.history.length), {
    action: "domain",
    step: "stage",
    operation: previewId("operation", 100 + host.history.length),
    current: "home." + currentAddress(host).domain,
    address: { ...currentAddress(host), domain },
    labels: host.managed.map((app) => app.slug)
  })
})

/**
 * Take the pending domain move one step: `check` verifies DNS and HTTPS, `cancel` retires the move.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const stepDomain = Store.defineAction("platform.domainStep", (world: World, step: DomainStep) => {
  const status = pendingDomain(world.platform.host?.domainChange)
  if (!status) return Result.fail(new Conflict({}))

  return hostRequest(world, status.operation, {
    action: "domain",
    operation: status.operation,
    step,
    revision: status.revision
  })
})

/**
 * Put the domain move straight into `stage`, or remove it with `none`. A move to `example.org` is staged first when
 * there is none.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setDomainStage = Store.defineAction(
  "platform.domainStage",
  (world: World, stage: DomainStage | "none") => {
    const host = world.platform.host
    if (!host) return Result.fail(new Conflict({}))
    if (stage === "none") {
      const { domainChange: _removed, ...rest } = host
      const labels = host.managed.map((app) => app.slug)

      return Store.change(withPlatform(world, {
        host: {
          ...rest,
          domain: homeAddress.domain,
          ...host.setup && { setup: { ...host.setup, hosts: hostsFor(homeAddress, labels) } },
          managed: host.managed.map((app) => ({ ...app, origin: "https://" + app.slug + "." + homeAddress.domain }))
        }
      }))
    }

    const before = currentAddress(host)
    const status: DomainStatus = pendingDomain(host.domainChange) ?? {
      operation: previewId("operation", 99),
      revision: 0,
      address: { ...before, domain: "example.org" },
      before,
      labels: host.managed.map((app) => app.slug),
      owner: OwnerId.make(world.cast.owner.id),
      stage: "requested",
      expires: world.now + 86_400_000,
      message: "",
      changes: [],
      checked: 0,
      automatic: false,
      approved: false,
      switched: 0
    }

    return Store.change(withHost(world, (current) => withDomainStage(current, status, stage, world.now)))
  }
)
