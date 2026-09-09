import { useEffect, useState } from 'react';

type Phase = 'idle' | 'checking' | 'checked' | 'applying' | 'applied' | 'error';

interface CheckResult {
  updateAvailable: boolean;
  currentDigest: string | null;
}

// See bot/src/update.js and the `volumes:` comment in docker-compose.yml —
// this card only renders once /api/update/enabled confirms ADMIN_PASSWORD is
// set server-side; it's never shown as a disabled/greyed-out control that
// implies the feature exists but isn't configured.
const API_BASE = import.meta.env.PUBLIC_API_URL ?? '';

function authHeader(password: string): HeadersInit {
  return { Authorization: `Basic ${btoa(`admin:${password}`)}` };
}

export default function UpdateCard() {
  const [enabled, setEnabled] = useState(false);
  const [password, setPassword] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [result, setResult] = useState<CheckResult | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    fetch(`${API_BASE}/api/update/enabled`)
      .then((res) => res.json())
      .then((data) => setEnabled(Boolean(data.enabled)))
      .catch(() => setEnabled(false));
  }, []);

  async function handleCheck() {
    setPhase('checking');
    setMessage('');
    try {
      const res = await fetch(`${API_BASE}/api/update/check`, { headers: authHeader(password) });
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
      const res = await fetch(`${API_BASE}/api/update/apply`, {
        method: 'POST',
        headers: authHeader(password),
      });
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

  return (
    <div className="card">
      <h2>Update</h2>
      <div className="update-controls">
        <input
          type="password"
          placeholder="Admin password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={phase === 'checking' || phase === 'applying'}
        />
        <button onClick={handleCheck} disabled={!password || phase === 'checking' || phase === 'applying'}>
          {phase === 'checking' ? 'Checking…' : 'Check for updates'}
        </button>
      </div>

      {phase === 'checked' && result && (
        <div className="update-result">
          {result.updateAvailable ? (
            <>
              <p>
                <strong>Update available.</strong>
              </p>
              <button onClick={handleApply} disabled={phase !== 'checked'}>
                Apply update
              </button>
            </>
          ) : (
            <p className="muted">Already up to date.</p>
          )}
        </div>
      )}

      {phase === 'applying' && <p className="muted">Applying update…</p>}
      {(phase === 'applied' || phase === 'error') && (
        <p className={phase === 'error' ? 'update-error' : 'muted'}>{message}</p>
      )}
    </div>
  );
}
