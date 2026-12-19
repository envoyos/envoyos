# Connect Resend or Anthropic

Resend supports [OAuth](integrations.md#register-provider-clients) on configured hosts. For API access with a key, create a separate key for each account. The server checks the key by listing domains or models and identifies the connection by the key's SHA-256 fingerprint. To rotate a key, reconnect the connection with its replacement. In Console, open the account and choose **Rotate API key**. The connection keeps its ID and its app access. Then revoke the old key at the provider.

For platform email delivery, see [infrastructure providers](../platform/infrastructure.md). For model access, [add a gateway connection](../intelligence/ai.md).

## Resend

Use a dedicated [Resend API key](https://resend.com/docs/dashboard/api-keys/introduction) with full access. Discovery needs permission to [list domains](https://resend.com/docs/api-reference/domains/list-domains). A sending-only key cannot discover domains.

Bind the app to a `domain` from discovery. The target contains the domain ID and hostname. Grant only the operations the app needs.

- `resend.domains.get` reads [DNS records and verification status](https://resend.com/docs/api-reference/domains/get-domain).
- `resend.domains.verify` starts [DNS verification](https://resend.com/docs/api-reference/domains/verify-domain) after approval.
- `resend.emails.send` sends [plain text](https://resend.com/docs/api-reference/emails/send-email) to one recipient after approval. For a binding on `mail.example.com`, the input below sends from `news@mail.example.com`.

```json
{
  "sender": "news",
  "to": "reader@example.org",
  "subject": "Weekly report",
  "text": "Your report is ready."
}
```

An accepted message ID confirms submission. Check delivery in Resend before retrying an uncertain send. This connection is separate from the notification service's email key.

## Anthropic

Use a [developer API key](https://platform.claude.com/docs/en/manage-claude/api-keys). Bind one `model` from the [model list](https://platform.claude.com/docs/en/api/models/list).

- `anthropic.models.get` reads the [model's capabilities](https://platform.claude.com/docs/en/api/models/retrieve).
- `anthropic.messages.countTokens` [estimates input tokens](https://platform.claude.com/docs/en/api/messages/count_tokens). This read sends the conversation to Anthropic. Grant it only to apps allowed to share that text.
- `anthropic.messages.create` generates a [paid reply](https://platform.claude.com/docs/en/api/messages/create) after approval. Set `maxTokens` from 1 through 8192. The model can impose a lower limit. A reply may take up to 10 minutes. Other provider calls time out after 12 seconds.

Both message operations take text turns and an optional system prompt. Leave out `maxTokens` when counting tokens.

```json
{
  "messages": [{ "role": "user", "content": "Summarize this report." }],
  "maxTokens": 512
}
```
