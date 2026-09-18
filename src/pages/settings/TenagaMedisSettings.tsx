import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Edit2, Trash2 } from 'lucide-react';

export default function TenagaMedisSettings() {
  const [medis, setMedis] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [inactiveIds, setInactiveIds] = useState<string[]>([]);
  
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  
  const [formData, setFormData] = useState({
    nama_lengkap: '',
    nip: '',
    no_sip: '',
    jabatan: ''
  });

  useEffect(() => {
    fetchMedis();
    const savedInactive = localStorage.getItem('app_medis_inactive');
    if (savedInactive) {
      setInactiveIds(JSON.parse(savedInactive));
    }
  }, []);

  const fetchMedis = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.from('tenaga_medis').select('*').order('created_at', { ascending: true });
      if (error) throw error;
      setMedis(data || []);
    } catch (err) {
      console.error('Error fetching tenaga medis:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleActive = (id: string) => {
    let newInactive;
    if (inactiveIds.includes(id)) {
      newInactive = inactiveIds.filter(i => i !== id);
    } else {
      newInactive = [...inactiveIds, id];
    }
    setInactiveIds(newInactive);
    localStorage.setItem('app_medis_inactive', JSON.stringify(newInactive));
  };

  const handleOpenAdd = () => {
    setEditingId(null);
    setFormData({ nama_lengkap: '', nip: '', no_sip: '', jabatan: '' });
    setShowModal(true);
  };

  const handleOpenEdit = (m: any) => {
    setEditingId(m.id);
    setFormData({
      nama_lengkap: m.nama_lengkap || '',
      nip: m.nip || '',
      no_sip: m.no_sip || '',
      jabatan: m.jabatan || ''
    });
    setShowModal(true);
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('Apakah Anda yakin ingin menghapus petugas ini?')) {
      try {
        const { error } = await supabase.from('tenaga_medis').delete().eq('id', id);
        if (error) throw error;
        alert('Data berhasil dihapus');
        fetchMedis();
      } catch (err) {
        console.error('Error deleting', err);
        alert('Gagal menghapus data.');
      }
    }
  };

  const handleSave = async () => {
    try {
      if (editingId) {
        const { error } = await supabase.from('tenaga_medis').update(formData).eq('id', editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('tenaga_medis').insert([formData]);
        if (error) throw error;
      }
      setShowModal(false);
      fetchMedis();
    } catch (err) {
      console.error('Error saving', err);
      alert('Gagal menyimpan data.');
    }
  };

  return (
    <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-lg font-bold text-slate-800">Daftar Tenaga Medis</h3>
        <Button onClick={handleOpenAdd}>+ Tambah Petugas</Button>
      </div>
      
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm text-slate-600">
          <thead className="bg-slate-50 text-xs font-bold text-slate-500 uppercase border-b border-slate-200">
            <tr>
              <th className="px-4 py-3">Nama Lengkap</th>
              <th className="px-4 py-3">NIP/NIK</th>
              <th className="px-4 py-3">SIP</th>
              <th className="px-4 py-3">Jabatan</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-4 text-center">Loading...</td></tr>
            ) : medis.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-4 text-center">Belum ada data tenaga medis.</td></tr>
            ) : (
              medis.map((m) => {
                const isActive = !inactiveIds.includes(m.id);
                return (
                  <tr key={m.id} className="hover:bg-slate-50/50">
                    <td className="px-4 py-3 font-medium text-slate-900">{m.nama_lengkap}</td>
                    <td className="px-4 py-3">{m.nip || '-'}</td>
                    <td className="px-4 py-3">{m.no_sip || '-'}</td>
                    <td className="px-4 py-3">{m.jabatan || '-'}</td>
                    <td className="px-4 py-3">
                      <button 
                        onClick={() => handleToggleActive(m.id)}
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${isActive ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}
                      >
                        {isActive ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button onClick={() => handleOpenEdit(m)} className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg">
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete(m.id)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-lg max-w-md w-full p-6">
            <h3 className="text-lg font-bold mb-4">{editingId ? 'Edit Petugas' : 'Tambah Petugas'}</h3>
            <div className="space-y-4 mb-6">
              <div className="space-y-2">
                <Label>Nama Lengkap (beserta gelar)</Label>
                <Input value={formData.nama_lengkap} onChange={e => setFormData({...formData, nama_lengkap: e.target.value})} />
              </div>
              <div className="space-y-2">
                <Label>NIP / NIK</Label>
                <Input value={formData.nip} onChange={e => setFormData({...formData, nip: e.target.value})} />
              </div>
              <div className="space-y-2">
                <Label>No. SIP</Label>
                <Input value={formData.no_sip} onChange={e => setFormData({...formData, no_sip: e.target.value})} />
              </div>
              <div className="space-y-2">
                <Label>Jabatan</Label>
                <Input value={formData.jabatan} onChange={e => setFormData({...formData, jabatan: e.target.value})} />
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
