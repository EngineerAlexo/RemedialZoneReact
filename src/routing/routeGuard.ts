import AsyncStorage from '@react-native-async-storage/async-storage';

export const PUBLIC_ROUTES = new Set([
  '/splash',
  '/login',
  '/signup',
  '/payment-verification',
  '/admin-login',
]);

// Storage keys mirrored verbatim from lib/services/user_session_state.dart
export const SessionKeys = {
  currentUserUidKey: 'CurrentUserUid',
  isLoggedInKey: 'IsLoggedIn',
  currentUserKey: 'CurrentUser',
  rememberEmailKey: 'RememberEmail',
  rememberPasswordKey: 'RememberPassword',
  rememberMeKey: 'RememberMe',
  darkModeKey: 'DarkMode',
  adminUserIdKey: 'AdminUserId',
  hasRegisteredKey: 'HasRegistered',
  userStreamKey: 'UserStream',
} as const;

export async function resolveRouteRedirect(matchedLocation: string): Promise<string | null> {
  if (PUBLIC_ROUTES.has(matchedLocation) || matchedLocation === '/') {
    return null;
  }

  // Dedicated check for Admin Dashboard (matches app_router.dart lines 70-77)
  if (matchedLocation === '/admin-dashboard') {
    const adminUserId = (await AsyncStorage.getItem(SessionKeys.adminUserIdKey)) ?? '';
    if (!adminUserId) {
      return '/admin-login';
    }
    return null;
  }

  // Standard protected student routes (matches app_router.dart lines 80-88)
  const isLoggedInRaw = await AsyncStorage.getItem(SessionKeys.isLoggedInKey);
  const isLoggedIn = isLoggedInRaw === 'true';
  if (!isLoggedIn) {
    const hasRegisteredRaw = await AsyncStorage.getItem(SessionKeys.hasRegisteredKey);
    const hasRegistered = hasRegisteredRaw === 'true';
    const currentUser = (await AsyncStorage.getItem(SessionKeys.currentUserKey)) ?? '';
    const rememberEmail = (await AsyncStorage.getItem(SessionKeys.rememberEmailKey)) ?? '';
    const hasUser = currentUser.length > 0 || rememberEmail.length > 0;
    return hasRegistered || hasUser ? '/login' : '/signup';
  }

  return null;
}
