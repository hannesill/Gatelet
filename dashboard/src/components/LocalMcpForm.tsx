import { useState } from 'react';
import { api } from '../api';
import { useToast } from '../hooks/useToast';
import { Plus, Loader2, X } from 'lucide-react';

interface Props {
  onCreated: () => void;
}

export function LocalMcpForm({ onCreated }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [name, setName] = useState('');
  const [command, setCommand] = useState('');
  const [args, setArgs] = useState('');
  const [envPairs, setEnvPairs] = useState<{ key: string; value: string }[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const { toast } = useToast();

  function addEnvPair() {
    setEnvPairs(prev => [...prev, { key: '', value: '' }]);
  }

  function updateEnvPair(index: number, field: 'key' | 'value', val: string) {
    setEnvPairs(prev => prev.map((p, i) => i === index ? { ...p, [field]: val } : p));
  }

  function removeEnvPair(index: number) {
    setEnvPairs(prev => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !command.trim()) return;

    setSubmitting(true);
    try {
      const parsedArgs = args.trim() ? args.trim().split(/\s+/) : undefined;
      const env = envPairs.length > 0
        ? Object.fromEntries(envPairs.filter(p => p.key.trim()).map(p => [p.key.trim(), p.value]))
        : undefined;
      const result = await api.createLocalMcpConnection(name.trim(), command.trim(), parsedArgs, env);
      toast(`Connected! Discovered ${result.toolCount} tool${result.toolCount === 1 ? '' : 's'}`);
      setName('');
      setCommand('');
      setArgs('');
      setEnvPairs([]);
      setExpanded(false);
      onCreated();
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  if (!expanded) {
    return (
      <button
        onClick={() => setExpanded(true)}
        className="flex items-center gap-2 rounded-xl border-2 border-dashed border-zinc-200 px-4 py-3 text-sm font-medium text-zinc-500 transition-all hover:border-violet-300 hover:text-violet-600 dark:border-zinc-700 dark:text-zinc-400 dark:hover:border-violet-500/40 dark:hover:text-violet-400"
      >
        <Plus className="h-4 w-4" />
        Add Custom MCP Server
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-white/10 dark:bg-zinc-800/50">
      <div>
        <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
          Server Name
        </label>
        <input
          type="text"
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="e.g. Apple MCP"
          className="w-full rounded-lg border-0 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 ring-1 ring-zinc-200 focus:outline-none focus:ring-2 focus:ring-violet-500 dark:bg-zinc-800 dark:text-white dark:ring-white/10"
          required
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
          Command
        </label>
        <input
          type="text"
          value={command}
          onChange={e => setCommand(e.target.value)}
          placeholder="e.g. npx"
          className="w-full rounded-lg border-0 bg-zinc-50 px-3 py-2 text-sm font-mono text-zinc-900 ring-1 ring-zinc-200 focus:outline-none focus:ring-2 focus:ring-violet-500 dark:bg-zinc-800 dark:text-white dark:ring-white/10"
          required
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
          Arguments <span className="font-normal text-zinc-400">(space-separated)</span>
        </label>
        <input
          type="text"
          value={args}
          onChange={e => setArgs(e.target.value)}
          placeholder="e.g. @griches/apple-mcp"
          className="w-full rounded-lg border-0 bg-zinc-50 px-3 py-2 text-sm font-mono text-zinc-900 ring-1 ring-zinc-200 focus:outline-none focus:ring-2 focus:ring-violet-500 dark:bg-zinc-800 dark:text-white dark:ring-white/10"
        />
      </div>

      {envPairs.length > 0 && (
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            Environment Variables
          </label>
          {envPairs.map((pair, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type="text"
                value={pair.key}
                onChange={e => updateEnvPair(i, 'key', e.target.value)}
                placeholder="KEY"
                className="w-1/3 rounded-lg border-0 bg-zinc-50 px-3 py-2 text-sm font-mono text-zinc-900 ring-1 ring-zinc-200 focus:outline-none focus:ring-2 focus:ring-violet-500 dark:bg-zinc-800 dark:text-white dark:ring-white/10"
              />
              <input
                type="text"
                value={pair.value}
                onChange={e => updateEnvPair(i, 'value', e.target.value)}
                placeholder="value"
                className="flex-1 rounded-lg border-0 bg-zinc-50 px-3 py-2 text-sm font-mono text-zinc-900 ring-1 ring-zinc-200 focus:outline-none focus:ring-2 focus:ring-violet-500 dark:bg-zinc-800 dark:text-white dark:ring-white/10"
              />
              <button
                type="button"
                onClick={() => removeEnvPair(i)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-white/5 dark:hover:text-zinc-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={addEnvPair}
        className="text-xs font-medium text-violet-600 hover:text-violet-500 dark:text-violet-400 dark:hover:text-violet-300"
      >
        + Add environment variable
      </button>

      <div className="flex items-center gap-2 pt-1">
        <button
          type="submit"
          disabled={submitting || !name.trim() || !command.trim()}
          className="flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-violet-500 disabled:opacity-50"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Discovering tools...
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" />
              Connect
            </>
          )}
        </button>
        <button
          type="button"
          onClick={() => setExpanded(false)}
          className="rounded-lg px-4 py-2 text-sm font-medium text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-white/5"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
