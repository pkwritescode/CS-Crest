import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig, motion } from 'motion/react';
import { ShieldCheck } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { AppShell, getDefaultRouteForRole } from './components/common/AppShell.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { PortfolioPage } from './pages/PortfolioPage.tsx';
import { SubmitAchievementPage } from './pages/SubmitAchievementPage.tsx';
import { OnDutyPage } from './pages/OnDutyPage.tsx';
import { VerificationQueuePage } from './pages/VerificationQueuePage.tsx';
import { DirectoryPage } from './pages/DirectoryPage.tsx';
import { AdminPage } from './pages/AdminPage.tsx';
import { PublicPortfolioPage } from './pages/PublicPortfolioPage.tsx';
import type { UserRole } from './types/crest.ts';

function LoadingRegistryScreen() {
  return (
    <div className="min-h-screen crest-canvas flex items-center justify-center p-6">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="flex flex-col items-center gap-3.5"
      >
        <motion.span
          animate={{ scale: [1, 1.06, 1] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          className="w-10 h-10 rounded-xl bg-[#2E3FD1] text-white flex items-center justify-center shadow-md"
        >
          <ShieldCheck className="w-5 h-5" aria-hidden="true" />
        </motion.span>
        <span className="text-sm font-medium text-[#4A5162] tracking-tight">
          Loading CS Crest...
        </span>
      </motion.div>
    </div>
  );
}

function ProtectedRoute({
  allowedRoles,
  requireReviewQueue = false,
  children,
}: {
  allowedRoles: UserRole[];
  requireReviewQueue?: boolean;
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();

  if (loading) {
    return <LoadingRegistryScreen />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={getDefaultRouteForRole(user.role, user.canReviewQueue)} replace />;
  }

  if (requireReviewQueue && user.role !== 'ADMIN' && !user.canReviewQueue) {
    return <Navigate to="/od" replace />;
  }

  return <AppShell>{children}</AppShell>;
}

function AppRoutes() {
  const { user, loading } = useAuth();

  if (loading) {
    return <LoadingRegistryScreen />;
  }

  return (
    <Routes>
      <Route path="/p/:token" element={<PublicPortfolioPage />} />
      <Route
        path="/login"
        element={
          user ? (
            <Navigate to={getDefaultRouteForRole(user.role, user.canReviewQueue)} replace />
          ) : (
            <LoginPage />
          )
        }
      />

      <Route
        path="/portfolio"
        element={
          <ProtectedRoute allowedRoles={['STUDENT', 'TEACHER', 'ADMIN']}>
            <PortfolioPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/portfolio/:studentId"
        element={
          <ProtectedRoute allowedRoles={['STUDENT', 'TEACHER', 'ADMIN']}>
            <PortfolioPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/submit"
        element={
          <ProtectedRoute allowedRoles={['STUDENT']}>
            <SubmitAchievementPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/od"
        element={
          <ProtectedRoute allowedRoles={['TEACHER', 'ADMIN']}>
            <OnDutyPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/verification-queue"
        element={
          <ProtectedRoute allowedRoles={['TEACHER', 'ADMIN']} requireReviewQueue>
            <VerificationQueuePage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/directory"
        element={
          <ProtectedRoute allowedRoles={['TEACHER', 'ADMIN']}>
            <DirectoryPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/admin"
        element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <AdminPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="*"
        element={
          <Navigate
            to={user ? getDefaultRouteForRole(user.role, user.canReviewQueue) : '/login'}
            replace
          />
        }
      />
    </Routes>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </MotionConfig>
  );
}
