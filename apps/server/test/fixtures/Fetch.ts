/**
 * A fetch stub that records each outgoing request. Assert on the records after the call: code under test turns a
 * stub's thrown assertion into its own failure, which is often the very failure the case expects.
 */
export const recordingFetch = (answer: (request: Request) => Response | Promise<Response>) => {
  const requests: Array<Request> = []
  const fetch: typeof globalThis.fetch = (input, init) => {
    const request = new Request(input, init)
    requests.push(request.clone())

    return Promise.resolve(answer(request))
  }

  return { fetch, requests }
}
