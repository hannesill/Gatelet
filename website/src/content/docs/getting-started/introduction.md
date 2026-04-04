---
title: Introduction
description: What Gatelet is and why it exists
---

Gatelet is a self-hosted MCP permission proxy that sits between your AI agent and your services — cloud accounts like Gmail and Google Calendar, and local MCP servers like Apple Mail or Notion. It enforces fine-grained YAML policies including payload mutation and response filtering.

Your agent connects to Gatelet via a single MCP endpoint and can only perform operations the policy explicitly allows. Everything else is denied. Denied tools are invisible — the agent never knows they exist.

## The problem

MCP servers give AI agents direct access to your email, calendar, and other services. Most have no permission model — it's all or nothing. Give an agent your Gmail MCP, and it can read every email, send messages on your behalf, and access password resets and 2FA codes.

## How Gatelet solves it

![Gatelet System Architecture](/gatelet-architecture.png)

1. **Connect your services** — cloud accounts (Google, Microsoft) via OAuth, or local MCP servers with one click — in the admin dashboard on `:4001`
2. **Write YAML policies** that define what the agent can do
3. **Agent connects** to `:4000/mcp` with an API key — sees only allowed tools
4. **Each tool call** is validated against constraints, mutations are applied, then forwarded upstream
5. **Every call** is audit-logged with parameters, result, and timing

## Key principles

**Deny by default.** Operations not listed in a policy don't exist. The agent can't request, discover, or be tricked into using them.

**Defense in depth.** Delete operations aren't just blocked — the code to execute them doesn't exist. Send and reply exist but are disabled by default policy and hidden from the agent.

**Hidden denied tools.** Gatelet only registers allowed tools in MCP. A denied tool isn't "access denied" — it's as if it was never built. No prompt injection can bypass what doesn't exist.

**Transparent mutation.** Even when an operation is allowed, mutations can strip or override fields before the upstream call. The agent never knows its payload was modified.

**Response filtering.** Tool responses can be filtered before reaching the agent — strip sensitive fields, redact patterns like phone numbers or API keys. Works across all providers.

**HTTP transport only.** Gatelet runs as a separate HTTP service, never as a child process. No shared memory, no stdio, no filesystem access.

## Supported providers

### Cloud services

| Provider | Operations | Built-in OAuth |
|---|---|---|
| Google Calendar | list calendars, list/get/create/update events | Yes |
| Outlook Calendar | list calendars, list/get/create/update events | Yes |
| Gmail | search, read, create draft, list drafts, send, reply, label, archive, move, list labels | Yes |
| Outlook Mail | search, read, create draft, list drafts, send, reply, categorize, archive, move, flag, list folders | Yes |

No delete operations are implemented for any cloud provider. Absence of code is the strongest guarantee.

### Local MCP servers

Connect any stdio-based MCP server through Gatelet. The dashboard includes one-click presets for:

| Server | Platform |
|---|---|
| Apple Mail | macOS |
| Apple Calendar | macOS |
| Apple Notes | macOS |
| Apple Reminders | macOS |
| Notion | All |

You can also connect any custom MCP server by providing a command and arguments. See [Local MCP Servers](/providers/local-mcp/) for details.

## Next steps

Ready to get started? Head to [Installation](/getting-started/installation/) to set up Gatelet, then follow [First Setup](/getting-started/first-setup/) to connect your first account.
