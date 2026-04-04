import { ProcessManager } from './process-manager.js';

let processManager: ProcessManager | null = null;

export function getProcessManager(): ProcessManager {
  if (!processManager) {
    processManager = new ProcessManager();
  }
  return processManager;
}

export async function shutdownProcessManager(): Promise<void> {
  if (processManager) {
    await processManager.shutdownAll();
    processManager = null;
  }
}
