import { useState } from 'react';
import { api } from '../api';
import { useToast } from '../hooks/useToast';
import { Loader2, Plus } from 'lucide-react';
import { AppleLogo, NotionLogo } from './ProviderLogos';
import type { McpPreset } from '../lib/mcp-presets';
import { generateScopedPolicy, presetToProviderId } from '../lib/mcp-presets';

const PRESET_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  'apple-mail': AppleLogo,
  'apple-calendar': AppleLogo,
  'apple-notes': AppleLogo,
  'apple-reminders': AppleLogo,
  'notion': NotionLogo,
};

interface Props {
  preset: McpPreset;
  onConnected: () => void;
  disabled?: boolean;
}

export function PresetCard({ preset, onConnected, disabled }: Props) {
  const [connecting, setConnecting] = useState(false);
  const [showEnv, setShowEnv] = useState(false);
  const [envValues, setEnvValues] = useState<Record<string, string>>({});
  const { toast } = useToast();

  const Icon = PRESET_ICONS[preset.id] ?? Plus;

  async function handleConnect() {
    // If preset needs env vars and they haven't been filled yet, show the form
    if (preset.envVars?.length && !showEnv) {
      setShowEnv(true);
      return;
    }

    // Validate required env vars
    if (preset.envVars?.length) {
      const missing = preset.envVars.find(v => !envValues[v.key]?.trim());
      if (missing) {
        toast(`${missing.label} is required`, 'error');
        return;
      }
    }

    setConnecting(true);
    try {
      const parsedArgs = preset.args.trim() ? preset.args.trim().split(/\s+/) : undefined;
      const env = preset.envVars?.length
        ? Object.fromEntries(preset.envVars.map(v => [v.key, envValues[v.key].trim()]))
        : undefined;

      const result = await api.createLocalMcpConnection(preset.name, preset.command, parsedArgs, env);
      const connectionId = (result.connection as any).id as string;

      // Apply scoped policy if preset defines one
      if (preset.policyScope?.length && result.tools.length > 0) {
        const providerId = presetToProviderId(preset.name);
        const yaml = generateScopedPolicy(providerId, preset.name, result.tools, preset.policyScope);
        await api.savePolicy(connectionId, yaml);
      }

      toast(`Connected! Discovered ${result.toolCount} tool${result.toolCount === 1 ? '' : 's'}`);
      setShowEnv(false);
      setEnvValues({});
      onConnected();
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setConnecting(false);
    }
  }

  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 transition-all dark:border-white/10 dark:bg-zinc-800/50">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400">
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-zinc-900 dark:text-white">{preset.name}</p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{preset.description}</p>
        </div>
        <button
          onClick={handleConnect}
          disabled={connecting || disabled}
          className="flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white transition-all hover:bg-violet-500 disabled:opacity-50"
        >
          {connecting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Connecting...
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              Add
            </>
          )}
        </button>
      </div>

      {showEnv && preset.envVars && (
        <div className="mt-3 space-y-2 border-t border-zinc-100 pt-3 dark:border-white/5">
          {preset.envVars.map(v => (
            <div key={v.key}>
              <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                {v.label}
              </label>
              <input
                type="text"
                value={envValues[v.key] ?? ''}
                onChange={e => setEnvValues(prev => ({ ...prev, [v.key]: e.target.value }))}
                placeholder={v.placeholder}
                className="w-full rounded-lg border-0 bg-zinc-50 px-3 py-2 text-sm font-mono text-zinc-900 ring-1 ring-zinc-200 focus:outline-none focus:ring-2 focus:ring-violet-500 dark:bg-zinc-800 dark:text-white dark:ring-white/10"
                autoFocus
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
