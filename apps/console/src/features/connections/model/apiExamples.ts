/**
 * Sample documents for local tool setup.
 * @stability unstable
 * @since 0.0.1
 */

/** @internal */
export const sample = `openapi: 3.1.0
info: { title: Library, version: "1" }
servers:
  - url: https://library.example.com/v1
paths:
  /books:
    get:
      operationId: searchBooks
      summary: Search books
      parameters:
        - name: query
          in: query
          required: true
          schema: { type: string, minLength: 1 }
    post:
      operationId: addBook
      summary: Add a book
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [title]
              properties:
                title: { type: string, minLength: 1 }`

/** @internal */
export const oauthExample = sample.replace(
  "paths:",
  `security: [{ books: [books.read] }]
components:
  securitySchemes:
    books:
      type: oauth2
      flows:
        authorizationCode:
          authorizationUrl: https://library.example.com/authorize
          tokenUrl: https://library.example.com/token
          scopes:
            books.read: Read books
            books.write: Add books
            offline_access: Renew access
paths:`
).replace("    post:", "    post:\n      security: [{ books: [books.write] }]")
