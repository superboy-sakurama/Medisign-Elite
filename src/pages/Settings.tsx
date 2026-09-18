import React, { useState } from 'react';
import { Routes, Route, useNavigate, useLocation, Navigate } from 'react-router-dom';
import UmumSettings from './settings/UmumSettings';
import TenagaMedisSettings from './settings/TenagaMedisSettings';
import PenggunaSettings from './settings/PenggunaSettings';
import BackupSettings from './settings/BackupSettings';

export default function Settings() {
  const navigate = useNavigate();
  const location = useLocation();

  const tabs = [
    { id: 'umum', label: 'Umum' },
    { id: 'medis', label: 'Tenaga Medis' },
    { id: 'pengguna', label: 'Pengguna' },
    { id: 'backup', label: 'Backup Data' },
  ];

  const currentTab = location.pathname.split('/').pop() || 'umum';

  return (
    <div className="flex flex-col h-full bg-slate-50">
      <header className="h-16 bg-white border-b border-slate-200 flex items-center px-8 shrink-0">
        <h2 className="text-lg font-bold text-slate-800">Pengaturan Sistem</h2>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Settings Sidebar */}
        <div className="w-64 bg-white border-r border-slate-200 flex flex-col shrink-0">
          <nav className="p-4 space-y-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => navigate(`/settings/${tab.id}`)}
                className={`w-full text-left px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  currentTab === tab.id
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Settings Content */}
        <div className="flex-1 overflow-y-auto p-8">
          <Routes>
            <Route path="/" element={<Navigate to="umum" replace />} />
            <Route path="umum" element={<UmumSettings />} />
            <Route path="medis" element={<TenagaMedisSettings />} />
            <Route path="pengguna" element={<PenggunaSettings />} />
            <Route path="backup" element={<BackupSettings />} />
          </Routes>
        </div>
      </div>
    </div>
  );
}
