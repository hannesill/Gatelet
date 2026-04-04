import { isMacOS } from './platform';

export interface McpPreset {
  id: string;
  name: string;
  description: string;
  command: string;
  args: string;
  platform: 'macos' | 'all';
  envVars?: { key: string; label: string; placeholder: string }[];
  /** Tool name substrings to allow. If absent, all discovered tools are allowed. */
  policyScope?: string[];
}

export const MCP_PRESETS: McpPreset[] = [
  {
    id: 'apple-mail',
    name: 'Apple Mail',
    description: 'Read emails, search inbox, manage drafts — read-only by default',
    command: 'uvx',
    args: 'mcp-apple-mail --read-only',
    platform: 'macos',
  },
  {
    id: 'apple-calendar',
    name: 'Apple Calendar',
    description: 'View and manage calendar events via AppleScript',
    command: 'npx',
    args: 'apple-mcp@latest',
    platform: 'macos',
    policyScope: ['calendar'],
  },
  {
    id: 'apple-notes',
    name: 'Apple Notes',
    description: 'Search, read, and create notes via AppleScript',
    command: 'npx',
    args: 'apple-mcp@latest',
    platform: 'macos',
    policyScope: ['note'],
  },
  {
    id: 'apple-reminders',
    name: 'Apple Reminders',
    description: 'Manage reminders and lists via AppleScript',
    command: 'npx',
    args: 'apple-mcp@latest',
    platform: 'macos',
    policyScope: ['reminder'],
  },
  {
    id: 'notion',
    name: 'Notion',
    description: 'Search, read, and update Notion pages and databases',
    command: 'npx',
    args: '@notionhq/notion-mcp-server',
    platform: 'all',
    envVars: [
      { key: 'NOTION_TOKEN', label: 'Notion API Token', placeholder: 'ntn_...' },
    ],
  },
];

export function getAvailablePresets(): McpPreset[] {
  const mac = isMacOS();
  return MCP_PRESETS.filter(p => p.platform === 'all' || (p.platform === 'macos' && mac));
}

/**
 * Build a provider ID from a preset name, matching the backend's sanitizePrefix logic.
 * e.g. "Apple Calendar" → "local_mcp_apple_calendar"
 */
export function presetToProviderId(presetName: string): string {
  const prefix = presetName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  return `local_mcp_${prefix}`;
}

/**
 * Generate a scoped policy YAML that allows only tools matching any of the given prefixes.
 */
export function generateScopedPolicy(
  providerId: string,
  accountName: string,
  tools: string[],
  allowPrefixes: string[],
): string {
  const lines = [
    `provider: ${providerId}`,
    `account: "${accountName}"`,
    'operations:',
  ];
  for (const tool of tools) {
    const allowed = allowPrefixes.some(prefix => tool.toLowerCase().includes(prefix));
    lines.push(`  ${tool}:`);
    lines.push(`    allow: ${allowed}`);
  }
  return lines.join('\n') + '\n';
}
