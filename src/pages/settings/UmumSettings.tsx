import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function UmumSettings() {
  const [instansi, setInstansi] = useState({
    nama: '',
    alamat: '',
    telepon: '',
    email: '',
    website: '',
    logo: ''
  });

  useEffect(() => {
    const saved = localStorage.getItem('app_instansi');
    if (saved) {
      setInstansi(JSON.parse(saved));
    }
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInstansi({ ...instansi, [e.target.name]: e.target.value });
  };

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setInstansi({ ...instansi, logo: reader.result as string });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSave = () => {
    localStorage.setItem('app_instansi', JSON.stringify(instansi));
    alert('Pengaturan umum berhasil disimpan.');
  };

  return (
    <div className="max-w-2xl bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
      <h3 className="text-lg font-bold text-slate-800 mb-6">Pengaturan Instansi</h3>
      
      <div className="space-y-4">
        <div className="space-y-2">
          <Label>Nama Instansi</Label>
          <Input name="nama" value={instansi.nama} onChange={handleChange} placeholder="Contoh: Puskesmas Kalitengah" />
        </div>
        
        <div className="space-y-2">
          <Label>Alamat</Label>
          <Input name="alamat" value={instansi.alamat} onChange={handleChange} placeholder="Alamat lengkap" />
        </div>
        
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>No. Telepon</Label>
            <Input name="telepon" value={instansi.telepon} onChange={handleChange} placeholder="08123456789" />
          </div>
          <div className="space-y-2">
            <Label>Email</Label>
            <Input type="email" name="email" value={instansi.email} onChange={handleChange} placeholder="email@instansi.com" />
          </div>
        </div>
        
        <div className="space-y-2">
          <Label>Website</Label>
          <Input name="website" value={instansi.website} onChange={handleChange} placeholder="https://www.instansi.com" />
        </div>

        <div className="space-y-2">
          <Label>Logo Instansi</Label>
          <div className="flex items-center gap-4">
            {instansi.logo && (
              <img src={instansi.logo} alt="Logo" className="w-16 h-16 object-contain border rounded-lg" />
            )}
            <Input type="file" accept="image/*" onChange={handleLogoChange} />
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100">
          <Button onClick={handleSave} className="w-full sm:w-auto">Simpan Pengaturan</Button>
        </div>
      </div>
    </div>
  );
}
