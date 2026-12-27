/**
 * The DNS records a new domain needs, and what else to set up for it.
 * @stability unstable
 * @since 0.0.1
 */
import { type Address, recordsFor } from "@envoyos/protocol/Domains"
import { Disclosure } from "@envoyos/ui/collapsible"
import { CopyButton } from "@envoyos/ui/copy-button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@envoyos/ui/table"

/**
 * Lists the DNS records `address` needs. HTTPS and callback setup sit in a disclosure under them.
 * @internal
 */
export function DomainRecords({ address, labels }: { address: Address; labels: ReadonlyArray<string> }) {
  const callback = "https://api." + address.domain + "/integrations/google/callback"

  return (
    <div className="grid min-w-0 gap-3">
      <div className="max-h-[26rem] overflow-y-auto">
        <Table className="text-left text-xs">
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Points to</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {recordsFor(address, labels).map((record) => (
              <TableRow key={record.name}>
                <TableCell className="select-all">{record.name}</TableCell>
                <TableCell>{record.type}</TableCell>
                <TableCell className="select-all">{record.content}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Disclosure label="Certificates and callbacks">
        <div className="grid gap-2 text-xs leading-5 text-fg-muted">
          <p>
            {address.transport === "managed"
              ? "Keep ports 80 and 443 open. EnvoyOS gets the certificates and renews them."
              : "Every name needs HTTPS" + (address.wildcard ? ", and so does any other name under the domain" : "") +
                ". Forward them to " +
                (address.transport === "tunnel" ? "http://edge:8080" : "EnvoyOS on port 8080") +
                " and keep the Host header. Your provider renews the certificates."}
          </p>
          <p>Add this Google sign-in callback before you switch, then update webhooks, AI tools and bookmarks.</p>
          <p className="flex items-center gap-1">
            <code className="min-w-0 select-all text-fg wrap-anywhere">{callback}</code>
            <CopyButton iconOnly size="sm" variant="ghost" value={callback} label="Copy the Google callback" />
          </p>
        </div>
      </Disclosure>
    </div>
  )
}
