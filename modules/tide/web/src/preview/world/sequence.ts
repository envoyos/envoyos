import type { World } from "./World.ts"

/** The next number for a made-up id: ids made after the world opened stay apart from its own. */
export const nextNumber = (world: World): number => ++world.counter
