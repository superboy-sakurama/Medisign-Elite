import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

export type UserRole = 'Admin' | 'User';

export interface AuthUser {
  id: string;
  username: string;
  nama: string;
  role: UserRole;
}

interface SetupAdminPayload {
  username: string;
  nama: string;
  password: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  needsSetup: boolean;
  isCheckingStatus: boolean;
  login: (username: string, password: string) => Promise<void>;
  setupFirstAdmin: (payload: SetupAdminPayload) => Promise<void>;
  logout: () => Promise<void>;
  refreshStatus: () => Promise<void>;
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Token dan data sesi disimpan eksklusif di memori React (tidak di localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [needsSetup, setNeedsSetup] = useState<boolean>(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState<boolean>(true);

  const refreshStatus = useCallback(async () => {
    setIsCheckingStatus(true);
    try {
      const response = await fetch('/api/auth/status', {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (response.ok) {
        const data = (await response.json()) as { needsSetup?: boolean };
        setNeedsSetup(Boolean(data.needsSetup));
      }
    } catch (err) {
      console.error('Gagal memeriksa status autentikasi:', err);
    } finally {
      setIsCheckingStatus(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const login = useCallback(async (username: string, password: string) => {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ username: username.trim(), password }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      token?: string;
      user?: AuthUser;
      error?: string;
    };

    if (!response.ok || !data.token || !data.user) {
      throw new Error(data.error || 'Email/username atau password tidak valid.');
    }

    setToken(data.token);
    setUser(data.user);
    setNeedsSetup(false);
  }, []);

  const setupFirstAdmin = useCallback(async (payload: SetupAdminPayload) => {
    const response = await fetch('/api/auth/setup', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        username: payload.username.trim(),
        nama: payload.nama.trim(),
        password: payload.password,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      token?: string;
      user?: AuthUser;
      error?: string;
    };

    if (!response.ok || !data.token || !data.user) {
      throw new Error(data.error || 'Gagal mengaktifkan akun admin pertama.');
    }

    setToken(data.token);
    setUser(data.user);
    setNeedsSetup(false);
  }, []);

  const logout = useCallback(async () => {
    const currentToken = token;
    setToken(null);
    setUser(null);

    if (currentToken) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${currentToken}`,
            Accept: 'application/json',
          },
        });
      } catch (err) {
        console.error('Gagal membatalkan sesi di server:', err);
      }
    }
  }, [token]);

  const authFetch = useCallback(
    async (input: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (!headers.has('Accept')) {
        headers.set('Accept', 'application/json');
      }

      const response = await fetch(input, {
        ...init,
        headers,
      });

      if (response.status === 401) {
        setToken(null);
        setUser(null);
      }

      return response;
    },
    [token]
  );

  const value: AuthContextValue = {
    user,
    token,
    isAuthenticated: Boolean(token && user),
    isAdmin: user?.role === 'Admin',
    needsSetup,
    isCheckingStatus,
    login,
    setupFirstAdmin,
    logout,
    refreshStatus,
    authFetch,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  }
  return ctx;
}
