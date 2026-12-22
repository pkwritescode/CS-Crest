import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onIdTokenChanged, signInWithPopup, signOut as firebaseSignOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import { apiRequest, setApiToken } from '../services/apiClient.ts';
import type {
  AcademicYearItem,
  AuthUser,
  CategoryItem,
  NotificationItem,
  UserRole,
} from '../types/crest.ts';

export interface FacultyMember {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  canReviewQueue?: boolean;
  institutionalId: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  authError: string | null;
  academicYears: AcademicYearItem[];
  categories: CategoryItem[];
  faculty: FacultyMember[];
  notifications: NotificationItem[];
  unreadNotifications: number;
  signInWithGoogle: () => Promise<AuthUser | null>;
  signOut: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  refreshMeta: () => Promise<void>;
  updatePreferences: (prefs: {
    portfolioTheme?: string;
    portraitUrl?: string | null;
    portfolioBio?: string | null;
  }) => Promise<AuthUser | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [academicYears, setAcademicYears] = useState<AcademicYearItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [faculty, setFaculty] = useState<FacultyMember[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const refreshMeta = useCallback(async () => {
    try {
      const meta = await apiRequest<{
        academicYears: AcademicYearItem[];
        categories: CategoryItem[];
        faculty: FacultyMember[];
      }>('/meta');
      setAcademicYears(meta.academicYears);
      setCategories(meta.categories);
      setFaculty(meta.faculty);
    } catch (err) {
      console.error('Failed to refresh metadata:', err);
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    try {
      const data = await apiRequest<{ unreadCount: number; items: NotificationItem[] }>(
        '/notifications'
      );
      setNotifications(data.items);
      setUnreadNotifications(data.unreadCount);
    } catch (err) {
      console.error('Failed to refresh notifications:', err);
    }
  }, []);

  const hydrateWorkspace = useCallback(async () => {
    await Promise.all([refreshMeta(), refreshNotifications()]);
  }, [refreshMeta, refreshNotifications]);

  const signInWithGoogle = useCallback(async (): Promise<AuthUser | null> => {
    setAuthError(null);
    try {
      const credential = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await credential.user.getIdToken();
      setApiToken(idToken);
      const res = await apiRequest<{ user: AuthUser }>('/auth/session', {
        method: 'POST',
      });
      setUser(res.user);
      await hydrateWorkspace();
      return res.user;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Google sign-in could not be completed. Please try again.';
      setAuthError(msg);
      return null;
    }
  }, [hydrateWorkspace]);

  const signOut = useCallback(async () => {
    setApiToken(null);
    setUser(null);
    setNotifications([]);
    setUnreadNotifications(0);
    document.documentElement.dataset.theme = 'executive-obsidian';
    document.documentElement.dataset.themeMode = 'light';
    try {
      await firebaseSignOut(auth);
    } catch {
      // Ignore Firebase sign-out errors
    }
  }, []);

  const markNotificationRead = useCallback(async (id: string) => {
    try {
      await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
      setUnreadNotifications((prev) => Math.max(0, prev - 1));
    } catch (err) {
      console.error('Failed to mark notification read:', err);
    }
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    try {
      await apiRequest('/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadNotifications(0);
    } catch (err) {
      console.error('Failed to mark all notifications read:', err);
    }
  }, []);

  const updatePreferences = useCallback(
    async (prefs: {
      portfolioTheme?: string;
      portraitUrl?: string | null;
      portfolioBio?: string | null;
    }): Promise<AuthUser | null> => {
      const prevTheme = document.documentElement.dataset.theme;
      const prevMode = document.documentElement.dataset.themeMode;
      if (prefs.portfolioTheme) {
        document.documentElement.dataset.theme = prefs.portfolioTheme;
        document.documentElement.dataset.themeMode =
          prefs.portfolioTheme === 'retro-arcade' || prefs.portfolioTheme === 'midnight-gold'
            ? 'dark'
            : 'light';
      }
      try {
        const res = await apiRequest<{ user: AuthUser }>('/users/me/preferences', {
          method: 'PATCH',
          body: JSON.stringify(prefs),
        });
        setUser(res.user);
        return res.user;
      } catch (err) {
        if (prevTheme) document.documentElement.dataset.theme = prevTheme;
        if (prevMode) document.documentElement.dataset.themeMode = prevMode;
        console.error('Failed to update theme preferences:', err);
        throw err;
      }
    },
    []
  );

  // Persist and auto-refresh Firebase Auth sessions across reloads
  useEffect(() => {
    let cancelled = false;
    const unsubscribe = onIdTokenChanged(auth, async (firebaseUser) => {
      if (cancelled) return;
      if (!firebaseUser) {
        setApiToken(null);
        setUser(null);
        setLoading(false);
        return;
      }
      try {
        const idToken = await firebaseUser.getIdToken();
        setApiToken(idToken);
        const res = await apiRequest<{ user: AuthUser }>('/auth/session', {
          method: 'POST',
        });
        if (!cancelled) {
          setUser(res.user);
          await hydrateWorkspace();
        }
      } catch (err) {
        console.error('Failed to restore Firebase session:', err);
        if (!cancelled) {
          setApiToken(null);
          setUser(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [hydrateWorkspace]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authError,
        academicYears,
        categories,
        faculty,
        notifications,
        unreadNotifications,
        signInWithGoogle,
        signOut,
        refreshNotifications,
        markNotificationRead,
        markAllNotificationsRead,
        refreshMeta,
        updatePreferences,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
