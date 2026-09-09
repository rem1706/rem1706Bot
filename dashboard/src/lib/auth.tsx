import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

// Credentials live in sessionStorage (per-tab, cleared on close) rather than
// localStorage -- this is Basic Auth over the same origin, not a real
// session/token system, so keeping the blast radius small if a device is
// shared matters more than surviving a browser restart.
const STORAGE_KEY = 'rem1706bot-admin-auth';

interface Credentials {
  username: string;
  password: string;
}

interface AuthContextValue {
  authFetch: (path: string, init?: RequestInit) => Promise<Response>;
  setCredentials: (creds: Credentials) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function loadStored(): Credentials | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [creds, setCreds] = useState<Credentials | null>(loadStored);

  const setCredentials = useCallback((next: Credentials) => {
    setCreds(next);
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // sessionStorage unavailable (private mode etc.) -- credentials still
      // work for this render via state, just won't survive a refresh.
    }
  }, []);

  const logout = useCallback(() => {
    setCreds(null);
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const authFetch = useCallback(
    async (path: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (creds) {
        headers.set('Authorization', `Basic ${btoa(`${creds.username}:${creds.password}`)}`);
      }
      const res = await fetch(path, { ...init, headers });
      if (res.status === 401) logout();
      return res;
    },
    [creds, logout],
  );

  const value = useMemo(
    () => ({ authFetch, setCredentials, logout }),
    [authFetch, setCredentials, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
