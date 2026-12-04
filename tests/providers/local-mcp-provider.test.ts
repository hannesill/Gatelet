import { describe, it, expect, vi } from 'vitest';
import { sanitizePrefix, LocalMcpProvider } from '../../src/providers/local-mcp/provider.js';
import type { DiscoveredTool } from '../../src/providers/local-mcp/provider.js';
import type { ProcessManager } from '../../src/providers/local-mcp/process-manager.js';

describe('sanitizePrefix', () => {
  it('lowercases and replaces non-alphanumeric chars', () => {
    expect(sanitizePrefix('Apple-MCP')).toBe('apple_mcp');
  });

  it('strips leading and trailing underscores', () => {
    expect(sanitizePrefix('--hello--')).toBe('hello');
  });

  it('collapses multiple special chars into single underscore', () => {
    expect(sanitizePrefix('my   cool---server')).toBe('my_cool_server');
  });

  it('handles already clean names', () => {
    expect(sanitizePrefix('apple')).toBe('apple');
  });

  it('returns empty string for non-alphanumeric input', () => {
    expect(sanitizePrefix('---')).toBe('');
  });
});

describe('LocalMcpProvider', () => {
  function makeMockProcessManager(): ProcessManager {
    return {
      getClient: vi.fn(),
      shutdown: vi.fn(),
      shutdownAll: vi.fn(),
      isRunning: vi.fn(() => false),
    } as unknown as ProcessManager;
  }

  const discoveredTools: DiscoveredTool[] = [
    {
      name: 'calendar_list',
      description: 'List calendar events',
      policyOperation: 'calendar_list',
      inputSchemaJson: {
        type: 'object',
        properties: {
          calendarId: { type: 'string', description: 'Calendar ID' },
          limit: { type: 'number' },
        },
        required: ['calendarId'],
      },
    },
    {
      name: 'notes_search',
      description: 'Search notes',
      policyOperation: 'notes_search',
      inputSchemaJson: {
        type: 'object',
        properties: {
          query: { type: 'string' },
        },
      },
    },
  ];

  it('loadCachedTools populates tools with prefixed names', () => {
    const pm = makeMockProcessManager();
    const provider = new LocalMcpProvider({
      connectionId: 'conn_test',
      name: 'Apple MCP',
      toolPrefix: 'apple_mcp',
      serverParams: { command: 'npx', args: ['@griches/apple-mcp'] },
      processManager: pm,
    });

    provider.loadCachedTools(discoveredTools);

    expect(provider.tools).toHaveLength(2);
    expect(provider.tools[0].name).toBe('apple_mcp_calendar_list');
    expect(provider.tools[0].policyOperation).toBe('calendar_list');
    expect(provider.tools[1].name).toBe('apple_mcp_notes_search');
  });

  it('generates deny-all default policy', () => {
    const pm = makeMockProcessManager();
    const provider = new LocalMcpProvider({
      connectionId: 'conn_test',
      name: 'Test',
      toolPrefix: 'test',
      serverParams: { command: 'node', args: ['server.js'] },
      processManager: pm,
    });

    provider.loadCachedTools(discoveredTools);

    expect(provider.defaultPolicyYaml).toContain('"calendar_list":');
    expect(provider.defaultPolicyYaml).toContain('allow: false');
    expect(provider.defaultPolicyYaml).toContain('"notes_search":');
  });

  it('inputSchema has correct zod types from JSON Schema', () => {
    const pm = makeMockProcessManager();
    const provider = new LocalMcpProvider({
      connectionId: 'conn_test',
      name: 'Test',
      toolPrefix: 'test',
      serverParams: { command: 'node' },
      processManager: pm,
    });

    provider.loadCachedTools(discoveredTools);

    const calendarTool = provider.tools[0];
    expect(Object.keys(calendarTool.inputSchema)).toContain('calendarId');
    expect(Object.keys(calendarTool.inputSchema)).toContain('limit');

    // calendarId is required
    expect(calendarTool.inputSchema.calendarId.isOptional()).toBe(false);
    // limit is not required
    expect(calendarTool.inputSchema.limit.isOptional()).toBe(true);
  });

  it('loadCachedTools gracefully handles unparseable JSON schema', () => {
    const pm = makeMockProcessManager();
    const provider = new LocalMcpProvider({
      connectionId: 'conn_test',
      name: 'Test',
      toolPrefix: 'test',
      serverParams: { command: 'node' },
      processManager: pm,
    });

    const badTools: DiscoveredTool[] = [{
      name: 'bad_schema',
      description: 'Tool with invalid schema',
      policyOperation: 'bad_schema',
      inputSchemaJson: {
        type: 'object',
        properties: { weird: { type: 'not_a_real_type' as any } },
      },
    }];

    // Should not throw -- falls back to empty inputSchema
    provider.loadCachedTools(badTools);
    expect(provider.tools).toHaveLength(1);
    expect(provider.tools[0].name).toBe('test_bad_schema');
  });

  it('sets provider id and displayName correctly', () => {
    const pm = makeMockProcessManager();
    const provider = new LocalMcpProvider({
      connectionId: 'conn_test',
      name: 'My Cool Server',
      toolPrefix: 'my_cool_server',
      serverParams: { command: 'node' },
      processManager: pm,
    });

    expect(provider.id).toBe('local_mcp_my_cool_server');
    expect(provider.displayName).toBe('My Cool Server');
    expect(provider.oauth).toBeUndefined();
  });

  it('execute throws for unknown tool', async () => {
    const pm = makeMockProcessManager();
    const provider = new LocalMcpProvider({
      connectionId: 'conn_test',
      name: 'Test',
      toolPrefix: 'test',
      serverParams: { command: 'node' },
      processManager: pm,
    });

    provider.loadCachedTools(discoveredTools);

    await expect(
      provider.execute('nonexistent_tool', {}, {}),
    ).rejects.toThrow('Unknown tool');
  });

  it('execute calls upstream MCP server with correct tool name', async () => {
    const mockCallTool = vi.fn().mockResolvedValue({
      content: [{ type: 'text', text: '{"events":[]}' }],
      isError: false,
    });

    const pm = makeMockProcessManager();
    (pm.getClient as any).mockResolvedValue({ callTool: mockCallTool });

    const provider = new LocalMcpProvider({
      connectionId: 'conn_test',
      name: 'Test',
      toolPrefix: 'test',
      serverParams: { command: 'node' },
      processManager: pm,
    });

    provider.loadCachedTools(discoveredTools);

    const result = await provider.execute(
      'test_calendar_list',
      { calendarId: 'primary' },
      {},
    );

    expect(mockCallTool).toHaveBeenCalledWith({
      name: 'calendar_list',
      arguments: { calendarId: 'primary' },
    });
    expect(result).toEqual({ events: [] });
  });

  it('execute throws GateletError when upstream returns error', async () => {
    const mockCallTool = vi.fn().mockResolvedValue({
      content: [{ type: 'text', text: 'Something went wrong' }],
      isError: true,
    });

    const pm = makeMockProcessManager();
    (pm.getClient as any).mockResolvedValue({ callTool: mockCallTool });

    const provider = new LocalMcpProvider({
      connectionId: 'conn_test',
      name: 'Test',
      toolPrefix: 'test',
      serverParams: { command: 'node' },
      processManager: pm,
    });

    provider.loadCachedTools(discoveredTools);

    await expect(
      provider.execute('test_calendar_list', { calendarId: 'primary' }, {}),
    ).rejects.toThrow('Something went wrong');
  });

  it('execute joins multiple text parts with newline', async () => {
    const mockCallTool = vi.fn().mockResolvedValue({
      content: [
        { type: 'text', text: 'Line 1' },
        { type: 'text', text: 'Line 2' },
        { type: 'text', text: 'Line 3' },
      ],
      isError: false,
    });

    const pm = makeMockProcessManager();
    (pm.getClient as any).mockResolvedValue({ callTool: mockCallTool });

    const provider = new LocalMcpProvider({
      connectionId: 'conn_test',
      name: 'Test',
      toolPrefix: 'test',
      serverParams: { command: 'node' },
      processManager: pm,
    });

    provider.loadCachedTools(discoveredTools);

    const result = await provider.execute('test_calendar_list', {}, {});
    expect(result).toBe('Line 1\nLine 2\nLine 3');
  });

  it('execute returns raw content array when no text parts exist', async () => {
    const mockCallTool = vi.fn().mockResolvedValue({
      content: [{ type: 'image', data: 'base64...' }],
      isError: false,
    });

    const pm = makeMockProcessManager();
    (pm.getClient as any).mockResolvedValue({ callTool: mockCallTool });

    const provider = new LocalMcpProvider({
      connectionId: 'conn_test',
      name: 'Test',
      toolPrefix: 'test',
      serverParams: { command: 'node' },
      processManager: pm,
    });

    provider.loadCachedTools(discoveredTools);

    const result = await provider.execute('test_calendar_list', {}, {});
    expect(result).toEqual([{ type: 'image', data: 'base64...' }]);
  });

  it('execute throws GateletError with default message when upstream error has no text', async () => {
    const mockCallTool = vi.fn().mockResolvedValue({
      content: [{ type: 'image', data: 'error-image' }],
      isError: true,
    });

    const pm = makeMockProcessManager();
    (pm.getClient as any).mockResolvedValue({ callTool: mockCallTool });

    const provider = new LocalMcpProvider({
      connectionId: 'conn_test',
      name: 'Test',
      toolPrefix: 'test',
      serverParams: { command: 'node' },
      processManager: pm,
    });

    provider.loadCachedTools(discoveredTools);

    await expect(
      provider.execute('test_calendar_list', {}, {}),
    ).rejects.toThrow('Upstream MCP server returned an error');
  });

  it('execute returns raw text when response is not valid JSON', async () => {
    const mockCallTool = vi.fn().mockResolvedValue({
      content: [{ type: 'text', text: 'not json' }],
      isError: false,
    });

    const pm = makeMockProcessManager();
    (pm.getClient as any).mockResolvedValue({ callTool: mockCallTool });

    const provider = new LocalMcpProvider({
      connectionId: 'conn_test',
      name: 'Test',
      toolPrefix: 'test',
      serverParams: { command: 'node' },
      processManager: pm,
    });

    provider.loadCachedTools(discoveredTools);

    const result = await provider.execute('test_calendar_list', {}, {});
    expect(result).toBe('not json');
  });
});
