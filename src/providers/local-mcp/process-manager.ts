import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

export interface ServerParams {
  command: string;
  args?: string[];
  env?: Record<string, string>;
}

interface ManagedProcess {
  client: Client;
  transport: StdioClientTransport;
  crashCount: number;
  lastUsed: number;
}

export class ProcessManager {
  private processes = new Map<string, ManagedProcess>();
  private starting = new Map<string, Promise<ManagedProcess>>();

  async getClient(connectionId: string, serverParams: ServerParams): Promise<Client> {
    const existing = this.processes.get(connectionId);
    if (existing) {
      existing.lastUsed = Date.now();
      return existing.client;
    }

    // Prevent duplicate spawns with a per-connection mutex
    const inProgress = this.starting.get(connectionId);
    if (inProgress) {
      const managed = await inProgress;
      return managed.client;
    }

    const startPromise = this.spawn(connectionId, serverParams);
    this.starting.set(connectionId, startPromise);

    try {
      const managed = await startPromise;
      return managed.client;
    } finally {
      this.starting.delete(connectionId);
    }
  }

  private async spawn(connectionId: string, serverParams: ServerParams): Promise<ManagedProcess> {
    const transport = new StdioClientTransport({
      command: serverParams.command,
      args: serverParams.args,
      env: serverParams.env,
      stderr: 'pipe',
    });

    const client = new Client(
      { name: 'gatelet', version: '1.0.0' },
    );

    transport.onclose = () => {
      const managed = this.processes.get(connectionId);
      if (managed && managed.transport === transport) {
        managed.crashCount++;
        this.processes.delete(connectionId);
      }
    };

    await client.connect(transport);

    const managed: ManagedProcess = {
      client,
      transport,
      crashCount: 0,
      lastUsed: Date.now(),
    };

    this.processes.set(connectionId, managed);
    return managed;
  }

  async shutdown(connectionId: string): Promise<void> {
    const managed = this.processes.get(connectionId);
    if (managed) {
      this.processes.delete(connectionId);
      await managed.client.close().catch(() => {});
    }
  }

  async shutdownAll(): Promise<void> {
    const ids = Array.from(this.processes.keys());
    await Promise.all(ids.map(id => this.shutdown(id)));
  }

  isRunning(connectionId: string): boolean {
    return this.processes.has(connectionId);
  }
}
