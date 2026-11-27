import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';

interface LocationState {
  from?: {
    pathname?: string;
    search?: string;
  };
}

function getSafeRedirectPath(state: LocationState | null): string {
  const pathname = state?.from?.pathname;
  const search = state?.from?.search || '';
  if (
    typeof pathname === 'string' &&
    pathname.startsWith('/') &&
    !pathname.startsWith('//') &&
    pathname !== '/login'
  ) {
    return `${pathname}${search}`;
  }
  return '/dashboard';
}

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, needsSetup, isCheckingStatus, login, setupFirstAdmin } = useAuth();

  const [username, setUsername] = useState('');
  const [nama, setNama] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const redirectPath = getSafeRedirectPath(location.state as LocationState | null);

  useEffect(() => {
    if (isAuthenticated) {
      navigate(redirectPath, { replace: true });
    }
  }, [isAuthenticated, navigate, redirectPath]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password) {
      setError('Email/username dan password wajib diisi.');
      return;
    }

    setIsLoading(true);
    try {
      await login(username, password);
      navigate(redirectPath, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke sistem. Periksa kembali akun Anda.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSetupAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!nama.trim() || !username.trim() || !password) {
      setError('Semua kolom wajib diisi.');
      return;
    }

    if (password.length < 8) {
      setError('Password minimal 8 karakter.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Konfirmasi password tidak cocok.');
      return;
    }

    setIsLoading(true);
    try {
      await setupFirstAdmin({ username, nama, password });
      navigate(redirectPath, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat akun admin awal.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 font-sans p-4">
      <Card className="w-full max-w-md border-slate-200 shadow-sm rounded-xl bg-white">
        <CardHeader className="text-center space-y-3 pb-6">
          <div className="w-12 h-12 bg-blue-600 rounded-lg flex items-center justify-center mx-auto mb-2 shadow-lg shadow-blue-500/20">
            <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
          </div>
          <CardTitle className="text-2xl font-bold text-slate-800">MediSign Elite</CardTitle>
          <CardDescription className="text-xs font-medium text-slate-500 uppercase tracking-widest">
            Sistem Informasi Surat Keterangan
          </CardDescription>
        </CardHeader>

        <CardContent>
          {isCheckingStatus ? (
            <div className="py-10 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
              <p className="text-sm">Memeriksa keamanan sistem...</p>
            </div>
          ) : needsSetup ? (
            <form onSubmit={handleSetupAdmin} className="space-y-5">
              <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-lg flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                <div className="text-xs text-blue-900 leading-relaxed">
                  <p className="font-bold mb-0.5">Aktivasi Admin Pertama</p>
                  <p>
                    Buat akun Administrator utama untuk mengunci akses sistem. Formulir ini hanya aktif satu kali.
                  </p>
                </div>
              </div>

              {error && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-600 rounded-lg text-sm font-medium text-center">
                  {error}
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="setup-nama" className="text-xs font-bold text-slate-600 uppercase">
                  Nama Lengkap Admin
                </Label>
                <Input
                  id="setup-nama"
                  type="text"
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  required
                  autoComplete="name"
                  className="bg-slate-50 border-slate-300 py-2.5"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="setup-username" className="text-xs font-bold text-slate-600 uppercase">
                  Email / Username
                </Label>
                <Input
                  id="setup-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  autoComplete="username"
                  className="bg-slate-50 border-slate-300 py-2.5"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="setup-password" className="text-xs font-bold text-slate-600 uppercase">
                  Password (Min. 8 Karakter)
                </Label>
                <div className="relative">
                  <Input
                    id="setup-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    className="bg-slate-50 border-slate-300 py-2.5 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="setup-confirm-password" className="text-xs font-bold text-slate-600 uppercase">
                  Konfirmasi Password
                </Label>
                <Input
                  id="setup-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className="bg-slate-50 border-slate-300 py-2.5"
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full px-6 py-3 bg-blue-600 text-white rounded-lg text-sm font-bold shadow-lg shadow-blue-500/20 hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                {isLoading ? 'Menyimpan Admin...' : 'Aktifkan & Masuk Sistem'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-5">
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-600 rounded-lg text-sm font-medium text-center">
                  {error}
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="username" className="text-xs font-bold text-slate-600 uppercase">
                  Email / Username
                </Label>
                <Input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  autoComplete="username"
                  className="bg-slate-50 border-slate-300 py-2.5"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="password" className="text-xs font-bold text-slate-600 uppercase">
                  Password
                </Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                    className="bg-slate-50 border-slate-300 py-2.5 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full px-6 py-3 bg-blue-600 text-white rounded-lg text-sm font-bold shadow-lg shadow-blue-500/20 hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                {isLoading ? 'Memverifikasi Akses...' : 'Masuk Sistem'}
              </button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
