// The archive and the tally, each in a database of its own, so each test reads back only its own records.
import { Archive } from "../../src/archive/Archive.ts"
import { Tally } from "../../src/background/Tally.ts"

export const freshArchive = () => Archive.layerAt(`tide-archive-test-${crypto.randomUUID()}`)

export const freshTally = () => Tally.layerAt(`tide-tally-test-${crypto.randomUUID()}`)
