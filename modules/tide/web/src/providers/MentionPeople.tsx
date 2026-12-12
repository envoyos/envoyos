import { useAtomValue } from "@effect/atom-react/Hooks"
import {
  type MentionPeople,
  MentionPeopleProvider,
  type MentionPerson
} from "@envoyos/tide-ui/tide/post/mention-hover-card"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import type { ReactNode } from "react"
import { personAtom } from "../atoms/people.ts"
import { PersonLink } from "../components/RouteLinks.tsx"

const LOADING: MentionPerson = { _tag: "Loading" }
const UNKNOWN: MentionPerson = { _tag: "Unknown" }

// Mounted only while a mention's card is open, so a person is read when someone looks, not for every mention shown.
function Lookup(
  { handle, children }: { readonly handle: string; readonly children: (person: MentionPerson) => ReactNode }
) {
  const result = useAtomValue(personAtom(handle))
  // Anyone tide hasn't captured (NotFound), and a read that failed, both show the card that only knows the handle.
  const person: MentionPerson = AsyncResult.isSuccess(result) ?
    { _tag: "Known", user: result.value.profile } :
    AsyncResult.isFailure(result) ?
    UNKNOWN :
    LOADING
  return children(person)
}

const PEOPLE: MentionPeople = { Lookup, PersonLink }

/** Lets every post's mentions show who they name: the person tide captured, with their page in tide. */
export function MentionPeopleSource({ children }: { readonly children: ReactNode }) {
  return <MentionPeopleProvider people={PEOPLE}>{children}</MentionPeopleProvider>
}
