/**
 * Stable ids for the connections records the cast does not name: setups, syncs, tool packages, flow runs and webhook
 * deliveries. They use their own id spaces, above the kinds in `ids.ts`, so they never collide with a cast id.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * A stable id in a space only this slice uses, for records the cast does not name: setups, syncs, tool packages,
 * flow runs and webhook deliveries. The spaces sit above `ids.ts`'s kinds.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const localId = (space: "setup" | "sync" | "package" | "flowRun" | "incoming" | "event", index: number) =>
  ({ setup: 0x101, sync: 0x102, package: 0x103, flowRun: 0x104, incoming: 0x105, event: 0x106 })[space]
    .toString(16).padStart(8, "0") + "-0000-4000-8000-" + index.toString(16).padStart(12, "0")
