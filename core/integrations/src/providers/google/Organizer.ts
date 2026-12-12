/**
 * Calendar events, task lists, contacts and their resource-specific grants.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { empty, identifier, items, limit, timestamp, title } from "../Contract.ts"
import { google } from "./Adapter.ts"

const calendarWrite = ["calendar.events", "calendar", "calendar.events.owned", "calendar.app.created"]

const calendarRead = [
  "calendar.readonly",
  "calendar.events.readonly",
  "calendar.events.owned.readonly",
  ...calendarWrite
]

const calendar = (target: string) => "/calendar/v3/calendars/" + encodeURIComponent(target)

const event = Schema.Struct({ id: identifier })

const eventDetails = {
  summary: title,
  start: timestamp,
  end: timestamp,
  description: Schema.optionalKey(Schema.String)
}

const create = Schema.Struct(eventDetails).check(
  Schema.makeFilter((value) => Date.parse(value.end) > Date.parse(value.start))
)

const update = Schema.Struct({ ...eventDetails, id: identifier }).check(
  Schema.makeFilter((value) => Date.parse(value.end) > Date.parse(value.start))
)

const eventBody = ({ summary, start, end, description }: typeof create.Type) => ({
  summary,
  start: { dateTime: start },
  end: { dateTime: end },
  description
})

const taskRead = ["tasks.readonly", "tasks"]

const taskWrite = ["tasks"]

const taskPath = (target: string) => "/tasks/v1/lists/" + encodeURIComponent(target) + "/tasks"

const task = Schema.Struct({ id: identifier })

const details = { title, notes: Schema.optionalKey(Schema.String), due: Schema.optionalKey(timestamp) }

const contacts = ["contacts.readonly", "contacts"]

const personFields = "names,emailAddresses,phoneNumbers,organizations,photos,birthdays,biographies,addresses,metadata"

/**
 * Calendar and task writes are tied to a single container. Contacts use an account grant.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const organizer = [
  google(
    "www",
    "calendar.list",
    "List calendars for this Google account.",
    "account",
    ["calendar.calendarlist.readonly", "calendar.readonly", "calendar"],
    "read",
    Schema.Struct({ limit }),
    (_, input) => ({ path: "/calendar/v3/users/me/calendarList", query: { maxResults: input.limit } }),
    items,
    true
  ),

  google(
    "www",
    "calendar.get",
    "Get calendar details and time zone.",
    "calendar",
    ["calendar.calendars.readonly", "calendar.readonly", "calendar"],
    "read",
    empty,
    (target) => ({ path: calendar(target) })
  ),

  google(
    "www",
    "calendar.events.list",
    "Search calendar events in a time window.",
    "calendar",
    calendarRead,
    "read",
    Schema.Struct({
      from: Schema.optionalKey(timestamp),
      to: Schema.optionalKey(timestamp),
      search: Schema.optionalKey(title),
      limit
    }).check(Schema.makeFilter((value) => !value.from || !value.to || Date.parse(value.to) > Date.parse(value.from))),
    (target, input) => ({
      path: calendar(target) + "/events",
      query: {
        timeMin: input.from,
        timeMax: input.to,
        q: input.search,
        maxResults: input.limit,
        singleEvents: true,
        orderBy: "startTime"
      }
    }),
    items,
    true
  ),

  google(
    "www",
    "calendar.events.get",
    "Read one event from this calendar.",
    "calendar",
    calendarRead,
    "read",
    event,
    (target, input) => ({ path: calendar(target) + "/events/" + input.id })
  ),

  google(
    "www",
    "calendar.events.create",
    "Create a timed event in this calendar.",
    "calendar",
    calendarWrite,
    "write",
    create,
    (target, input) => ({ method: "POST", path: calendar(target) + "/events", body: eventBody(input) })
  ),

  google(
    "www",
    "calendar.events.update",
    "Change the title, time and optional description of one event.",
    "calendar",
    calendarWrite,
    "write",
    update,
    (target, input) => ({ method: "PATCH", path: calendar(target) + "/events/" + input.id, body: eventBody(input) })
  ),

  google(
    "www",
    "calendar.events.delete",
    "Remove a calendar event.",
    "calendar",
    calendarWrite,
    "delete",
    event,
    (target, input) => ({ method: "DELETE", path: calendar(target) + "/events/" + input.id })
  ),

  google(
    "www",
    "calendar.freebusy",
    "Find busy windows in this calendar.",
    "calendar",
    ["calendar.readonly", "calendar.freebusy", "calendar"],
    "read",
    Schema.Struct({ from: timestamp, to: timestamp }),
    (target, { from, to }) => ({
      method: "POST",
      path: "/calendar/v3/freeBusy",
      body: { timeMin: from, timeMax: to, items: [{ id: target }] }
    })
  ),

  google(
    "tasks",
    "tasks.lists.list",
    "List task lists.",
    "account",
    taskRead,
    "read",
    Schema.Struct({ limit }),
    (_, input) => ({ path: "/tasks/v1/users/@me/lists", query: { maxResults: input.limit } }),
    items,
    true
  ),

  google(
    "tasks",
    "tasks.lists.create",
    "Create a task list.",
    "account",
    taskWrite,
    "write",
    Schema.Struct({ title }),
    (_, body) => ({ method: "POST", path: "/tasks/v1/users/@me/lists", body })
  ),

  google(
    "tasks",
    "tasks.list",
    "Read tasks in this list.",
    "tasklist",
    taskRead,
    "read",
    Schema.Struct({ limit, completed: Schema.optionalKey(Schema.Boolean) }),
    (target, input) => ({ path: taskPath(target), query: { maxResults: input.limit, showCompleted: input.completed } }),
    items,
    true
  ),

  google("tasks", "tasks.get", "Read one task.", "tasklist", taskRead, "read", task, (target, input) => ({
    path: taskPath(target) + "/" + input.id
  })),

  google(
    "tasks",
    "tasks.create",
    "Create a task.",
    "tasklist",
    taskWrite,
    "write",
    Schema.Struct(details),
    (target, body) => ({ method: "POST", path: taskPath(target), body })
  ),

  google(
    "tasks",
    "tasks.update",
    "Change a task's title, notes or due date.",
    "tasklist",
    taskWrite,
    "write",
    Schema.Struct({ id: identifier, ...details }),
    (target, { id, ...body }) => ({ method: "PATCH", path: taskPath(target) + "/" + id, body })
  ),

  google(
    "tasks",
    "tasks.complete",
    "Mark a task completed.",
    "tasklist",
    taskWrite,
    "write",
    task,
    (target, input) => ({ method: "PATCH", path: taskPath(target) + "/" + input.id, body: { status: "completed" } })
  ),

  google("tasks", "tasks.delete", "Delete a task.", "tasklist", taskWrite, "delete", task, (target, input) => ({
    method: "DELETE",
    path: taskPath(target) + "/" + input.id
  })),

  google(
    "people",
    "contacts.list",
    "List saved contacts.",
    "account",
    contacts,
    "read",
    Schema.Struct({ limit }),
    (_, input) => ({ path: "/v1/people/me/connections", query: { personFields, pageSize: input.limit } }),
    Schema.Struct({ connections: Schema.optionalKey(Schema.Array(Schema.JsonObject)) }),
    true
  ),

  google(
    "people",
    "contacts.get",
    "Read a saved contact by person ID.",
    "account",
    contacts,
    "read",
    Schema.Struct({ id: identifier }),
    (_, input) => ({ path: "/v1/people/" + input.id, query: { personFields } })
  ),

  google(
    "people",
    "contacts.create",
    "Save a name and email address.",
    "account",
    ["contacts"],
    "write",
    Schema.Struct({ givenName: title, familyName: Schema.optionalKey(title), email: title }),
    (_, input) => ({
      method: "POST",
      path: "/v1/people:createContact",
      body: {
        names: [{ givenName: input.givenName, familyName: input.familyName }],
        emailAddresses: [{ value: input.email }]
      }
    })
  ),

  google(
    "people",
    "contacts.delete",
    "Remove one person from Google Contacts.",
    "account",
    ["contacts"],
    "delete",
    Schema.Struct({ id: identifier }),
    (_, input) => ({ method: "DELETE", path: "/v1/people/" + input.id + ":deleteContact" })
  )
]
