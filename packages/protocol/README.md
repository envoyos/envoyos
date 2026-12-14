# Platform protocol

The protocol gives every process the same application IDs, hostnames and public branding values. A product keeps its identifier when an operator changes the label users see.

## Application identity

The [app release](../../docs/operations/applications.md) supplies an identifier and display name. Use the identifier in authorization rules and persisted references.

[Identifiers.ts](src/Identifiers.ts) lists reserved platform names, including `home` and `os`. Product IDs start with a lowercase letter, contain up to 63 lowercase letters, digits or hyphens, and end in a letter or digit. A custom host cannot override a reserved ID. Model roles start with a letter or digit.

## Sharing

[Sharing.ts](src/Sharing.ts) defines the owner options, permitted actions, viewer session and public file fields. The Share frontend decodes the same grant that the server returns. The server checks resource access on every use.

## Where to make changes

Use [Application.ts](src/Application.ts) for host endpoint types. Independent apps use the [SDK](../sdk/README.md).

[InstallationConfig.ts](src/InstallationConfig.ts) resolves deployment settings. [Branding.ts](src/Branding.ts) limits the public fields that [Metadata.ts](src/Metadata.ts) writes into documents and manifests. Keep credentials out of that list. The [application tests](../../apps/server/test/unit/Applications.test.ts) check host conflicts and escaping.

## Check the result

Check the app launcher, page title and web manifest. Confirm that the same product ID appears in the registry after the rename. When adding a public field, inspect the rendered HTML for escaping and make sure it contains no private configuration.
