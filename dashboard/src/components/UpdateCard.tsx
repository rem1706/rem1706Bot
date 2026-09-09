import { useEffect, useState } from 'react';
import { Button } from '@base-ui/react/button';
import { useAuth } from '../lib/auth';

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
const cardClass = 'flex h-full min-h-0 flex-col rounded-2xl border border-slate-800 bg-slate-900 p-6';
const cardTitleClass = 'mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400';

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
      setMessage('Update triggered — the bot will restart shortly. Refresh in about 30s.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Update failed to start');
      setPhase('error');
    }
  }

  if (!enabled) return null;

  const buttonClass =
    'rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <div className={cardClass}>
      <h2 className={cardTitleClass}>Update</h2>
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
              <p className="mb-2 text-sm font-semibold text-slate-100">Update available.</p>
              <Button onClick={handleApply} className={buttonClass}>
                Apply update
              </Button>
            </>
          ) : (
            <p className="text-sm text-slate-400">Already up to date.</p>
          )}
        </div>
      )}

      {phase === 'applying' && <p className="mt-4 text-sm text-slate-400">Applying update…</p>}
      {(phase === 'applied' || phase === 'error') && (
        <p className={`mt-4 text-sm ${phase === 'error' ? 'text-red-400' : 'text-slate-400'}`}>{message}</p>
      )}
    </div>
  );
}
