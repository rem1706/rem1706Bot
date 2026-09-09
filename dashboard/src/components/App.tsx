import { useState } from 'react';
import AuthGate from './AuthGate';
import ServerSelector from './ServerSelector';
import StatusWidget from './widgets/StatusWidget';
import LatencyWidget from './widgets/LatencyWidget';
import ActivityWidget from './widgets/ActivityWidget';
import ServersWidget from './widgets/ServersWidget';
import UpdateCard from './widgets/UpdateCard';
import CommandsWidget from './widgets/CommandsWidget';
import { useAuth } from '../lib/auth';
import { useBotStatus } from '../lib/useBotStatus';

function NavStatus({ online, latencyMs }: { online: boolean; latencyMs: number | null }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className={`inline-block h-2 w-2 border border-border ${online ? 'bg-ok' : 'bg-danger'}`} />
      <span className="text-ink-muted">{online ? 'Online' : 'Offline'}</span>
      {online && latencyMs !== null && <span className="text-ink-faint">· {latencyMs}ms</span>}
    </div>
  );
}

function Dashboard() {
  const { logout } = useAuth();
  const { status, error } = useBotStatus();
  const [selectedGuildId, setSelectedGuildId] = useState<string | null>(null);

  return (
    <div className="flex min-h-screen w-full flex-col bg-paper p-4 text-ink sm:p-6 lg:p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-semibold">rem1706Bot</h1>
          <NavStatus online={Boolean(status?.online) && !error} latencyMs={status?.latencyMs ?? null} />
        </div>
        <div className="flex items-center gap-4">
          {status && status.guilds.length > 0 && (
            <ServerSelector
              guilds={status.guilds}
              selectedGuildId={selectedGuildId}
              onChange={setSelectedGuildId}
            />
          )}
          <button onClick={logout} className="text-sm text-ink-muted transition hover:text-ink">
            Sign out
          </button>
        </div>
      </div>

      {error || !status ? (
        <div className="flex flex-1 items-center justify-center border border-border bg-panel p-6">
          <p className="text-sm text-ink-muted">
            {error ? "Could not reach the bot's status API." : 'Loading…'}
          </p>
        </div>
      ) : (
        <div className="grid w-full flex-1 grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4 lg:auto-rows-[minmax(11rem,auto)]">
          <StatusWidget status={status} />
          <LatencyWidget status={status} />
          <UpdateCard />
          <div className="sm:col-span-2 lg:col-span-2 lg:row-span-2">
            <ActivityWidget status={status} selectedGuildId={selectedGuildId} />
          </div>
          <div className="sm:col-span-2 lg:col-span-2 lg:row-span-2">
            <ServersWidget status={status} selectedGuildId={selectedGuildId} />
          </div>
          <div className="sm:col-span-2 lg:col-span-2 lg:row-span-2">
            <CommandsWidget
              selectedGuildId={selectedGuildId}
              selectedGuildName={status.guilds.find((g) => g.id === selectedGuildId)?.name ?? null}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthGate>
      <Dashboard />
    </AuthGate>
  );
}
