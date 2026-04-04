<p align="center">
  <img src="assets/logo.png" alt="Gatelet" width="120" height="120" />
</p>

<h1 align="center">Gatelet</h1>

<p align="center">
  <strong>Fine-grained account access for your agents.</strong><br/>
  A self-hosted MCP proxy that gives you full control over how your agents can access your mails, calendars, and local MCP servers.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/tests-passing-brightgreen?style=flat-square" alt="Tests Passing" />
  <a href="https://github.com/hannesill/Gatelet/blob/main/LICENSE"><img src="https://img.shields.io/github/license/hannesill/Gatelet?color=blue&style=flat-square" alt="MIT License" /></a>
  <a href="https://github.com/hannesill/Gatelet/pkgs/container/gatelet"><img src="https://img.shields.io/badge/GHCR-gatelet-2496ED?style=flat-square&logo=docker&logoColor=white" alt="GHCR" /></a>
  <img src="https://img.shields.io/badge/macOS-supported-000000?style=flat-square&logo=apple&logoColor=white" alt="macOS" />
  <img src="https://img.shields.io/badge/Linux-supported-FCC624?style=flat-square&logo=linux&logoColor=black" alt="Linux" />
  <img src="https://img.shields.io/badge/Windows-supported-0078D6?style=flat-square&logo=windows11&logoColor=white" alt="Windows" />
</p>

<p align="center">
  <a href="https://gatelet.dev">Website</a> · <a href="https://gatelet.dev/intro">Docs</a> · <a href="https://github.com/hannesill/Gatelet/issues">Issues</a>
</p>

---

Gatelet is a self-hosted MCP permission proxy that sits between your AI agent and your services — cloud accounts and local MCP servers alike. It enforces fine-grained YAML policies including payload mutation and response filtering.

Your agent connects via a policy-enforced MCP endpoint and can only perform operations the policy allows. Operations not listed are denied. Denied tools are invisible — the agent never knows they exist.

## How It Works

<p align="center">
  <img src="assets/gatelet-architecture.png" alt="Gatelet System Architecture" width="700" />
</p>

1. Connect your services — cloud accounts (Google, Microsoft) via OAuth, or local MCP servers with one click — in the admin dashboard on `:4001`
2. Write YAML policies that define what the agent can do
3. Agent connects to `:4000/mcp` with an API key — sees only allowed tools
4. Each tool call is validated against constraints, mutations are applied, responses are filtered, then returned
5. Every call is audit-logged with parameters, result, and timing

## Quick Start

### macOS / Linux (recommended)

```bash
curl -fsSL https://gatelet.dev/install-host.sh | bash
```

This installs Gatelet as a system service under a dedicated OS user (`_gatelet` on macOS, `gatelet` on Linux). The admin token, database, and credentials are stored in a directory only that user can read — your agent literally cannot access them via file permissions.

### Windows / Docker

```bash
# Windows (PowerShell)
powershell -ExecutionPolicy ByPass -Command "iex (iwr -UseBasicParsing https://gatelet.dev/install.ps1)"

# macOS / Linux (Docker alternative)
curl -fsSL https://gatelet.dev/install.sh | sh
```

The Docker installer is the only option on Windows and works well for sandboxed agents that run inside Docker containers. However, agents with host access (like Claude Code) can use `docker exec` to read secrets from inside the container — see [Security Model](#security-model) for details.

### After installation

```
open http://localhost:4001   # paste the admin token to log in
```

The dashboard walks you through setup: generate an API key, connect your accounts via OAuth, copy the MCP config into your agent. Built-in OAuth credentials are included so you don't need to register your own app.

> **Note:** The built-in OAuth credentials are not yet verified by Google or Microsoft. You'll see an "unverified app" warning during sign-in — this is expected. Gatelet is fully self-hosted: all tokens are stored locally on your machine, encrypted at rest. The built-in credentials do not give the publisher any access to your data. To avoid the warning, register your own OAuth app under **Settings > Integrations** in the dashboard.

## Updating

**Native host:** Re-run the install script — it preserves your data directory and admin token.

**Docker:** The install script includes [Watchtower](https://containrrr.dev/watchtower/) for automatic updates (checked every 5 minutes). To update manually:

```bash
cd ~/.gatelet && docker compose pull && docker compose up -d
```

Your data is preserved across updates in both modes.

## Supported Providers

### Cloud Services

| Provider | Tools | Built-in OAuth |
|---|---|---|
| Google Calendar | list calendars, list/get/create/update events | Yes |
| Outlook Calendar | list calendars, list/get/create/update events | Yes |
| Gmail | search, read, create draft, list drafts, send, reply, label, archive, move, list labels | Yes |
| Outlook Mail | search, read, create draft, list drafts, send, reply, categorize, archive, move, flag, list folders | Yes |

No delete operations are implemented for any cloud provider. Absence of code is the strongest guarantee.

### Local MCP Servers

Connect any stdio-based MCP server through Gatelet. The dashboard includes one-click presets for popular servers:

| Server | Platform | Command |
|---|---|---|
| Apple Mail | macOS | `uvx mcp-apple-mail` |
| Apple Calendar | macOS | `npx apple-mcp@latest` |
| Apple Notes | macOS | `npx apple-mcp@latest` |
| Apple Reminders | macOS | `npx apple-mcp@latest` |
| Notion | All | `npx @notionhq/notion-mcp-server` |

You can also connect any custom MCP server by providing a command and arguments. All policy features (constraints, mutations, field policies, response filtering) work with local servers.

## Supported Agents

The admin dashboard can install Gatelet's MCP config directly into your agent's configuration file:

| Agent | Config file |
|---|---|
| OpenClaw | `~/.openclaw/config.json` |
| Claude Code | `~/.claude.json` |
| Gemini CLI | `~/.gemini/settings.json` |
| Codex | `~/.codex/config.toml` |

Or configure any MCP-compatible agent manually — point it at `http://gatelet:4000/mcp` (Docker network) or `http://localhost:4000/mcp` (local) with a Bearer token.

## Policies

Policies are YAML files that define what an agent can do with a connected account. Here's an example:

```yaml
provider: google_calendar
account: me@gmail.com

operations:
  list_calendars:
    allow: true

  list_events:
    allow: true
    response_policy:
      denied_fields: [attendees]
      redact_patterns:
        - pattern: "\\b\\d{3}-\\d{3}-\\d{4}\\b"
          replace: "[PHONE]"

  create_event:
    allow: true
    constraints:
      - field: calendarId
        rule: must_equal
        value: "primary"
    mutations:
      - field: attendees
        action: set
        value: []
      - field: visibility
        action: set
        value: "private"

  # update_event: not listed → denied by default
  # delete_event: not implemented in code → impossible
```

### Constraints

Validate input fields before the call is made. If a constraint is violated, the call is rejected with a message showing expected vs actual values — so the agent can self-correct.

| Rule | Description |
|---|---|
| `must_equal` | Field must exactly match the given value |
| `must_be_one_of` | Field must be one of the values in the given array |
| `must_not_be_empty` | Field must not be null, empty, or whitespace |
| `must_match` | Field must fully match a regex pattern (JavaScript syntax, case-sensitive) |

### Mutations

Modify fields before sending upstream. The agent never knows. Use these to strip attendees, force private visibility, or set default values.

| Action | Description |
|---|---|
| `set` | Set the field to a given value (supports nested paths via dot notation, e.g. `start.timeZone`) |
| `cap` | Clamp a numeric field to a maximum value — the agent can request fewer, but never more |
| `delete` | Remove the field entirely |

### Response Filtering

Filter and redact sensitive data in tool responses before they reach the agent:

```yaml
list_events:
  allow: true
  response_policy:
    denied_fields: [attendees, conferenceData]
    redact_patterns:
      - pattern: "\\b\\d{3}-\\d{3}-\\d{4}\\b"
        replace: "[PHONE]"
```

`allowed_fields` / `denied_fields` control which top-level fields are included. `redact_patterns` apply regex find-and-replace recursively through all string values. Works with all providers — cloud and local.

### Field Policies

Operations can optionally restrict which fields the agent is allowed to send:

```yaml
create_event:
  allow: true
  allowed_fields: [calendarId, summary, start, end]   # only these fields accepted
  # or:
  denied_fields: [attendees, guestsCanInviteOthers]    # these fields stripped
```

`allowed_fields` is a whitelist — all other fields are stripped. `denied_fields` is a blacklist — listed fields are stripped. Use one or the other (not both).

## Email Content Filters

Gmail and Outlook Mail's `search` and `read_message` operations run messages through a content filter pipeline before returning them to the agent. Filters are configured as `guards` in the policy YAML.

### Filter Pipeline

Messages pass through three stages in order:

1. **Subject blocking** — If the subject contains any blocked pattern, the entire message is blocked
2. **Sender domain blocking** — If the sender's email domain matches, blocked
3. **PII redaction** — Regex patterns replace sensitive data in the message body

Blocked messages return a notice — the agent knows the message exists but cannot read its content.

<details>
<summary><strong>Default blocked subjects</strong></summary>

`password reset` · `reset your password` · `verification code` · `security code` · `two-factor` · `2FA` · `one-time password` · `one-time pin` · `one-time code` · `OTP` · `sign-in attempt` · `login alert` · `security alert` · `confirm your identity` · `einmalcode` · `sicherheitswarnung` · `sicherheitscode`

</details>

<details>
<summary><strong>Default blocked sender domains</strong></summary>

`accounts.google.com` · `accountprotection.microsoft.com`

</details>

<details>
<summary><strong>Default PII redaction</strong></summary>

| What | Example | Replaced with |
|---|---|---|
| Social Security Number | `123-45-6789` | `[REDACTED-SSN]` |
| Credit card (4x4) | `4111 1111 1111 1111` | `[REDACTED-CC]` |
| Credit card (Amex) | `3782 822463 10005` | `[REDACTED-CC]` |
| CVV code | `CVV: 123` | `CVV [REDACTED]` |
| Passport number | `C12345678` | `[REDACTED-PASSPORT]` |
| Bank routing number | `routing: 021000021` | `routing [REDACTED]` |
| Bank account number | `account: 12345678901` | `account [REDACTED]` |

Prices, dates, order numbers, tracking numbers, phone numbers, flight numbers, ZIP codes, and confirmation codes are **not redacted** — agents need these to be useful.

</details>

### Customizing Filters

Edit the policy YAML for any Gmail or Outlook Mail connection in the admin dashboard:

```yaml
operations:
  search:
    allow: true
    guards:
      block_subjects:
        - my custom blocked subject
      block_sender_domains:
        - spam-domain.com
      redact_patterns:
        - pattern: "\\bSECRET-\\d+\\b"
          replace: "[REDACTED]"

  read_message:
    allow: true
    guards:
      block_subjects:
        - my custom blocked subject
      block_sender_domains:
        - spam-domain.com
      redact_patterns:
        - pattern: "\\bSECRET-\\d+\\b"
          replace: "[REDACTED]"
```

Patterns use JavaScript regex syntax with case-insensitive and global flags.

## Security Model

| Principle | How |
|---|---|
| **Two trust domains** | Agent-facing (`:4000`) and admin-facing (`:4001`) are separate servers on separate ports |
| **Deny by default** | Operations not listed in a policy are denied |
| **Hidden denied tools** | Agents never see tools they can't use — they don't know they exist |
| **Defense in depth** | Dangerous operations (calendar delete) are not implemented as code. Responses are filtered before reaching the agent |
| **Encryption at rest** | Master key derived from admin token via HKDF-SHA256; credentials encrypted with XSalsa20-Poly1305 (libsodium) |
| **HTTP transport only** | Gatelet is never a child process of the agent — no shared memory, no stdio |
| **Audit everything** | Every tool call logged with original params, mutated params, result, and timing |
| **Payload mutation** | Even when an operation is allowed, mutations can strip or override fields before the upstream call |
| **Rate limiting** | Failed auth attempts (admin and API key) are rate-limited per IP (10 per minute) |

### Agent Isolation

The native host install provides the strongest isolation. Gatelet runs as a dedicated system user with its data directory restricted to mode `700` — the agent (running as your normal user) cannot read the admin token, database, or stored credentials. This is enforced by Unix file permissions.

Docker provides weaker isolation against host-based agents. While the admin token is stored in a root-owned directory on the host, any agent with Docker CLI access (which most unsandboxed agents like Claude Code have) can read secrets from inside the container via `docker exec`. Docker is still effective for agents that run inside containers on the Docker network.

| Deployment | Agent type | Admin token protected? |
|---|---|---|
| **Native host** | Any host agent | Yes — wrong user, mode 700 |
| **Docker** | Sandboxed (in container) | Yes — port 4001 not on internal network |
| **Docker** | Host agent without Docker CLI | Yes — root-owned token file |
| **Docker** | Host agent with Docker CLI | No — `docker exec` can read secrets |

### Why Not a CLI?

Many MCPs are thin API wrappers that would be better as CLIs invoked by agent skills. Gatelet is not one of them — it's a security boundary, not a tool.

- **Network isolation is the point.** Gatelet runs as a separate HTTP service, never as a child process. A CLI runs inside the agent's sandbox, sharing filesystem and process access.
- **Tool visibility requires protocol-level control.** Gatelet only registers allowed tools in MCP — denied tools don't exist. A CLI can only return "not found" errors after the fact, leaking what operations exist.
- **Credentials never touch the agent process.** OAuth tokens live in Gatelet's encrypted database, accessed only over HTTP.
- **Transparent policy enforcement.** The agent calls `gmail_search` thinking it's talking to Gmail. Gatelet silently applies mutations, strips fields, and audits everything.

## Configuration

| Variable | Default | Description |
|---|---|---|
| `GATELET_MCP_PORT` | `4000` | MCP server port (agent-facing) |
| `GATELET_ADMIN_PORT` | `4001` | Admin API port (human-facing) |
| `GATELET_DATA_DIR` | `~/.gatelet/data` | SQLite database location |
| `GATELET_ADMIN_TOKEN` | auto-generated | Admin dashboard token |
| `GATELET_TRUST_PROXY` | — | Set to any value to trust `X-Forwarded-For` for client IP extraction (required behind a reverse proxy) |

OAuth credentials can be configured through the admin dashboard under Settings > Integrations.

## Docker

The Docker install script sets up Docker Compose in `~/.gatelet/`. The `docker-compose.yml` uses two networks for isolation:

- **gatelet-internal** — Other containers (your agent) connect to Gatelet on `:4000`. Not published to the host.
- **gatelet-egress** — Allows Gatelet to reach external APIs (Google, Microsoft).

Admin port is bound to `127.0.0.1` only — not accessible from the network.

> **Note:** Docker cannot protect secrets from agents with Docker CLI access (`docker exec` can read any file inside the container). Use the [native host install](#quick-start) for environments where agents have host-level access.

To build from source:

```bash
npm run docker:build
docker compose up -d
```

## Development

```bash
npm install
npm run dev          # Start API + dashboard (Vite dev server)
npm test             # Run tests (vitest)
npm run test:watch   # Watch mode
npm run build        # Build dashboard + API (tsup → dist/)
npm start            # Run production build
```

### Doctor

Health checks for verifying your setup:

```bash
gatelet doctor          # Run all checks
gatelet doctor --fix    # Auto-fix what's fixable
gatelet doctor --json   # Machine-readable output

# Or via npm scripts during development:
npm run doctor
npm run doctor:fix
```

### Project Structure

```
src/
  admin/       Admin API + routes (Hono on :4001)
  db/          SQLite + encrypted credential storage (libsodium)
  doctor/      Health checks (CLI + admin API)
  mcp/         MCP server (raw HTTP on :4000, Streamable HTTP transport)
  policy/      Policy engine (pure functions, no side effects)
  providers/   Provider implementations
    google-calendar/    Google Calendar via googleapis
    outlook-calendar/   Outlook Calendar via Microsoft Graph
    gmail/              Gmail via googleapis
    outlook-mail/       Outlook Mail via Microsoft Graph
    google/             Shared Google OAuth helpers
    microsoft/          Shared Microsoft Graph helpers
    email/              Shared email types, content filters, HTML stripping
    local-mcp/          Local MCP server proxy (stdio transport, process management)
  config.ts    Environment variable config
  index.ts     Entry point
  cli.ts       CLI entry point (gatelet, gatelet doctor)
dashboard/     Admin dashboard (React, Vite, Tailwind)
website/       Landing page (Astro, gatelet.dev)
```

## Contributing

We welcome community contributions — especially new providers! Gatelet's provider architecture is designed to be extended: each provider is a self-contained module implementing a common `Provider` interface, and the policy engine, MCP registration, OAuth flow, and audit logging all work generically off that interface.

See the **[Creating a Provider](https://gatelet.dev/reference/creating-a-provider/)** guide for a full walkthrough – from defining tools and policies to wiring up the dashboard and writing tests.

Some provider ideas I'd love to see:

- More mail and calendar providers
- Team communication platforms like Slack, Teams, Discord
- Task and project management tools like Todoist, Asana, ...
- Development tools like Linear
- ...

If you're building a provider, feel free to open a draft PR early. I am happy to help with design questions and review.

## License

[MIT](LICENSE)
