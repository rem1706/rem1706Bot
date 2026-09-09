import { useEffect, useState } from 'react';
import { ScrollArea } from '@base-ui/react/scroll-area';
import { useAuth } from '../lib/auth';

interface CommandEntry {
  name: string;
  user: string;
  at: string;
}

interface Guild {
  id: string;
  name: string;
  memberCount: number;
}

interface Status {
  online: boolean;
  uptimeSeconds: number;
  latencyMs: number;
  guildCount: number;
  guilds: Guild[];
  lastCommand: CommandEntry | null;
  commandHistory: CommandEntry[];
}

function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${d}d ${h}h ${m}m`;
}

const relativeTimeFormat = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

function formatRelativeTime(iso: string): string {
  const diffSeconds = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
  const divisions: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, 'second'],
    [60, 'minute'],
    [24, 'hour'],
    [7, 'day'],
    [4.34524, 'week'],
    [12, 'month'],
    [Number.POSITIVE_INFINITY, 'year'],
  ];

  let duration = diffSeconds;
  for (const [amount, unit] of divisions) {
    if (Math.abs(duration) < amount) return relativeTimeFormat.format(Math.round(duration), unit);
    duration /= amount;
  }
  return relativeTimeFormat.format(Math.round(duration), 'year');
}

const cardClass = 'flex h-full min-h-0 flex-col border border-border bg-panel p-6';
const cardTitleClass = 'mb-3 text-xs font-semibold uppercase tracking-wide text-ink-muted';
const listItemClass =
  'flex items-baseline gap-1.5 border-b border-border-subtle pb-3 text-sm last:border-b-0 last:pb-0';

export default function StatusPanel() {
  const { authFetch } = useAuth();
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function poll() {
      try {
        const res = await authFetch('/api/status');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: Status = await res.json();
        if (!cancelled) {
          setStatus(data);
          setError(false);
        }
      } catch {
        if (!cancelled) setError(true);
      }
    }

    poll();
    const interval = setInterval(poll, 5000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  if (error || !status) {
    return (
      <div className={cardClass}>
        <span className="mb-2 inline-block h-2.5 w-2.5 border border-border bg-danger" />
        <strong className="text-lg text-ink">Offline</strong>
        <p className="mt-2 text-sm text-ink-muted">Could not reach the bot's status API.</p>
      </div>
    );
  }

  return (
    <>
      <div className={cardClass}>
        <span
          className={`mb-2 inline-block h-2.5 w-2.5 border border-border ${
            status.online ? 'bg-ok' : 'bg-danger'
          }`}
        />
        <strong className="text-lg text-ink">{status.online ? 'Online' : 'Offline'}</strong>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-ink-muted">Uptime</dt>
          <dd className="text-right text-ink">{formatUptime(status.uptimeSeconds)}</dd>
          <dt className="text-ink-muted">Latency</dt>
          <dd className="text-right text-ink">{status.latencyMs}ms</dd>
          <dt className="text-ink-muted">Guilds</dt>
          <dd className="text-right text-ink">{status.guildCount}</dd>
        </dl>
      </div>

      <div className={cardClass}>
        <h2 className={cardTitleClass}>Recent activity</h2>
        {status.commandHistory.length === 0 ? (
          <p className="text-sm text-ink-muted">No commands run yet.</p>
        ) : (
          <ScrollArea.Root className="relative min-h-0 flex-1 overflow-hidden">
            <ScrollArea.Viewport className="h-full">
              <ScrollArea.Content>
                <ul className="flex flex-col gap-3">
                  {status.commandHistory.map((entry, i) => (
                    <li key={`${entry.at}-${i}`} className={listItemClass}>
                      <span className="font-semibold text-highlight">/{entry.name}</span>
                      <span className="text-ink-muted"> by {entry.user}</span>
                      <span className="ml-auto whitespace-nowrap text-xs text-ink-faint">
                        {formatRelativeTime(entry.at)}
                      </span>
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

      <div className={cardClass}>
        <h2 className={cardTitleClass}>Servers ({status.guilds.length})</h2>
        {status.guilds.length === 0 ? (
          <p className="text-sm text-ink-muted">Not in any servers.</p>
        ) : (
          <ScrollArea.Root className="relative min-h-0 flex-1 overflow-hidden">
            <ScrollArea.Viewport className="h-full">
              <ScrollArea.Content>
                <ul className="flex flex-col gap-3">
                  {status.guilds.map((guild) => (
                    <li key={guild.id} className={listItemClass}>
                      <span className="font-semibold text-highlight">{guild.name}</span>
                      <span className="ml-auto text-ink-muted">{guild.memberCount} members</span>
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
    </>
  );
}
