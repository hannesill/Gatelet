import type { Provider, ToolDefinition } from '../types.js';
import type { ProcessManager, ServerParams } from './process-manager.js';
import { jsonSchemaPropertiesToZod, type JsonSchemaProperty } from './json-schema-to-zod.js';
import { GateletError } from '../gatelet-error.js';

export interface DiscoveredTool {
  name: string;
  description: string;
  policyOperation: string;
  inputSchemaJson: {
    type: string;
    properties?: Record<string, unknown>;
    required?: string[];
  };
}

export class LocalMcpProvider implements Provider {
  id: string;
  displayName: string;
  tools: ToolDefinition[] = [];
  defaultPolicyYaml: string;
  presets = undefined;
  oauth = undefined;

  private toolPrefix: string;
  private toolNameMap = new Map<string, string>(); // prefixed -> upstream
  private serverParams: ServerParams;
  private processManager: ProcessManager;
  private connectionId: string;

  setConnectionId(id: string): void {
    this.connectionId = id;
  }

  constructor(opts: {
    connectionId: string;
    name: string;
    toolPrefix: string;
    serverParams: ServerParams;
    processManager: ProcessManager;
  }) {
    this.connectionId = opts.connectionId;
    this.toolPrefix = opts.toolPrefix;
    this.serverParams = opts.serverParams;
    this.processManager = opts.processManager;
    this.id = `local_mcp_${opts.toolPrefix}`;
    this.displayName = opts.name;
    this.defaultPolicyYaml = `provider: ${this.id}\naccount: local\noperations: {}\n`;
  }

  loadCachedTools(discovered: DiscoveredTool[]): void {
    this.tools = [];
    this.toolNameMap.clear();

    for (const dt of discovered) {
      const prefixedName = `${this.toolPrefix}_${dt.name}`;
      let inputSchema: Record<string, import('zod').ZodTypeAny>;
      try {
        inputSchema = jsonSchemaPropertiesToZod(
          (dt.inputSchemaJson.properties ?? {}) as Record<string, JsonSchemaProperty>,
          dt.inputSchemaJson.required,
        );
      } catch {
        inputSchema = {};
      }

      this.tools.push({
        name: prefixedName,
        description: dt.description,
        policyOperation: dt.policyOperation,
        inputSchema,
      });
      this.toolNameMap.set(prefixedName, dt.name);
    }

    this.defaultPolicyYaml = this.generateDefaultPolicy(discovered);
  }

  async discoverTools(): Promise<{ tools: ToolDefinition[]; discovered: DiscoveredTool[] }> {
    const client = await this.processManager.getClient(this.connectionId, this.serverParams);
    const result = await client.listTools();

    const discovered: DiscoveredTool[] = result.tools.map(t => ({
      name: t.name,
      description: t.description ?? '',
      policyOperation: t.name,
      inputSchemaJson: t.inputSchema as DiscoveredTool['inputSchemaJson'],
    }));

    this.loadCachedTools(discovered);
    return { tools: this.tools, discovered };
  }

  async execute(
    toolName: string,
    params: Record<string, unknown>,
    _credentials: Record<string, unknown>,
    _guards?: Record<string, unknown>,
    _connectionSettings?: Record<string, unknown>,
  ): Promise<unknown> {
    const upstreamName = this.toolNameMap.get(toolName);
    if (!upstreamName) {
      throw new GateletError(`Unknown tool: ${toolName}`);
    }

    const client = await this.processManager.getClient(this.connectionId, this.serverParams);

    const result = await client.callTool({
      name: upstreamName,
      arguments: params,
    });

    const content = result.content as Array<{ type: string; text?: string }>;

    if (result.isError) {
      const errorText = content
        .filter(c => c.type === 'text' && c.text)
        .map(c => c.text!)
        .join('\n');
      throw new GateletError(errorText || 'Upstream MCP server returned an error');
    }

    // Extract text content and parse as JSON if possible
    const textParts = content
      .filter(c => c.type === 'text' && c.text)
      .map(c => c.text!);

    if (textParts.length === 1) {
      try {
        return JSON.parse(textParts[0]);
      } catch {
        return textParts[0];
      }
    }

    return textParts.length > 0 ? textParts.join('\n') : result.content;
  }

  private generateDefaultPolicy(discovered: DiscoveredTool[]): string {
    const lines = [
      `provider: ${this.id}`,
      'account: local',
      'operations:',
    ];
    for (const dt of discovered) {
      lines.push(`  "${dt.policyOperation}":`);
      lines.push('    allow: false');
    }
    return lines.join('\n') + '\n';
  }
}

export function sanitizePrefix(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}
