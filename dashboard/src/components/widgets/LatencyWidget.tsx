import type { Status } from '../../lib/useBotStatus';
import { widgetClass, widgetTitleClass } from '../../lib/widgetStyles';

const VIEW_W = 300;
const VIEW_H = 64;
const PAD = 4;

function buildPath(samples: number[]): string {
  if (samples.length < 2) return '';
  const min = Math.min(...samples);
  const max = Math.max(...samples);
  const range = max - min || 1;
  const stepX = (VIEW_W - PAD * 2) / (samples.length - 1);
  return samples
    .map((ms, i) => {
      const x = PAD + i * stepX;
      const y = VIEW_H - PAD - ((ms - min) / range) * (VIEW_H - PAD * 2);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

export default function LatencyWidget({ status }: { status: Status }) {
  const samples = status.latencyHistory.map((s) => s.ms);

  return (
    <div className={widgetClass}>
      <h2 className={widgetTitleClass}>Latency</h2>
      <strong className="text-lg text-ink">{status.latencyMs}ms</strong>
      <div className="mt-3 flex min-h-0 flex-1 items-center">
        {samples.length < 2 ? (
          <p className="text-sm text-ink-muted">Not enough data yet — check back shortly.</p>
        ) : (
          <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="w-full" preserveAspectRatio="none">
            <path d={buildPath(samples)} fill="none" stroke="var(--highlight)" strokeWidth={1.5} />
          </svg>
        )}
      </div>
    </div>
  );
}
