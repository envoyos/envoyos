// X's servers, in the test page: `fetch` answers X's API as X would, so the hook reads real responses without the
// network. Installed before the hook, which wraps it like X's own `fetch`.

/** The JSON X answers every API request with in these tests. */
export const X_BODY = JSON.stringify({ data: { home: { timeline: [] } } })

/** Replaces `page`'s fetch with X's servers: JSON for X's API, a page of HTML for anything else. */
export const serveX = (page: Window) => {
  page.fetch = async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url
    if (!/^https:\/\/(?:api\.)?x\.com\//.test(url)) {
      return new Response("<html></html>", { headers: { "content-type": "text/html" } })
    }
    return new Response(X_BODY, { headers: { "content-type": "application/json; charset=utf-8" } })
  }
}
