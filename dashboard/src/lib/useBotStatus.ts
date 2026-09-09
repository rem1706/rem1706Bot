import { useEffect, useState } from 'react';
import { useAuth } from './auth';

export interface CommandEntry {
  name: string;
  user: string;
  at: string;
  guildId: string | null;
  guildName: string | null;
}

export interface Guild {
  id: string;
  name: string;
  memberCount: number;
  iconUrl: string | null;
  ownerId: string;
  joinedAt: string | null;
}

export interface LatencySample {
  at: string;
  ms: number;
}

export interface Status {
  online: boolean;
  uptimeSeconds: number;
  latencyMs: number;
  latencyHistory: LatencySample[];
  guildCount: number;
  guilds: Guild[];
  lastCommand: CommandEntry | null;
  commandHistory: CommandEntry[];
}

const POLL_INTERVAL_MS = 5000;

// Single shared poll of /api/status -- the navbar indicator, the server
// selector, and every widget all read from one fetch instead of each
// polling independently.
export function useBotStatus() {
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
    const interval = setInterval(poll, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  return { status, error };
}
