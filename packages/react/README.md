# React runtime

This package connects a React router to the platform session and the browser query cache. Each authenticated grant owns a registry that can be discarded when access ends.

## Mount an authenticated screen

1. Resolve `session(baseUrl)` in the route that owns authentication. Use the returned identity and current grant to establish the runtime scope.
2. Call `createRuntime({ principal, app, grantRevision })` once per scope. Render the authenticated route tree inside `runtime.Boundary` and supply its `denied` fallback.
3. Build reads with `runtime.query` and writes with `runtime.mutation`. Call `runtime.revoke()` when leaving that grant and create a fresh runtime for the next one.

## Where to make changes

[Runtime.tsx](src/Runtime.tsx) creates a query registry for the router and authenticated grant. [Requests.tsx](src/Requests.tsx) exposes request state to components. [Access.tsx](src/Access.tsx) tracks the selected grant by ID so accounts can share a label.

Use [Branding.tsx](src/Branding.tsx) for deployment origins and [Owner.tsx](src/Owner.tsx) for public profile details. [Preferences.tsx](src/Preferences.tsx) handles user choices. Product-specific screens stay in their app.

## Check the result

Switch between grants with the same display label. Verify that selection follows the ID and that the second grant never displays a cached result from the first. Revoke the active grant and check that the denied fallback appears.
