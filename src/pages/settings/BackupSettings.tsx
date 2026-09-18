import React, { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Download, Upload } from 'lucide-react';
import * as XLSX from 'xlsx';

export default function BackupSettings() {
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);

  const handleExport = async () => {
    setLoading(true);
    try {
      // Fetch data
      const { data: pasienData, error: pError } = await supabase.from('pasien').select('*');
      if (pError) throw pError;
      
      const { data: suratData, error: sError } = await supabase.from('surat_keterangan').select('*');
      if (sError) throw sError;

      // Create workbook
      const wb = XLSX.utils.book_new();
      
      const wsPasien = XLSX.utils.json_to_sheet(pasienData || []);
      XLSX.utils.book_append_sheet(wb, wsPasien, "Pasien");
      
      // Parse JSON fields in surat_keterangan
      const formattedSurat = (suratData || []).map(s => {
        return {
          ...s,
          data_klinis: s.data_klinis ? JSON.stringify(s.data_klinis) : ''
        };
      });
      const wsSurat = XLSX.utils.json_to_sheet(formattedSurat);
      XLSX.utils.book_append_sheet(wb, wsSurat, "Surat Keterangan");

      // Save file
      XLSX.writeFile(wb, `Backup_MediSign_${new Date().toISOString().split('T')[0]}.xlsx`);
    } catch (err) {
      console.error('Export error', err);
      alert('Gagal mengekspor data.');
    } finally {
      setLoading(false);
    }
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!window.confirm('Mengimpor data akan menambahkan data dari file ke database. Lanjutkan?')) {
      e.target.value = '';
      return;
    }

    setImporting(true);
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        
        const wsPasien = wb.Sheets["Pasien"];
        if (wsPasien) {
          const pasienData: any[] = XLSX.utils.sheet_to_json(wsPasien);
          if (pasienData.length > 0) {
            const { error } = await supabase.from('pasien').upsert(pasienData, { onConflict: 'id' });
            if (error) console.error("Pasien import error", error);
          }
        }
        
        const wsSurat = wb.Sheets["Surat Keterangan"];
        if (wsSurat) {
          const suratData: any[] = XLSX.utils.sheet_to_json(wsSurat);
          const parsedSurat = suratData.map(s => ({
            ...s,
            data_klinis: s.data_klinis ? JSON.parse(s.data_klinis) : {}
          }));
          if (parsedSurat.length > 0) {
            const { error } = await supabase.from('surat_keterangan').upsert(parsedSurat, { onConflict: 'id' });
            if (error) console.error("Surat import error", error);
          }
        }
        
        alert('Impor data berhasil.');
      } catch (err) {
        console.error('Import error', err);
        alert('Gagal mengimpor data. Pastikan format file sesuai.');
      } finally {
        setImporting(false);
        e.target.value = '';
      }
    };
    reader.readAsBinaryString(file);
  };

  return (
    <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm max-w-2xl">
      <h3 className="text-lg font-bold text-slate-800 mb-2">Backup & Sinkronisasi Data</h3>
      <p className="text-sm text-slate-500 mb-6">Cadangkan seluruh data pasien dan riwayat surat ke format Excel, atau pulihkan data dari file cadangan sebelumnya.</p>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="border border-slate-200 rounded-xl p-6 flex flex-col items-center text-center">
          <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mb-4">
            <Download className="w-6 h-6" />
          </div>
          <h4 className="font-bold text-slate-800 mb-2">Export Data</h4>
          <p className="text-xs text-slate-500 mb-4">Unduh seluruh data (Pasien dan Riwayat Surat) dalam format .xlsx</p>
          <Button onClick={handleExport} disabled={loading} className="w-full mt-auto">
            {loading ? 'Mengekspor...' : 'Download Backup'}
          </Button>
        </div>
        
        <div className="border border-slate-200 rounded-xl p-6 flex flex-col items-center text-center relative overflow-hidden">
          <div className="w-12 h-12 bg-green-50 text-green-600 rounded-full flex items-center justify-center mb-4">
            <Upload className="w-6 h-6" />
          </div>
          <h4 className="font-bold text-slate-800 mb-2">Import Data</h4>
          <p className="text-xs text-slate-500 mb-4">Unggah file backup .xlsx untuk disinkronkan ke dalam database.</p>
          <div className="mt-auto w-full relative">
            <Button disabled={importing} variant="outline" className="w-full bg-slate-50">
              {importing ? 'Mengimpor...' : 'Pilih File Backup'}
            </Button>
            <input 
              type="file" 
              accept=".xlsx, .xls"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              onChange={handleImport}
              disabled={importing}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
