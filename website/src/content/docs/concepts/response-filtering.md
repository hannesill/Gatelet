---
title: Response Filtering
description: Filter and redact sensitive data in tool responses before they reach the agent
---

Response filtering lets you control what data the agent sees in tool responses. While [field policies](/concepts/field-policies/) restrict what the agent can *send*, response filtering restricts what the agent *receives back*.

This works across all providers — cloud services and [local MCP servers](/providers/local-mcp/) alike.

## When to use it

- Strip sensitive fields from API responses (attendee emails, internal IDs, private notes)
- Redact patterns in response text (phone numbers, account numbers, API keys)
- Limit what the agent sees from a local MCP server that returns more data than needed

## Configuration

Add a `response_policy` block to any operation in your policy YAML:

```yaml
provider: google_calendar
account: me@gmail.com

operations:
  list_events:
    allow: true
    response_policy:
      denied_fields: [attendees, description]
      redact_patterns:
        - pattern: "\\b\\d{3}-\\d{3}-\\d{4}\\b"
          replace: "[PHONE]"
```

## Field filtering

Control which top-level fields are included in the response object.

### `denied_fields`

Strip specific fields from the response. All other fields pass through:

```yaml
response_policy:
  denied_fields: [attendees, conferenceData, creator]
```

### `allowed_fields`

Whitelist mode — only these fields are included, everything else is stripped:

```yaml
response_policy:
  allowed_fields: [summary, start, end, location]
```

:::caution
`allowed_fields` and `denied_fields` are mutually exclusive. The policy parser will reject a policy that uses both on the same operation.
:::

### How field filtering works

- Applies to top-level keys of response objects
- If the response is an array, filtering applies to each element
- Non-object responses (strings, numbers) pass through unchanged

## Redact patterns

Regex-based find-and-replace on all string values in the response, recursively through nested objects and arrays.

```yaml
response_policy:
  redact_patterns:
    - pattern: "\\b\\d{3}-\\d{3}-\\d{4}\\b"
      replace: "[PHONE]"
    - pattern: "\\bsk-[a-zA-Z0-9]{20,}\\b"
      replace: "[API-KEY]"
```

Patterns use JavaScript regex syntax with case-insensitive and global flags (`gi`). All regex patterns are validated at policy parse time — invalid patterns or patterns vulnerable to ReDoS are rejected.

The parser also validates the `response_policy` block itself: only `allowed_fields`, `denied_fields`, and `redact_patterns` are recognized keys. Unknown keys (e.g. typos like `redact_pattern`) produce a parse warning.

## Combining field filtering and redaction

You can use both in the same `response_policy`. Field filtering runs first, then redaction applies to the remaining fields:

```yaml
response_policy:
  denied_fields: [internalId, rawHtml]
  redact_patterns:
    - pattern: "\\b\\d{3}-\\d{2}-\\d{4}\\b"
      replace: "[REDACTED-SSN]"
```

## Comparison with content filters

| Feature | [Content Filters](/concepts/content-filters/) | Response Filtering |
|---|---|---|
| **Scope** | Email providers only (Gmail, Outlook Mail) | All providers |
| **Configured via** | `guards` block | `response_policy` block |
| **Capabilities** | Subject blocking, domain blocking, PII redaction | Field filtering, pattern redaction |
| **Applies to** | Email message content | Any tool response |

Content filters and response filtering can be used together on email operations — content filters run during provider execution, response filtering runs afterward.

## Complete example

A local MCP server policy that uses response filtering to limit what the agent sees:

```yaml
provider: local_mcp_notion
account: "Notion"

operations:
  search:
    allow: true
    response_policy:
      denied_fields: [created_by, last_edited_by, parent]
      redact_patterns:
        - pattern: "\\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Z|a-z]{2,}\\b"
          replace: "[EMAIL]"

  get_page:
    allow: true
    response_policy:
      allowed_fields: [id, title, properties, content]
```

## Next steps

- [Policies](/concepts/policies/) — full policy format reference
- [Content Filters](/concepts/content-filters/) — email-specific filtering
- [Field Policies](/concepts/field-policies/) — restrict what the agent can *send*
- [Local MCP Servers](/providers/local-mcp/) — connect local servers through Gatelet
