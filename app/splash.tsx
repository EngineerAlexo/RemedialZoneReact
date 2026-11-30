import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useAppTheme } from '../src/providers/ThemeProvider';
import { SessionKeys } from '../src/routing/routeGuard';
import { FirestoreService, UserAccountStatus } from '../src/services/firestoreService';
import { sessionMonitor } from '../src/services/userSessionMonitorService';
import { UserSessionState } from '../src/services/userSessionState';
import { AppColors, AppFonts, AppSpacing } from '../src/theme/appTheme';
import { showAlert } from '../src/utils/appAlert';

const firestoreService = new FirestoreService();

export default function SplashRoute() {
  const { isDark, colors } = useAppTheme();
  const router = useRouter();

  const [fadeAnim] = useState(() => new Animated.Value(0));
  const [scaleAnim] = useState(() => new Animated.Value(0.8));

  useEffect(() => {
    let mounted = true;

    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 1200,
        easing: Easing.in(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 1,
        duration: 1200,
        easing: Easing.out(Easing.back(1.5)),
        useNativeDriver: true,
      }),
    ]).start();

    const runNavigation = async () => {
      await new Promise((resolve) => setTimeout(resolve, 1800));
      if (!mounted) return;

      const isLoggedIn = (await AsyncStorage.getItem(SessionKeys.isLoggedInKey)) === 'true';
      if (!mounted) return;

      if (isLoggedIn) {
        const uid = await UserSessionState.getCurrentUserUid();
        if (uid.length > 0) {
          const status = await firestoreService.checkUserAccountStatusAsync(uid);
          if (status === UserAccountStatus.notApproved || status === UserAccountStatus.deleted) {
            await UserSessionState.clearUserSession({ clearRememberCredentials: true });
            if (!mounted) return;
            router.replace('/login');
            setTimeout(() => {
              showAlert(
                status === UserAccountStatus.deleted ? 'Account Deleted' : 'Access Denied',
                status === UserAccountStatus.deleted
                  ? 'Your account has been deleted by admin.'
                  : 'Your account has been rejected or disabled by admin.',
              );
            }, 50);
            return;
          }

          const userDoc = await firestoreService.getUserDocumentAsync(uid);
          if (userDoc && userDoc.stream.length > 0) {
            await UserSessionState.setUserStream(userDoc.stream);
          }
        }

        if (mounted) {
          sessionMonitor.startMonitoring(uid);
          router.replace('/home');
        }
      } else {
        const hasRegistered = (await AsyncStorage.getItem(SessionKeys.hasRegisteredKey)) === 'true';
        const currentUser = (await AsyncStorage.getItem(SessionKeys.currentUserKey)) ?? '';
        const rememberEmail = (await AsyncStorage.getItem(SessionKeys.rememberEmailKey)) ?? '';
        const hasUser = currentUser.length > 0 || rememberEmail.length > 0;
        if (hasRegistered || hasUser) {
          router.replace('/login');
        } else {
          router.replace('/signup');
        }
      }
    };

    void runNavigation();
    return () => {
      mounted = false;
    };
  }, [fadeAnim, router, scaleAnim]);

  return (
    <View style={[styles.container, { backgroundColor: colors.scaffold }]}>
      <Animated.View
        style={[
          styles.centerContent,
          {
            opacity: fadeAnim,
            transform: [{ scale: scaleAnim }],
          },
        ]}
      >
        <View style={styles.logoWrap}>
          {/* TODO(phase-2): optimize verbatim app_icon.png */}
          <Image source={require('../assets/app_icon.png')} style={styles.logo} />
        </View>

        <View style={{ height: AppSpacing.lg }} />
        <Text style={[styles.title, { color: isDark ? '#FFFFFF' : AppColors.lightTextPrimary }]}>
          Remedial Zone
        </Text>
        <View style={{ height: AppSpacing.xs }} />
        <Text
          style={[
            styles.subtitle,
            { color: isDark ? AppColors.darkTextSecondary : AppColors.lightTextSecondary },
          ]}
        >
          Your Remedial Learning Hub
        </Text>
        <View style={{ height: AppSpacing.xxl }} />
        <ActivityIndicator
          size="small"
          color={isDark ? AppColors.accentCyan : AppColors.primarySeed}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoWrap: {
    width: 104,
    height: 104,
    borderRadius: 52,
    overflow: 'hidden',
    elevation: 10,
    shadowColor: AppColors.primarySeed,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
  },
  logo: {
    width: 104,
    height: 104,
    resizeMode: 'cover',
  },
  title: {
    fontFamily: AppFonts.bold,
    fontSize: 24,
    fontWeight: 'bold',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontFamily: AppFonts.regular,
    fontSize: 14,
  },
});
