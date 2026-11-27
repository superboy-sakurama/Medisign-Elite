import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Surat from './pages/Surat';
import Verify from './pages/Verify';
import History from './pages/History';
import Settings from './pages/Settings';
import AppLayout from './components/AppLayout';

function RootRedirect() {
  const { isAuthenticated } = useAuth();
  return <Navigate to={isAuthenticated ? '/dashboard' : '/login'} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/login" element={<Login />} />

          {/* Semua rute internal wajib melewati autentikasi */}
          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/surat/:jenis_surat" element={<Surat />} />
              <Route path="/history" element={<History />} />
              <Route
                path="/settings/*"
                element={
                  <ProtectedRoute requiredRole="Admin">
                    <Settings />
                  </ProtectedRoute>
                }
              />
            </Route>
          </Route>

          {/* Halaman publik verifikasi QR surat keterangan */}
          <Route path="/verify/:id" element={<Verify />} />

          {/* Rute tidak dikenal diarahkan ke login */}
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
