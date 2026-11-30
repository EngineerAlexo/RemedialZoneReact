import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppThemeColors, getThemeColors } from '../theme/appTheme';

export type AppThemeMode = 'system' | 'light' | 'dark';

const THEME_KEY = 'app_theme_mode';

interface ThemeContextValue {
  themeMode: AppThemeMode;
  isDark: boolean;
  colors: AppThemeColors;
  toggleTheme: () => Promise<void>;
  setThemeMode: (mode: AppThemeMode) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [themeMode, setThemeModeState] = useState<AppThemeMode>('system');

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const savedMode = await AsyncStorage.getItem(THEME_KEY);
        if (!mounted) return;
        if (savedMode === 'dark') {
          setThemeModeState('dark');
        } else if (savedMode === 'light') {
          setThemeModeState('light');
        } else {
          setThemeModeState('system');
        }
      } catch {
        // Ignore storage errors and keep system default
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const setThemeMode = async (mode: AppThemeMode): Promise<void> => {
    setThemeModeState(mode);
    if (mode === 'dark') {
      await AsyncStorage.setItem(THEME_KEY, 'dark');
    } else if (mode === 'light') {
      await AsyncStorage.setItem(THEME_KEY, 'light');
    } else {
      await AsyncStorage.removeItem(THEME_KEY);
    }
  };

  const toggleTheme = async (): Promise<void> => {
    if (themeMode === 'dark') {
      await setThemeMode('light');
    } else {
      await setThemeMode('dark');
    }
  };

  const isDark = themeMode === 'dark' || (themeMode === 'system' && systemScheme === 'dark');

  const value = useMemo<ThemeContextValue>(
    () => ({
      themeMode,
      isDark,
      colors: getThemeColors(isDark),
      toggleTheme,
      setThemeMode,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [themeMode, isDark],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useAppTheme must be used inside ThemeProvider');
  }
  return ctx;
}
