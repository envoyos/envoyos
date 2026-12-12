// The queue in a database of its own, so each test reads back only its own records.
import { Queue } from "../../src/background/Queue.ts"

export const freshQueue = () => Queue.layerAt(`tide-test-${crypto.randomUUID()}`)
