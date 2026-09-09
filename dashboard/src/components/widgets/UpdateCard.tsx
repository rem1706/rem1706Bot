import { useEffect, useState } from 'react';
import { Button } from '@base-ui/react/button';
import { useAuth } from '../../lib/auth';
import { widgetClass, widgetTitleClass } from '../../lib/widgetStyles';

type Phase = 'idle' | 'checking' | 'checked' | 'applying' | 'applied' | 'error';

interface CheckResult {
  updateAvailable: boolean;
  currentDigest: string | null;
}

// Renders only once /api/update/enabled confirms the self-update feature is
// actually wired up (docker.sock + deploy-dir mounts present) -- see
// bot/src/update.js and the `volumes:` comment in docker-compose.yml. Auth
// is shared with the rest of the dashboard now (AuthGate/useAuth), so this
// no longer needs its own password field.

export default function UpdateCard() {
  const { authFetch } = useAuth();
  const [enabled, setEnabled] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [result, setResult] = useState<CheckResult | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    authFetch('/api/update/enabled')
      .then((res) => res.json())
      .then((data) => setEnabled(Boolean(data.enabled)))
      .catch(() => setEnabled(false));
  }, []);

  async function handleCheck() {
    setPhase('checking');
    setMessage('');
    try {
      const res = await authFetch('/api/update/check');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setResult(data);
      setPhase('checked');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Check failed');
      setPhase('error');
    }
  }

  async function handleApply() {
    setPhase('applying');
    setMessage('');
    try {
      const res = await authFetch('/api/update/apply', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setPhase('applied');
      setMessage(
        'Update requested — a host-side watcher (cron) picks this up within a minute and restarts the bot. Refresh in a minute or two.',
      );
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Update failed to start');
      setPhase('error');
    }
  }

  if (!enabled) return null;

  const buttonClass =
    'border border-border bg-ink px-4 py-2 text-sm font-semibold text-paper transition hover:bg-ink-hover disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <div className={widgetClass}>
      <h2 className={widgetTitleClass}>Update</h2>
      <Button
        onClick={handleCheck}
        disabled={phase === 'checking' || phase === 'applying'}
        className={buttonClass}
      >
        {phase === 'checking' ? 'Checking…' : 'Check for updates'}
      </Button>

      {phase === 'checked' && result && (
        <div className="mt-4">
          {result.updateAvailable ? (
            <>
              <p className="mb-2 text-sm font-semibold text-ink">Update available.</p>
              <Button onClick={handleApply} className={buttonClass}>
                Apply update
              </Button>
            </>
          ) : (
            <p className="text-sm text-ink-muted">Already up to date.</p>
          )}
        </div>
      )}

      {phase === 'applying' && <p className="mt-4 text-sm text-ink-muted">Applying update…</p>}
      {(phase === 'applied' || phase === 'error') && (
        <p className={`mt-4 text-sm ${phase === 'error' ? 'text-danger' : 'text-ink-muted'}`}>{message}</p>
      )}
    </div>
  );
}
