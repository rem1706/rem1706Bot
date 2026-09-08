import { useEffect, useState } from 'react';

interface Status {
  online: boolean;
  uptimeSeconds: number;
  latencyMs: number;
  guildCount: number;
  lastCommand: { name: string; user: string; at: string } | null;
}

function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${d}d ${h}h ${m}m`;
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
      <div className="status-card offline">
        <span className="dot" />
        <strong>Offline</strong>
        <p>Could not reach the bot's status API.</p>
      </div>
    );
  }

  return (
    <div className="status-card online">
      <span className="dot" />
      <strong>{status.online ? 'Online' : 'Offline'}</strong>
      <dl>
        <dt>Uptime</dt>
        <dd>{formatUptime(status.uptimeSeconds)}</dd>
        <dt>Latency</dt>
        <dd>{status.latencyMs}ms</dd>
        <dt>Guilds</dt>
        <dd>{status.guildCount}</dd>
        <dt>Last command</dt>
        <dd>
          {status.lastCommand
            ? `/${status.lastCommand.name} by ${status.lastCommand.user}`
            : 'none yet'}
        </dd>
      </dl>
    </div>
  );
}
