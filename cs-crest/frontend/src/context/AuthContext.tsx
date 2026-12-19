import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { signInWithPopup, signOut as firebaseSignOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import { apiRequest, setApiToken } from '../services/apiClient.ts';
import type {
  AcademicYearItem,
  AuthUser,
  CategoryItem,
  NotificationItem,
  UserRole,
} from '../types/crest.ts';

export interface SandboxPersona {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  canReviewQueue?: boolean;
  institutionalId: string;
}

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
  personas: SandboxPersona[];
  academicYears: AcademicYearItem[];
  categories: CategoryItem[];
  faculty: FacultyMember[];
  notifications: NotificationItem[];
  unreadNotifications: number;
  signInWithGoogle: () => Promise<AuthUser | null>;
  signInAsPersona: (email: string) => Promise<AuthUser | null>;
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
  const [personas, setPersonas] = useState<SandboxPersona[]>([]);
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

  const signInAsPersona = useCallback(
    async (email: string): Promise<AuthUser | null> => {
      setAuthError(null);
      try {
        const res = await apiRequest<{ accessToken: string; user: AuthUser }>(
          '/auth/demo-session',
          {
            method: 'POST',
            body: JSON.stringify({ email }),
          }
        );
        setApiToken(res.accessToken);
        setUser(res.user);
        await hydrateWorkspace();
        return res.user;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to sign in.';
        setAuthError(msg);
        return null;
      }
    },
    [hydrateWorkspace]
  );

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
          : 'Google sign-in could not be completed. You may also preview an institutional role below.';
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
      // Ignore Firebase sign-out errors if user was in sandbox session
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

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      try {
        const list = await apiRequest<SandboxPersona[]>('/auth/personas');
        if (!cancelled) {
          setPersonas(list);
        }

        // Optional ?autostart=1 support for direct workspace launch
        const params = new URLSearchParams(window.location.search);
        if (params.get('autostart') === '1' && list.length > 0) {
          const requestedRole = (params.get('role') || 'student').toUpperCase();
          const target =
            list.find((p) => p.role === requestedRole) || list[0];
          if (target && !cancelled) {
            await signInAsPersona(target.email);
          }
        }
      } catch (err) {
        console.error('Failed to bootstrap institutional personas:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    bootstrap();
    return () => {
      cancelled = true;
    };
  }, [signInAsPersona]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authError,
        personas,
        academicYears,
        categories,
        faculty,
        notifications,
        unreadNotifications,
        signInWithGoogle,
        signInAsPersona,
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
