import React, { useState } from 'react';
import { useNavigate, useLocation, Outlet } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

const SURAT_TYPES = [
  { id: 'skd', label: 'SKD (Sehat)', icon: '📄' },
  { id: 'ski', label: 'SKI (Istirahat)', icon: '🛌' },
  { id: 'skb', label: 'SKB (Berobat)', icon: '🏥' },
  { id: 'catin', label: 'CATIN (Nikah)', icon: '💍' },
  { id: 'skbn', label: 'SKBN (Narkoba)', icon: '🧪' },
  { id: 'skh', label: 'SKH (Hamil)', icon: '🤰' },
  { id: 'sksh', label: 'SKSH (Haji)', icon: '🕋' },
  { id: 'skv', label: 'SKV (Vaksin)', icon: '💉' },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'PT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAdmin, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isCurrentAction = (path: string) => location.pathname.startsWith(path);

  const handleNavigate = (path: string) => {
    setMobileMenuOpen(false);
    navigate(path);
  };

  const handleLogout = async () => {
    setMobileMenuOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  const displayName = user?.nama || user?.username || 'Petugas';
  const displayRole = user?.role === 'Admin' ? 'Administrator' : 'Operator Pelayanan';
  const initials = getInitials(displayName);

  const sidebarContent = (
    <>
      <div className="p-6 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-3 cursor-pointer" onClick={() => handleNavigate('/dashboard')}>
          <div className="w-8 h-8 bg-blue-600 rounded flex items-center justify-center shrink-0">
            <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
          </div>
          <div className="text-white overflow-hidden">
            <h1 className="text-xs font-bold tracking-widest uppercase opacity-60 truncate">MediSign Elite</h1>
            <p className="text-[10px] text-slate-400 truncate">Puskesmas Kalitengah</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="md:hidden text-slate-400 hover:text-white p-1"
          aria-label="Tutup menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
        <div className="text-[10px] font-bold text-slate-500 uppercase px-3 py-2 tracking-wider">Layanan Surat</div>
        {SURAT_TYPES.map((type) => {
          const path = `/surat/${type.id}`;
          const active = isCurrentAction(path);
          return (
            <button
              key={type.id}
              onClick={() => handleNavigate(path)}
              className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium transition-colors ${
                active
                  ? 'bg-blue-600/10 text-blue-400 border-l-4 border-blue-500'
                  : 'text-slate-400 border-l-4 border-transparent hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span className="w-5 text-center">{type.icon}</span> {type.label}
            </button>
          );
        })}

        <div className="pt-4">
          <div className="text-[10px] font-bold text-slate-500 uppercase px-3 py-2 tracking-wider">Administrasi</div>
          <button
            onClick={() => handleNavigate('/dashboard')}
            className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium ${
              location.pathname === '/dashboard'
                ? 'bg-blue-600/10 text-blue-400 border-l-4 border-blue-500'
                : 'text-slate-400 border-l-4 border-transparent hover:bg-slate-800 hover:text-white'
            }`}
          >
            <span className="w-5 text-center">📊</span> Dashboard Terpadu
          </button>
          <button
            onClick={() => handleNavigate('/history')}
            className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium ${
              location.pathname === '/history'
                ? 'bg-blue-600/10 text-blue-400 border-l-4 border-blue-500'
                : 'text-slate-400 border-l-4 border-transparent hover:bg-slate-800 hover:text-white'
            }`}
          >
            <span className="w-5 text-center">⏱️</span> Riwayat Entry
          </button>
          {isAdmin && (
            <button
              onClick={() => handleNavigate('/settings')}
              className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium ${
                location.pathname.startsWith('/settings')
                  ? 'bg-blue-600/10 text-blue-400 border-l-4 border-blue-500'
                  : 'text-slate-400 border-l-4 border-transparent hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span className="w-5 text-center">⚙️</span> Pengaturan
            </button>
          )}
        </div>
      </nav>

      <div className="p-4 border-t border-slate-800 bg-slate-900/50">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-[10px] font-bold text-white shrink-0">
            {initials}
          </div>
          <div className="overflow-hidden flex-1">
            <p className="text-xs font-semibold text-white truncate">{displayName}</p>
            <p className="text-[10px] text-slate-400 truncate mt-0.5">{displayRole}</p>
          </div>
          <button
            type="button"
            className="text-slate-400 hover:text-white ml-auto p-1"
            onClick={handleLogout}
            title="Keluar Sistem"
            aria-label="Keluar Sistem"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
              />
            </svg>
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="h-screen bg-slate-50 font-sans flex text-slate-900 overflow-hidden">
      {/* DESKTOP SIDEBAR */}
      <aside className="w-64 bg-slate-900 flex-col shrink-0 hidden md:flex">
        {sidebarContent}
      </aside>

      {/* MOBILE DRAWER */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[80vw] bg-slate-900 flex flex-col shrink-0 z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* MAIN CONTENT */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* MOBILE TOP BAR */}
        <div className="md:hidden h-14 bg-slate-900 text-white px-4 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="p-2 -ml-2 text-slate-300 hover:text-white"
            aria-label="Buka menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="text-xs font-bold tracking-widest uppercase">MediSign Elite</span>
          <button
            type="button"
            onClick={handleLogout}
            className="text-xs font-medium text-slate-300 hover:text-white"
          >
            Keluar
          </button>
        </div>

        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
