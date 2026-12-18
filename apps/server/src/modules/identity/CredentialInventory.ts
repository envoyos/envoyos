/**
 * Owner-visible credential metadata and current dependencies. Never select encrypted values.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { profiles } from "@envoyos/ai/Schema"
import { lastUsedAt } from "@envoyos/identity/Credentials"
import { vault } from "@envoyos/identity/Schema"
import { apiClients, bindings, connections, grants } from "@envoyos/integrations/Schema"
import { endpoints } from "@envoyos/integrations/webhooks/Schema"
import { channels } from "@envoyos/notifications/Schema"
import { sql } from "drizzle-orm"

/**
 * Resolve dependencies at read time so a disconnected account or replaced profile does not leave stale edges.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const credentialFields = {
  id: vault.id,
  service: vault.service,
  purpose: vault.purpose,
  createdAt: vault.createdAt,
  rotatedAt: vault.rotatedAt,
  lastUsedAt,
  version: vault.version,
  suspended: vault.suspended,
  dependents: sql<ReadonlyArray<string>>`to_jsonb(array(
    select 'Model ' || ${profiles.name}
    from ${profiles}
    where ${profiles.owner}=${vault.owner} and ${profiles.current}
      and (${profiles.config}->>'connection'=${vault.id}::text or exists(
        select 1 from ${connections} where ${connections.owner}=${vault.owner}
        and ${connections.credential}=${vault.id} and ${profiles.config}->>'integration'=${connections.id}::text
      ))
    union
    select 'App ' || ${bindings.app} || ' (' || ${bindings.slot} || ')'
    from ${connections} join ${bindings} on ${connections.id}=${bindings.connection}
    where ${connections.owner}=${vault.owner} and ${connections.credential}=${vault.id}
      and ${bindings.owner}=${vault.owner} and ${bindings.active}
      and ${bindings.connectionRevision}=${connections.revision}
      and exists(select 1 from ${grants} where ${grants.binding}=${bindings.id} and ${grants.active})
    union
    select 'OAuth account ' || ${connections.label}
    from ${apiClients} join ${connections} on ${connections.oauthClient}=${apiClients.id}
    where ${apiClients.credential}=${vault.id} and ${apiClients.owner}=${vault.owner}
      and ${connections.owner}=${vault.owner} and ${connections.state}<>'disconnected'
    union
    select 'Webhook ' || ${endpoints.label}
    from ${endpoints} where ${endpoints.owner}=${vault.owner} and ${endpoints.credential}=${vault.id}
    union
    select 'Channel ' || ${channels.label}
    from ${channels} where ${channels.owner}=${vault.owner} and ${channels.destination}=${vault.id}
    order by 1
  ))`
}
