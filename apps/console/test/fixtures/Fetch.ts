/**
 * One stubbed fetch for atom tests that records each request and answers it from the current test.
 *
 * The atom runtime builds its own client, so a global layer is the only way to answer its requests. Test files share a
 * worker and its global layers, so tests set their answers here rather than each adding a layer.
 */
import { Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { Atom } from "effect/reactivity"

type Answer = (method: string, pathname: string) => unknown

let answer: Answer = (method, pathname) => {
  throw new Error("No answer set for " + method + " " + pathname)
}

const made: Array<string> = []

export const requests: ReadonlyArray<string> = made

/** Forget the requests made so far, such as the reads that warm a test's atoms. */
export const forgetRequests = () => {
  made.length = 0
}

/** Answer later requests with `next` and forget the requests made so far. */
export const answerWith = (next: Answer) => {
  answer = next
  forgetRequests()
}

export const reads = (path: string) => requests.filter((request) => request === "GET " + path).length

Atom.runtime.addGlobalLayer(
  Layer.succeed(FetchHttpClient.Fetch, (input, init) => {
    const { pathname } = new URL(input instanceof Request ? input.url : String(input))
    const method = init?.method ?? "GET"
    made.push(method + " " + pathname)

    return Promise.resolve(Response.json(answer(method, pathname)))
  })
)
