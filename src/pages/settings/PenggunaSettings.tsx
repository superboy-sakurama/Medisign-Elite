import React, { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Edit2, Trash2, Eye, EyeOff, Loader2, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { useAuth, type UserRole } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';

interface ManagedUser {
  id: string;
  username: string;
  nama: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
}

interface UserFormState {
  nama: string;
  username: string;
  password: string;
  role: UserRole;
  active: boolean;
  syncSupabase: boolean;
}

const INITIAL_FORM: UserFormState = {
  nama: '',
  username: '',
  password: '',
  role: 'User',
  active: true,
  syncSupabase: true,
};

function isJsonResponse(response: Response): boolean {
  const contentType = response.headers.get('content-type') || '';
  return contentType.toLowerCase().includes('application/json');
}

export default function PenggunaSettings() {
  const { authFetch, user: currentUser } = useAuth();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [successMessage, setSuccessMessage] = useState<string>('');
  const [modalError, setModalError] = useState<string>('');
  const [serverStoreAvailable, setServerStoreAvailable] = useState<boolean>(true);

  const [showModal, setShowModal] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<UserFormState>(INITIAL_FORM);
  const [showPassword, setShowPassword] = useState<boolean>(false);

  const [deleteTarget, setDeleteTarget] = useState<ManagedUser | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage('');

    if (currentUser?.provider === 'supabase') {
      setServerStoreAvailable(false);
      setUsers([]);
      setIsLoading(false);
      return;
    }

    try {
      const response = await authFetch('/api/users', { method: 'GET' });
      if (!isJsonResponse(response)) {
        setServerStoreAvailable(false);
        setUsers([]);
        return;
      }

      const data = (await response.json().catch(() => ({}))) as {
        users?: ManagedUser[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error || 'Gagal memuat daftar pengguna.');
      }
      setServerStoreAvailable(true);
      setUsers(Array.isArray(data.users) ? data.users : []);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal memuat data pengguna.');
    } finally {
      setIsLoading(false);
    }
  }, [authFetch, currentUser?.provider]);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  const handleOpenAdd = () => {
    setEditingId(null);
    setFormData(INITIAL_FORM);
    setShowPassword(false);
    setModalError('');
    setShowModal(true);
  };

  const handleOpenEdit = (target: ManagedUser) => {
    setEditingId(target.id);
    setFormData({
      nama: target.nama,
      username: target.username,
      password: '',
      role: target.role,
      active: target.active,
      syncSupabase: false,
    });
    setShowPassword(false);
    setModalError('');
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');
    setSuccessMessage('');

    const trimmedNama = formData.nama.trim();
    const trimmedUsername = formData.username.trim().toLowerCase();

    if (!trimmedNama || !trimmedUsername) {
      setModalError('Nama lengkap dan email/username wajib diisi.');
      return;
    }

    if (!editingId && formData.password.length < 8) {
      setModalError('Password wajib diisi minimal 8 karakter.');
      return;
    }

    if (editingId && formData.password.length > 0 && formData.password.length < 8) {
      setModalError('Password baru minimal 8 karakter.');
      return;
    }

    setIsSaving(true);
    try {
      let cloudNotice = '';

      if (serverStoreAvailable) {
        const endpoint = editingId ? `/api/users/${encodeURIComponent(editingId)}` : '/api/users';
        const method = editingId ? 'PUT' : 'POST';
        const payload: Record<string, unknown> = {
          nama: trimmedNama,
          username: trimmedUsername,
          role: formData.role,
          active: formData.active,
        };
        if (formData.password.length > 0) {
          payload.password = formData.password;
        }

        const response = await authFetch(endpoint, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        const data = (await response.json().catch(() => ({}))) as { error?: string };
        if (!response.ok) {
          throw new Error(data.error || 'Gagal menyimpan data pengguna.');
        }
      }

      // Sinkronkan pendaftaran akun baru ke Supabase Auth jika berformat email agar bisa login dari semua web/browser
      if (!editingId && (formData.syncSupabase || !serverStoreAvailable) && trimmedUsername.includes('@')) {
        const { error: signUpError } = await supabase.auth.signUp({
          email: trimmedUsername,
          password: formData.password,
          options: {
            data: {
              nama: trimmedNama,
              role: formData.role,
            },
          },
        });
        if (signUpError) {
          if (!serverStoreAvailable) {
            throw new Error(signUpError.message || 'Gagal mendaftarkan pengguna ke Supabase Auth.');
          }
          cloudNotice = ` Akun tersimpan di server, namun sinkronisasi Supabase Auth memerlukan perhatian: ${signUpError.message}`;
        } else {
          cloudNotice = ' Akun juga didaftarkan ke Supabase Auth (cek email untuk konfirmasi agar dapat login dari semua browser).';
        }
      }

      setShowModal(false);
      setSuccessMessage(`Data pengguna berhasil disimpan.${cloudNotice}`);
      await fetchUsers();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan pengguna.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setErrorMessage('');
    setSuccessMessage('');
    try {
      const response = await authFetch(`/api/users/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error || 'Gagal menghapus pengguna.');
      }
      setDeleteTarget(null);
      setSuccessMessage('Pengguna berhasil dihapus.');
      await fetchUsers();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Terjadi kesalahan saat menghapus pengguna.');
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h3 className="text-lg font-bold text-slate-800">Manajemen Pengguna</h3>
          <p className="text-xs text-slate-500 mt-1">
            Kelola akun login, kata sandi terenkripsi, dan hak akses sistem.
          </p>
        </div>
        <Button onClick={handleOpenAdd}>+ Tambah Pengguna</Button>
      </div>

      {successMessage && (
        <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-sm flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {!serverStoreAvailable ? (
        <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-900">
          <p className="font-semibold mb-1">Mode Autentikasi Cloud (Supabase Auth)</p>
          <p className="text-xs leading-relaxed">
            Anda login menggunakan akun cloud Supabase Auth. Anda dapat mendaftarkan pengguna baru melalui tombol{' '}
            <strong>+ Tambah Pengguna</strong> (menggunakan alamat email) atau mengelola seluruh akun secara terpusat di{' '}
            <strong>Supabase Dashboard → Authentication → Users</strong>.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-xs font-bold text-slate-500 uppercase border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Nama Lengkap</th>
                <th className="px-4 py-3">Email / Username</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    <div className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                      <span>Memuat data pengguna...</span>
                    </div>
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                    Belum ada data pengguna tambahan.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isSelf = currentUser?.id === u.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/50">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {u.nama}
                        {isSelf && (
                          <span className="ml-2 text-[10px] font-semibold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                            Anda
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{u.username}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            u.role === 'Admin'
                              ? 'bg-purple-100 text-purple-800'
                              : 'bg-slate-100 text-slate-800'
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            u.active
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {u.active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(u)}
                          className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                          title="Edit Pengguna"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => setDeleteTarget(u)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-30 disabled:cursor-not-allowed"
                          title={isSelf ? 'Tidak dapat menghapus akun sendiri' : 'Hapus Pengguna'}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Tambah / Edit Pengguna */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-lg max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-slate-800 mb-4">
              {editingId ? 'Edit Pengguna' : 'Tambah Pengguna Baru'}
            </h3>

            {modalError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-600 rounded-lg text-xs font-medium">
                {modalError}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="user-nama">Nama Lengkap</Label>
                <Input
                  id="user-nama"
                  value={formData.nama}
                  onChange={(e) => setFormData({ ...formData, nama: e.target.value })}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="user-username">
                  {serverStoreAvailable ? 'Email / Username' : 'Email'}
                </Label>
                <Input
                  id="user-username"
                  type={serverStoreAvailable ? 'text' : 'email'}
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="user-password">
                  {editingId ? 'Password Baru (Kosongkan jika tidak diubah)' : 'Password (Min. 8 Karakter)'}
                </Label>
                <div className="relative">
                  <Input
                    id="user-password"
                    type={showPassword ? 'text' : 'password'}
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    required={!editingId}
                    minLength={editingId ? undefined : 8}
                    autoComplete="new-password"
                    className="pr-10"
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="user-role">Role Hak Akses</Label>
                  <select
                    id="user-role"
                    className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value as UserRole })}
                  >
                    <option value="Admin">Admin</option>
                    <option value="User">User</option>
                  </select>
                </div>

                {serverStoreAvailable && (
                  <div className="space-y-1.5">
                    <Label htmlFor="user-status">Status Akun</Label>
                    <select
                      id="user-status"
                      className="flex h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                      value={formData.active ? 'active' : 'inactive'}
                      onChange={(e) => setFormData({ ...formData, active: e.target.value === 'active' })}
                    >
                      <option value="active">Aktif</option>
                      <option value="inactive">Nonaktif</option>
                    </select>
                  </div>
                )}
              </div>

              {!editingId && serverStoreAvailable && formData.username.includes('@') && (
                <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={formData.syncSupabase}
                    onChange={(e) => setFormData({ ...formData, syncSupabase: e.target.checked })}
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <span>Sinkronkan juga ke Supabase Auth agar akun bisa login dari semua web/browser.</span>
                </label>
              )}

              <p className="text-[11px] text-slate-500">
                Admin memegang kendali penuh atas semua fitur dan pengaturan sistem.
              </p>

              <div className="flex justify-end gap-3 pt-2">
                <Button type="button" variant="outline" onClick={() => setShowModal(false)} disabled={isSaving}>
                  Batal
                </Button>
                <Button type="submit" disabled={isSaving}>
                  {isSaving ? 'Menyimpan...' : 'Simpan'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-lg max-w-sm w-full p-6">
            <h3 className="text-lg font-bold text-slate-800 mb-2">Hapus Pengguna?</h3>
            <p className="text-sm text-slate-600 mb-6">
              Anda yakin ingin menghapus akun <span className="font-semibold text-slate-900">{deleteTarget.nama}</span> ({deleteTarget.username})? Pengguna ini tidak akan bisa login lagi.
            </p>
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={isDeleting}>
                Batal
              </Button>
              <Button
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="bg-red-600 hover:bg-red-700 text-white"
              >
                {isDeleting ? 'Menghapus...' : 'Ya, Hapus'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
