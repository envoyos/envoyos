# Policy

This private package evaluates a single operation against trusted facts. The host loads these facts from the session, installation, resource and grant records. Never accept an object's `accessible`, `approved` or `granted` fields from an app request.

Only `allow` permits execution. A denial identifies the first failed check. A limit blocks work until allowance returns. An approval result means the operation must wait for review.

For a delegated operation, match the principal, installation, operation, resource and destination. Check expiry and revocation at execution, including after approval and on retry. Rebuild the facts each time. A saved simulation or prior allow cannot authorize a later request.

The host uses this evaluator for installed app requests. Existing workflow jobs also check their original submitter, credential revision and target in the workflow transaction.
