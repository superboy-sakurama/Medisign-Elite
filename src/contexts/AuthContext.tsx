import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';

export type UserRole = 'Admin' | 'User';
export type AuthProviderMode = 'server' | 'supabase';

export interface AuthUser {
  id: string;
  username: string;
  nama: string;
  role: UserRole;
  provider: AuthProviderMode;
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
  isServerApiAvailable: boolean;
  isCheckingStatus: boolean;
  login: (username: string, password: string) => Promise<void>;
  setupFirstAdmin: (payload: SetupAdminPayload) => Promise<void>;
  logout: () => Promise<void>;
  refreshStatus: () => Promise<void>;
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
}

const OWNER_ADMIN_EMAIL = 'trimariyonohu@gmail.com';
const AuthContext = createContext<AuthContextValue | null>(null);

function isJsonResponse(response: Response): boolean {
  const contentType = response.headers.get('content-type') || '';
  return contentType.toLowerCase().includes('application/json');
}

function resolveSupabaseRole(email: string, metadata: Record<string, unknown> | undefined): UserRole {
  if (metadata?.role === 'Admin') return 'Admin';
  if (metadata?.role === 'User') return 'User';
  if (email.trim().toLowerCase() === OWNER_ADMIN_EMAIL) return 'Admin';
  return 'User';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Token dan data sesi disimpan eksklusif di memori React (tidak di localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [needsSetup, setNeedsSetup] = useState<boolean>(false);
  const [isServerApiAvailable, setIsServerApiAvailable] = useState<boolean>(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState<boolean>(true);

  const refreshStatus = useCallback(async () => {
    setIsCheckingStatus(true);
    try {
      const response = await fetch('/api/auth/status', {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (response.ok && isJsonResponse(response)) {
        const data = (await response.json()) as { needsSetup?: boolean };
        setIsServerApiAvailable(true);
        setNeedsSetup(Boolean(data.needsSetup));
      } else {
        setIsServerApiAvailable(false);
        setNeedsSetup(false);
      }
    } catch {
      setIsServerApiAvailable(false);
      setNeedsSetup(false);
    } finally {
      setIsCheckingStatus(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const trySupabaseLogin = useCallback(async (email: string, password: string): Promise<AuthUser | null> => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail.includes('@')) {
      return null;
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });

    if (error) {
      if (error.message.toLowerCase().includes('email not confirmed')) {
        throw new Error(
          'Email akun belum dikonfirmasi. Silakan konfirmasi melalui email atau Supabase Dashboard.'
        );
      }
      return null;
    }

    if (!data.session?.access_token || !data.user) {
      return null;
    }

    const metadata = data.user.user_metadata as Record<string, unknown> | undefined;
    const resolvedEmail = data.user.email || normalizedEmail;
    const displayName =
      typeof metadata?.nama === 'string' && metadata.nama.trim().length > 0
        ? metadata.nama.trim()
        : resolvedEmail.split('@')[0];

    const authUser: AuthUser = {
      id: data.user.id,
      username: resolvedEmail,
      nama: displayName,
      role: resolveSupabaseRole(resolvedEmail, metadata),
      provider: 'supabase',
    };

    setToken(data.session.access_token);
    setUser(authUser);
    setNeedsSetup(false);
    return authUser;
  }, []);

  const login = useCallback(
    async (username: string, password: string) => {
      const normalized = username.trim();
      let serverRespondedJson = false;
      let serverErrorMessage = '';

      // 1. Coba verifikasi melalui backend API (/api/auth/login) jika tersedia
      try {
        const response = await fetch('/api/auth/login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({ username: normalized, password }),
        });

        if (isJsonResponse(response)) {
          serverRespondedJson = true;
          const data = (await response.json().catch(() => ({}))) as {
            token?: string;
            user?: Omit<AuthUser, 'provider'>;
            error?: string;
          };

          if (response.ok && data.token && data.user) {
            setToken(data.token);
            setUser({ ...data.user, provider: 'server' });
            setNeedsSetup(false);
            setIsServerApiAvailable(true);
            return;
          }

          if (response.status === 429 || response.status === 403) {
            throw new Error(data.error || 'Akses ditolak.');
          }

          serverErrorMessage = data.error || 'Email/username atau password tidak valid.';
        }
      } catch (err) {
        if (serverRespondedJson && err instanceof Error) {
          throw err;
        }
      }

      // 2. Fallback / autentikasi cloud melalui Supabase Auth (berfungsi di semua web/browser)
      const supabaseUser = await trySupabaseLogin(normalized, password);
      if (supabaseUser) {
        return;
      }

      if (serverRespondedJson) {
        throw new Error(serverErrorMessage || 'Email/username atau password tidak valid.');
      }

      throw new Error(
        'Email atau password tidak valid. Pastikan akun sudah terdaftar di Supabase Auth atau variabel ADMIN_EMAIL/ADMIN_PASSWORD sudah diatur di server web.'
      );
    },
    [trySupabaseLogin]
  );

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

    if (!isJsonResponse(response)) {
      throw new Error('Layanan setup server tidak tersedia di hosting statis.');
    }

    const data = (await response.json().catch(() => ({}))) as {
      token?: string;
      user?: Omit<AuthUser, 'provider'>;
      error?: string;
    };

    if (!response.ok || !data.token || !data.user) {
      throw new Error(data.error || 'Gagal mengaktifkan akun admin pertama.');
    }

    setToken(data.token);
    setUser({ ...data.user, provider: 'server' });
    setNeedsSetup(false);
  }, []);

  const logout = useCallback(async () => {
    const currentToken = token;
    const currentProvider = user?.provider;
    setToken(null);
    setUser(null);

    if (currentProvider === 'supabase') {
      try {
        await supabase.auth.signOut();
      } catch (err) {
        console.error('Gagal keluar dari Supabase Auth:', err);
      }
      return;
    }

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
  }, [token, user?.provider]);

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
    isServerApiAvailable,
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
