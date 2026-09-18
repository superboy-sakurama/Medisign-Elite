import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Edit2, Trash2 } from 'lucide-react';

export default function PenggunaSettings() {
  const [users, setUsers] = useState<any[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  
  const [formData, setFormData] = useState({
    username: '',
    role: 'User'
  });

  useEffect(() => {
    const saved = localStorage.getItem('app_users');
    if (saved) {
      setUsers(JSON.parse(saved));
    } else {
      setUsers([{ id: '1', username: 'admin', role: 'Admin' }]);
    }
  }, []);

  const saveToLocal = (newUsers: any[]) => {
    setUsers(newUsers);
    localStorage.setItem('app_users', JSON.stringify(newUsers));
  };

  const handleOpenAdd = () => {
    setEditingId(null);
    setFormData({ username: '', role: 'User' });
    setShowModal(true);
  };

  const handleOpenEdit = (u: any) => {
    setEditingId(u.id);
    setFormData({ username: u.username, role: u.role });
    setShowModal(true);
  };

  const handleDelete = (id: string) => {
    if (window.confirm('Apakah Anda yakin ingin menghapus pengguna ini?')) {
      const newUsers = users.filter(u => u.id !== id);
      saveToLocal(newUsers);
    }
  };

  const handleSave = () => {
    if (!formData.username) return;
    
    if (editingId) {
      const newUsers = users.map(u => u.id === editingId ? { ...u, ...formData } : u);
      saveToLocal(newUsers);
    } else {
      const newUsers = [...users, { id: Date.now().toString(), ...formData }];
      saveToLocal(newUsers);
    }
    setShowModal(false);
  };

  return (
    <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-lg font-bold text-slate-800">Manajemen Pengguna</h3>
        <Button onClick={handleOpenAdd}>+ Tambah Pengguna</Button>
      </div>
      
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm text-slate-600">
          <thead className="bg-slate-50 text-xs font-bold text-slate-500 uppercase border-b border-slate-200">
            <tr>
              <th className="px-4 py-3">Nama Pengguna</th>
              <th className="px-4 py-3">Role Hak Akses</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.length === 0 ? (
              <tr><td colSpan={3} className="px-4 py-4 text-center">Belum ada data pengguna.</td></tr>
            ) : (
              users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/50">
                  <td className="px-4 py-3 font-medium text-slate-900">{u.username}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${u.role === 'Admin' ? 'bg-purple-100 text-purple-800' : 'bg-slate-100 text-slate-800'}`}>
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button onClick={() => handleOpenEdit(u)} className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg">
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button onClick={() => handleDelete(u.id)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-lg max-w-md w-full p-6">
            <h3 className="text-lg font-bold mb-4">{editingId ? 'Edit Pengguna' : 'Tambah Pengguna'}</h3>
            <div className="space-y-4 mb-6">
              <div className="space-y-2">
                <Label>Nama Pengguna</Label>
                <Input value={formData.username} onChange={e => setFormData({...formData, username: e.target.value})} />
              </div>
              <div className="space-y-2">
                <Label>Role Hak Akses</Label>
                <select 
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  value={formData.role} 
                  onChange={e => setFormData({...formData, role: e.target.value})}
                >
                  <option value="Admin">Admin</option>
                  <option value="User">User</option>
                </select>
                <p className="text-[10px] text-slate-500 mt-1">Admin memiliki kendali penuh atas semua fitur dan pengaturan.</p>
              </div>
            </div>
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => setShowModal(false)}>Batal</Button>
              <Button onClick={handleSave}>Simpan</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
