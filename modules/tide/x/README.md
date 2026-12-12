# @envoyos/tide-x

X's web API, read into tide's domain. Pure functions over the JSON the extension captures: no IO, tested on real
responses (`test/fixtures/<operation>/`, made by `node scripts/bin.ts x-fixtures`).

| Module             | Holds                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------- |
| `Operations.ts`    | Which operations tide parses, keeps for later, drops, or must never keep (messages, tokens) |
| `Raw.ts`           | Schemas for the parts of X's `Tweet` and `User` objects tide reads; unknown fields ignored  |
| `Posts.ts`         | A `Tweet` → `XPost` (long posts, articles, media, cards, polls, quotes, reposts, edits)     |
| `Users.ts`         | A `User` → `XUser`, and how they stand towards the account that saw them                    |
| `Responses.ts`     | A whole response → its posts, people and feed entries, with failures by path, never thrown  |
| `Actions.ts`       | X's own write requests → what the user did (post, reply, like, follow, share, …)            |
| `Browsing.ts`      | `seen`, `ui` and `nav` records → clicks, "Not interested", video watches and sessions       |
| `Notifications.ts` | The notifications timeline → each notification: its kind, people and posts                  |
| `Analytics.ts`     | The account's analytics pages → per-post figures, daily series, audience and video metrics  |
| `Context.ts`       | Trends, "About this account" and the people REST lists name                                 |

X changes its web API without notice: schemas read only the fields tide uses, and a shape that no longer fits is a
`ParseFailure` with its path, counted per operation, while the rest of the response is still read.

```sh
pnpm test --project x
```
