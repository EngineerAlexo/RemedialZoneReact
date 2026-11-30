import { Platform } from 'react-native';

export const AppColors = {
  // Primary seed color (Deep Oceanic / Royal Indigo)
  primarySeed: '#1E56A0',

  // Brand Accents
  accentCyan: '#00B4D8',
  accentAmber: '#FF9E00',
  accentEmerald: '#10B981',
  accentRose: '#F43F5E',
  accentPurple: '#8B5CF6',
  accentTeal: '#14B8A6',
  accentIndigo: '#6366F1',
  error: '#EF4444',
  darkCard: '#1E293B',
  lightCard: '#FFFFFF',

  // Neutral tones - Light
  lightScaffold: '#F8FAFC',
  lightSurface: '#FFFFFF',
  lightSurfaceVariant: '#F1F5F9',
  lightTextPrimary: '#0F172A',
  lightTextSecondary: '#64748B',
  lightBorder: '#E2E8F0',

  // Neutral tones - Dark
  darkScaffold: '#0F172A',
  darkSurface: '#1E293B',
  darkSurfaceVariant: '#334155',
  darkTextPrimary: '#F8FAFC',
  darkTextSecondary: '#94A3B8',
  darkBorder: '#334155',

  // Dark mode primary & button colors from AppTheme.darkTheme
  darkPrimary: '#64B5F6',
  darkButtonBg: '#2563EB',
  darkAccentBlue: '#60A5FA',

  // Gradient presets
  primaryGradient: ['#1E56A0', '#0077B6'] as const,
  headerGradient: ['#164282', '#1E56A0', '#0077B6'] as const,
  vipGradient: ['#F59E0B', '#D97706', '#B45309'] as const,
  cardAccentGradient: ['#00B4D8', '#0077B6'] as const,
} as const;

export const AppRadius = {
  sm: 8,
  md: 12,
  lg: 18,
  xl: 24,
  xxl: 32,
} as const;

export const AppSpacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const AppFonts = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semiBold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extraBold: 'PlusJakartaSans_800ExtraBold',
  fallback: Platform.select({ android: 'sans-serif', default: 'System' }),
} as const;

export interface AppThemeColors {
  isDark: boolean;
  scaffold: string;
  surface: string;
  surfaceVariant: string;
  card: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
  primary: string;
  appBarBg: string;
  inputBg: string;
}

export function getThemeColors(isDark: boolean): AppThemeColors {
  return isDark
    ? {
        isDark: true,
        scaffold: AppColors.darkScaffold,
        surface: AppColors.darkSurface,
        surfaceVariant: AppColors.darkSurfaceVariant,
        card: AppColors.darkCard,
        textPrimary: AppColors.darkTextPrimary,
        textSecondary: AppColors.darkTextSecondary,
        border: AppColors.darkBorder,
        primary: AppColors.darkPrimary,
        appBarBg: AppColors.darkSurface,
        inputBg: 'rgba(51, 65, 85, 0.5)',
      }
    : {
        isDark: false,
        scaffold: AppColors.lightScaffold,
        surface: AppColors.lightSurface,
        surfaceVariant: AppColors.lightSurfaceVariant,
        card: AppColors.lightCard,
        textPrimary: AppColors.lightTextPrimary,
        textSecondary: AppColors.lightTextSecondary,
        border: AppColors.lightBorder,
        primary: AppColors.primarySeed,
        appBarBg: AppColors.primarySeed,
        inputBg: '#FFFFFF',
      };
}
