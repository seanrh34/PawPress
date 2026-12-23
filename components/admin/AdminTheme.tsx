'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
} from 'react';
import { FiMoon, FiSun } from 'react-icons/fi';

export type AdminTheme = 'light' | 'dark';

export const ADMIN_THEME_STORAGE_KEY = 'pawpress-admin-theme';

interface AdminThemeContextValue {
  theme: AdminTheme;
  toggleTheme: () => void;
  setTheme: (theme: AdminTheme) => void;
}

const AdminThemeContext = createContext<AdminThemeContextValue>({
  theme: 'light',
  toggleTheme: () => {},
  setTheme: () => {},
});

const listeners = new Set<() => void>();

function notifyThemeListeners() {
  listeners.forEach((listener) => listener());
}

function subscribeTheme(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === ADMIN_THEME_STORAGE_KEY) {
      listener();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

let memoryTheme: AdminTheme | null = null;
let memoryOverride = false;

export function getThemeSnapshot(): AdminTheme {
  if (memoryOverride && memoryTheme) {
    return memoryTheme;
  }
  try {
    return window.localStorage.getItem(ADMIN_THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return memoryTheme ?? 'light';
  }
}

export function applyAdminTheme(next: AdminTheme) {
  memoryTheme = next;
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.adminTheme = next;
  }
  try {
    window.localStorage.setItem(ADMIN_THEME_STORAGE_KEY, next);
    memoryOverride = false;
  } catch {
    memoryOverride = true;
  }
  notifyThemeListeners();
}

function getServerThemeSnapshot(): AdminTheme {
  return 'light';
}

export function AdminThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );

  useEffect(() => {
    document.documentElement.dataset.adminTheme = theme;
    return () => {
      delete document.documentElement.dataset.adminTheme;
    };
  }, [theme]);

  const setTheme = useCallback((next: AdminTheme) => {
    applyAdminTheme(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(getThemeSnapshot() === 'dark' ? 'light' : 'dark');
  }, [setTheme]);

  return (
    <AdminThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </AdminThemeContext.Provider>
  );
}

export function useAdminTheme() {
  return useContext(AdminThemeContext);
}

export function AdminThemeToggle() {
  const { theme, toggleTheme } = useAdminTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-pressed={isDark}
      aria-label={isDark ? 'Switch admin to light theme' : 'Switch admin to dark theme'}
      className="admin-btn admin-btn-ghost w-full justify-between"
    >
      <span className="inline-flex items-center gap-2">
        {isDark ? (
          <FiSun size={16} aria-hidden="true" />
        ) : (
          <FiMoon size={16} aria-hidden="true" />
        )}
        {isDark ? 'Light theme' : 'Dark theme'}
      </span>
      <span className="portal-label text-copy-muted" aria-hidden="true">
        {isDark ? 'Dark' : 'Light'}
      </span>
    </button>
  );
}
