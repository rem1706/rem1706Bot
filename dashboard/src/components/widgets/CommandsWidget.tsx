import { useEffect, useState } from 'react';
import { Switch } from '@base-ui/react/switch';
import { ScrollArea } from '@base-ui/react/scroll-area';
import { useAuth } from '../../lib/auth';
import { widgetClass, widgetTitleClass } from '../../lib/widgetStyles';

interface CommandState {
  name: string;
  description: string;
  enabled: boolean;
}

interface Props {
  selectedGuildId: string | null;
  selectedGuildName: string | null;
}

// Matches the Base UI switch demo: a flex root with padding (not absolute
// positioning), where the thumb's own `translate` does the sliding, and
// checked state flips ink/paper (root bg + thumb color swap) rather than
// changing to a third accent color.
const switchRootClass =
  'box-border flex h-5 w-9 shrink-0 items-center border border-border bg-paper p-0.5 transition-colors data-[checked]:bg-ink disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border';
const switchThumbClass =
  'block h-3.5 w-3.5 bg-ink transition-all duration-150 ease-in-out data-[checked]:translate-x-4 data-[checked]:bg-paper';

export default function CommandsWidget({ selectedGuildId, selectedGuildName }: Props) {
  const { authFetch } = useAuth();
  const [commands, setCommands] = useState<CommandState[] | null>(null);
  const [pending, setPending] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!selectedGuildId) {
      setCommands(null);
      return;
    }
    setCommands(null);
    authFetch(`/api/commands?guildId=${encodeURIComponent(selectedGuildId)}`)
      .then((res) => res.json())
      .then((data: CommandState[]) => setCommands(data.sort((a, b) => a.name.localeCompare(b.name))))
      .catch(() => setCommands([]));
  }, [selectedGuildId]);

  async function handleToggle(name: string, enabled: boolean) {
    if (!selectedGuildId) return;
    setCommands((prev) => prev?.map((c) => (c.name === name ? { ...c, enabled } : c)) ?? prev);
    setPending((prev) => new Set(prev).add(name));
    try {
      const res = await authFetch(`/api/commands/${name}/toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled, guildId: selectedGuildId }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    } catch {
      // roll back on failure
      setCommands((prev) => prev?.map((c) => (c.name === name ? { ...c, enabled: !enabled } : c)) ?? prev);
    } finally {
      setPending((prev) => {
        const next = new Set(prev);
        next.delete(name);
        return next;
      });
    }
  }

  return (
    <div className={widgetClass}>
      <h2 className={widgetTitleClass}>Commands{selectedGuildName ? ` — ${selectedGuildName}` : ''}</h2>
      {!selectedGuildId ? (
        <p className="text-sm text-ink-muted">Pick a server above to manage its commands.</p>
      ) : !commands ? (
        <p className="text-sm text-ink-muted">Loading…</p>
      ) : commands.length === 0 ? (
        <p className="text-sm text-ink-muted">No commands loaded.</p>
      ) : (
        <ScrollArea.Root className="relative min-h-0 flex-1 overflow-hidden">
          <ScrollArea.Viewport className="h-full">
            <ScrollArea.Content>
              <ul className="flex flex-col gap-3">
                {commands.map((command) => (
                  <li
                    key={command.name}
                    className="flex items-center gap-3 border-b border-border-subtle pb-3 text-sm last:border-b-0 last:pb-0"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold text-highlight">/{command.name}</span>
                      <p className="truncate text-xs text-ink-faint">{command.description}</p>
                    </div>
                    <Switch.Root
                      checked={command.enabled}
                      disabled={pending.has(command.name)}
                      onCheckedChange={(checked) => handleToggle(command.name, checked)}
                      className={switchRootClass}
                    >
                      <Switch.Thumb className={switchThumbClass} />
                    </Switch.Root>
                  </li>
                ))}
              </ul>
            </ScrollArea.Content>
          </ScrollArea.Viewport>
          <ScrollArea.Scrollbar className="flex w-1.5 justify-center opacity-0 transition-opacity data-[hovering]:opacity-100 data-[scrolling]:opacity-100">
            <ScrollArea.Thumb className="w-full bg-border" />
          </ScrollArea.Scrollbar>
        </ScrollArea.Root>
      )}
    </div>
  );
}
