import { useState } from 'react';
import { api } from '../api';
import { useToast } from '../hooks/useToast';
import { Plus, Loader2 } from 'lucide-react';

interface Props {
  onCreated: () => void;
}

export function LocalMcpForm({ onCreated }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [name, setName] = useState('');
  const [command, setCommand] = useState('');
  const [args, setArgs] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { toast } = useToast();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !command.trim()) return;

    setSubmitting(true);
    try {
      const parsedArgs = args.trim() ? args.trim().split(/\s+/) : undefined;
      const result = await api.createLocalMcpConnection(name.trim(), command.trim(), parsedArgs);
      toast(`Connected! Discovered ${result.toolCount} tool${result.toolCount === 1 ? '' : 's'}`);
      setName('');
      setCommand('');
      setArgs('');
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
        Add Local MCP Server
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
