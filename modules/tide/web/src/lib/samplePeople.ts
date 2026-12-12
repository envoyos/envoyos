// Several people for a list's skeleton: the sample person under distinct ids, so a list keyed by id renders them all.
import { XUserId } from "@envoyos/tide-domain/Ids"
import { XUser } from "@envoyos/tide-domain/x/XUser"
import { SAMPLE_PERSON } from "./samples.ts"

/** The sample person, as the `index`th of a list. */
export const samplePerson = (index: number): XUser =>
  new XUser({ ...SAMPLE_PERSON, id: XUserId.make(String(1_000 + index)) })
