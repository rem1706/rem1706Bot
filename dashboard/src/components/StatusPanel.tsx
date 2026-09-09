import { useEffect, useState } from 'react';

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

// PUBLIC_API_URL is baked in at Astro build time. The Docker image is built
// once (in CI) without it set, so it falls back to a relative path here —
// which works because in production the bot's Express app serves both the
// API and this static page from the same origin. Only local dev, where the
// dashboard runs on its own Astro dev server, needs PUBLIC_API_URL set.
const API_BASE = import.meta.env.PUBLIC_API_URL ?? '';

export default function StatusPanel() {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function poll() {
      try {
        const res = await fetch(`${API_BASE}/api/status`);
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
      <div className="panel">
        <div className="card status-card offline">
          <span className="dot" />
          <strong>Offline</strong>
          <p className="muted">Could not reach the bot's status API.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="panel">
      <div className={`card status-card ${status.online ? 'online' : 'offline'}`}>
        <span className="dot" />
        <strong>{status.online ? 'Online' : 'Offline'}</strong>
        <dl className="stats">
          <dt>Uptime</dt>
          <dd>{formatUptime(status.uptimeSeconds)}</dd>
          <dt>Latency</dt>
          <dd>{status.latencyMs}ms</dd>
          <dt>Guilds</dt>
          <dd>{status.guildCount}</dd>
        </dl>
      </div>

      <div className="card">
        <h2>Recent activity</h2>
        {status.commandHistory.length === 0 ? (
          <p className="muted">No commands run yet.</p>
        ) : (
          <ul className="activity-list">
            {status.commandHistory.map((entry, i) => (
              <li key={`${entry.at}-${i}`}>
                <span className="command-name">/{entry.name}</span>
                <span className="muted"> by {entry.user}</span>
                <span className="timestamp">{formatRelativeTime(entry.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="card">
        <h2>Servers ({status.guilds.length})</h2>
        {status.guilds.length === 0 ? (
          <p className="muted">Not in any servers.</p>
        ) : (
          <ul className="guild-list">
            {status.guilds.map((guild) => (
              <li key={guild.id}>
                <span className="guild-name">{guild.name}</span>
                <span className="muted">{guild.memberCount} members</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
