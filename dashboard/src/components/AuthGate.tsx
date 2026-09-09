import { useEffect, useState, type ReactNode } from 'react';
import { AuthProvider, useAuth } from '../lib/auth';
import SetupForm from './SetupForm';
import LoginForm from './LoginForm';

interface AuthStatus {
  configured: boolean;
  username: string;
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-paper p-6 text-ink">{children}</div>
  );
}

function GateInner({ children }: { children: ReactNode }) {
  const { authFetch, setCredentials } = useAuth();
  const [status, setStatus] = useState<AuthStatus | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    fetch('/api/auth/status')
      .then((res) => res.json())
      .then(async (data: AuthStatus) => {
        setStatus(data);
        // If credentials are already stashed in sessionStorage from an
        // earlier visit this tab, verify they still work before trusting them.
        if (data.configured) {
          const res = await authFetch('/api/status');
          if (res.ok) setAuthenticated(true);
        }
      })
      .finally(() => setChecking(false));
  }, []);

  async function handleLogin(password: string): Promise<boolean> {
    if (!status) return false;
    const creds = { username: status.username, password };
    const headers = new Headers();
    headers.set('Authorization', `Basic ${btoa(`${creds.username}:${creds.password}`)}`);
    const res = await fetch('/api/status', { headers });
    if (!res.ok) return false;
    setCredentials(creds);
    setAuthenticated(true);
    return true;
  }

  if (checking || !status) {
    return (
      <Centered>
        <p className="text-ink-muted">Loading…</p>
      </Centered>
    );
  }

  if (!status.configured) {
    return (
      <Centered>
        <SetupForm
          username={status.username}
          onComplete={(creds) => {
            setCredentials(creds);
            setAuthenticated(true);
          }}
        />
      </Centered>
    );
  }

  if (!authenticated) {
    return (
      <Centered>
        <LoginForm username={status.username} onSubmitPassword={handleLogin} />
      </Centered>
    );
  }

  return <>{children}</>;
}

export default function AuthGate({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <GateInner>{children}</GateInner>
    </AuthProvider>
  );
}
