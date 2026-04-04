---
title: Local MCP Servers
description: Connect any stdio-based MCP server through Gatelet's policy engine
---

Gatelet can proxy local MCP servers — any tool that speaks the [Model Context Protocol](https://modelcontextprotocol.io/) over stdio. This gives you the same policy enforcement, response filtering, and audit logging that cloud providers get, but for tools running on your machine.

## How it works

1. You provide a command, arguments, and optional environment variables
2. Gatelet spawns the process and discovers its tools via `tools/list`
3. Discovered tools are registered in MCP with a namespace prefix (e.g. `apple_calendar_list_events`)
4. All tool calls go through the same policy engine — constraints, mutations, field policies, and response filtering all apply
5. A deny-all default policy is assigned — you choose which operations to enable

## One-click presets

The dashboard includes presets for popular MCP servers. On macOS, Apple service presets appear automatically:

| Preset | Command | Platform | What it does |
|---|---|---|---|
| **Apple Mail** | `uvx mcp-apple-mail --read-only` | macOS | Read emails, search inbox, manage drafts |
| **Apple Calendar** | `npx apple-mcp@latest` | macOS | View and manage calendar events via AppleScript |
| **Apple Notes** | `npx apple-mcp@latest` | macOS | Search, read, and create notes via AppleScript |
| **Apple Reminders** | `npx apple-mcp@latest` | macOS | Manage reminders and lists via AppleScript |
| **Notion** | `npx @notionhq/notion-mcp-server` | All | Search, read, and update Notion pages and databases |

Presets that share a command (like Apple Calendar/Notes/Reminders using `apple-mcp`) automatically scope their default policy to only allow the relevant tools — calendar presets enable calendar tools, notes presets enable note tools, etc.

Notion requires an API token, which the dashboard prompts you for during setup.

## Adding a custom server

If your server isn't in the presets, use the **custom server form** at the bottom of the Local MCP Servers section on the Connections page:

1. **Server Name** — a display name (e.g. "My Custom MCP"). This also determines the tool prefix: `my_custom_mcp_*`
2. **Command** — the executable to run (e.g. `npx`, `uvx`, `node`, `python`)
3. **Arguments** — space-separated args (e.g. `@my-org/my-mcp-server --flag`)

Click **Connect** to spawn the server and discover tools. Gatelet will show how many tools were found.

## Tool naming

Tools from local servers are prefixed with a sanitized version of the server name to avoid collisions:

| Server Name | Upstream Tool | Gatelet Tool Name |
|---|---|---|
| Apple Calendar | `list_events` | `apple_calendar_list_events` |
| Notion | `search` | `notion_search` |
| My Custom MCP | `do_thing` | `my_custom_mcp_do_thing` |

The prefix is derived from the server name: lowercased, non-alphanumeric characters replaced with underscores.

## Default policy

Local MCP servers start with a deny-all policy — no operations are allowed until you explicitly enable them:

```yaml
provider: local_mcp_apple_calendar
account: "Apple Calendar"
operations: {}
```

To enable tools, add them to the `operations` block in the policy editor:

```yaml
provider: local_mcp_apple_calendar
account: "Apple Calendar"

operations:
  list_events:
    allow: true

  get_event:
    allow: true

  create_event:
    allow: true
    constraints:
      - field: calendarName
        rule: must_equal
        value: "Personal"
```

All policy features work with local MCP servers — [constraints](/concepts/constraints/), [mutations](/concepts/mutations/), [field policies](/concepts/field-policies/), and [response filtering](/concepts/response-filtering/).

## Rediscovering tools

If the upstream MCP server adds or removes tools (e.g. after an update), click the **Rediscover** button on the connection card in the dashboard. This re-queries the server for its current tool list.

Your existing policy is preserved — new tools are deny-by-default, and removed tools' policy entries are harmlessly ignored.

## Process lifecycle

Gatelet manages the lifecycle of local MCP server processes:

- **Startup** — cached connections are restored automatically when Gatelet starts
- **Crash detection** — if a server process exits unexpectedly, Gatelet tracks the crash and re-spawns on the next tool call
- **Shutdown** — when you disconnect a server or stop Gatelet, all spawned processes are cleanly shut down

## Docker limitations

Local MCP servers communicate via stdio — the server process must run on the same machine as Gatelet. In Docker deployments:

- The MCP server command must be available inside the container
- You may need to install additional packages in your Dockerfile
- Volume mounts may be needed for servers that access local files

For most local MCP use cases, the [native host install](/deployment/native-host/) is recommended.

## Next steps

- [Policies](/concepts/policies/) — learn the policy format
- [Response Filtering](/concepts/response-filtering/) — filter tool response data
- [Content Filters](/concepts/content-filters/) — email-specific content filtering
- [Architecture](/reference/architecture/) — system design overview
