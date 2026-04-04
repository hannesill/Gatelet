import { listConnections, getConnectionSettings, getConnectionWithCredentials } from '../../db/connections.js';
import { registerProvider } from '../registry.js';
import { LocalMcpProvider } from './provider.js';
import type { DiscoveredTool } from './provider.js';
import type { ServerParams } from './process-manager.js';
import { getProcessManager } from './lifecycle.js';

export function loadCachedLocalMcpProviders(): void {
  const connections = listConnections().filter(c => c.provider_id.startsWith('local_mcp_'));
  const pm = getProcessManager();

  for (const conn of connections) {
    const settings = getConnectionSettings(conn.id) as {
      discoveredTools?: DiscoveredTool[];
      toolPrefix?: string;
    };

    if (!settings.discoveredTools || !settings.toolPrefix) {
      continue;
    }

    const connWithCreds = getConnectionWithCredentials(conn.id);
    if (!connWithCreds) continue;

    const serverParams = connWithCreds.credentials as unknown as ServerParams;
    if (!serverParams.command) continue;

    const provider = new LocalMcpProvider({
      connectionId: conn.id,
      name: conn.account_name,
      toolPrefix: settings.toolPrefix,
      serverParams,
      processManager: pm,
    });

    provider.loadCachedTools(settings.discoveredTools);
    registerProvider(provider);
  }
}
