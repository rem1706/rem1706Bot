import type { Status } from '../../lib/useBotStatus';
import { formatUptime } from '../../lib/format';
import { widgetClass } from '../../lib/widgetStyles';

export default function StatusWidget({ status }: { status: Status }) {
  return (
    <div className={widgetClass}>
      <span className={`mb-2 inline-block h-2.5 w-2.5 border border-border ${status.online ? 'bg-ok' : 'bg-danger'}`} />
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
  );
}
