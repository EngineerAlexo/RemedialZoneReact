import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { Stack, usePathname, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ThemeProvider, useAppTheme } from '../src/providers/ThemeProvider';
import { resolveRouteRedirect } from '../src/routing/routeGuard';
import { UserSessionMonitorService } from '../src/services/userSessionMonitorService';
import { showAlert } from '../src/utils/appAlert';

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  const { isDark, colors } = useAppTheme();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    UserSessionMonitorService.onRevokeAccess = (title, message) => {
      router.replace('/login');
      setTimeout(() => {
        showAlert(title, message);
      }, 50);
    };
    return () => {
      UserSessionMonitorService.onRevokeAccess = null;
    };
  }, [router]);

  useEffect(() => {
    let active = true;
    (async () => {
      const target = await resolveRouteRedirect(pathname);
      if (active && target && target !== pathname) {
        router.replace(target as never);
      }
    })();
    return () => {
      active = false;
    };
  }, [pathname, router]);

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          contentStyle: { backgroundColor: colors.scaffold },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="splash" />
        <Stack.Screen name="login" />
        <Stack.Screen name="signup" />
        <Stack.Screen name="payment-verification" />
        <Stack.Screen name="home" />
        <Stack.Screen name="courses" />
        <Stack.Screen name="notes" />
        <Stack.Screen name="vip" />
        <Stack.Screen name="chapter" />
        <Stack.Screen name="quiz" />
        <Stack.Screen name="pdf-viewer" />
        <Stack.Screen name="admin-login" />
        <Stack.Screen name="admin-dashboard" />
        <Stack.Screen name="challenges" />
        <Stack.Screen name="challenge-detail" />
        <Stack.Screen name="challenges/[id]" />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <ThemeProvider>
      <RootNavigator />
    </ThemeProvider>
  );
}
