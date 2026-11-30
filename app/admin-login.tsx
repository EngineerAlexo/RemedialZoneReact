import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BouncingWidget } from '../src/components/motion/BouncingWidget';
import { useAppTheme } from '../src/providers/ThemeProvider';
import { SessionKeys } from '../src/routing/routeGuard';
import { AdminService } from '../src/services/adminService';
import { FirebaseAuthService } from '../src/services/firebaseAuthService';
import { AppColors, AppFonts, AppRadius, AppSpacing } from '../src/theme/appTheme';
import { showAlert } from '../src/utils/appAlert';

const authService = new FirebaseAuthService();
const adminService = new AdminService();

function safeDecode(raw?: string): string {
  if (!raw) return '';
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export default function AdminLoginRoute() {
  const { isDark, colors } = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();

  const [email, setEmail] = useState(() =>
    safeDecode(typeof params.email === 'string' ? params.email : ''),
  );
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [obscurePassword, setObscurePassword] = useState(true);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  const validate = (): boolean => {
    const next: typeof errors = {};
    if (email.trim().length === 0) {
      next.email = 'Please enter your admin email';
    }
    if (password.length === 0) {
      next.password = 'Please enter your admin password';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const onLoginClicked = async () => {
    if (!validate()) return;
    const cleanEmail = email.trim();
    setIsLoading(true);

    try {
      const auth = await authService.loginAsync(cleanEmail, password);
      if (!auth.success) {
        showAlert('Login Failed', auth.errorMessage);
        return;
      }

      const user = await adminService.getUserByIdAsync(auth.uid);
      if (!user) {
        showAlert('Access Denied', 'User profile not found.');
        return;
      }

      if (!user.isApproved || user.role.toLowerCase() !== 'admin') {
        showAlert('Access Denied', 'Only admin users can access this dashboard.');
        return;
      }

      await AsyncStorage.setItem(SessionKeys.adminUserIdKey, auth.uid);
      await AsyncStorage.setItem(SessionKeys.isLoggedInKey, 'true');
      await AsyncStorage.setItem(SessionKeys.currentUserKey, cleanEmail);
      await AsyncStorage.setItem(SessionKeys.currentUserUidKey, auth.uid);

      router.replace('/admin-dashboard');
    } catch (ex) {
      showAlert('Error', ex instanceof Error ? ex.message : String(ex));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.scaffold }]}>
      <View
        style={[
          styles.appBar,
          { backgroundColor: isDark ? AppColors.darkSurface : AppColors.primarySeed },
        ]}
      >
        <Pressable onPress={() => router.back()} accessibilityLabel="Back" style={styles.backBtn}>
          <MaterialIcons name="arrow-back" size={24} color="#FFFFFF" />
        </Pressable>
        <Text style={styles.appBarTitle}>Admin Login</Text>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.formContainer}>
            <View style={styles.centerRow}>
              <LinearGradient colors={[...AppColors.primaryGradient]} style={styles.badge}>
                <MaterialIcons name="admin-panel-settings" size={40} color="#FFFFFF" />
              </LinearGradient>
            </View>

            <Text style={[styles.heading, { color: colors.textPrimary }]}>
              Administrator Portal
            </Text>
            <Text style={[styles.subheading, { color: colors.textSecondary }]}>
              Sign in with your verified administrator credentials
            </Text>

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Admin Email</Text>
            <View
              style={[
                styles.inputBox,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: errors.email ? AppColors.accentRose : colors.border,
                },
              ]}
            >
              <MaterialIcons name="mail-outline" size={20} color={colors.textSecondary} />
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="admin@example.com"
                placeholderTextColor={colors.textSecondary}
                keyboardType="email-address"
                autoCapitalize="none"
                style={[styles.input, { color: colors.textPrimary }]}
              />
            </View>
            {errors.email ? <Text style={styles.errorText}>{errors.email}</Text> : null}

            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Password</Text>
            <View
              style={[
                styles.inputBox,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: errors.password ? AppColors.accentRose : colors.border,
                },
              ]}
            >
              <MaterialIcons name="lock-outline" size={20} color={colors.textSecondary} />
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Enter password"
                placeholderTextColor={colors.textSecondary}
                secureTextEntry={obscurePassword}
                onSubmitEditing={() => void onLoginClicked()}
                style={[styles.input, { color: colors.textPrimary }]}
              />
              <Pressable
                onPress={() => setObscurePassword((prev) => !prev)}
                accessibilityLabel="Toggle password visibility"
                style={styles.eyeBtn}
              >
                <MaterialIcons
                  name={obscurePassword ? 'visibility' : 'visibility-off'}
                  size={20}
                  color={colors.textSecondary}
                />
              </Pressable>
            </View>
            {errors.password ? <Text style={styles.errorText}>{errors.password}</Text> : null}

            <View style={{ height: AppSpacing.xl }} />

            <BouncingWidget onTap={isLoading ? null : () => void onLoginClicked()}>
              <LinearGradient colors={[...AppColors.primaryGradient]} style={styles.submitBtn}>
                {isLoading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitText}>Sign In as Admin</Text>
                )}
              </LinearGradient>
            </BouncingWidget>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  appBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: AppSpacing.xs,
    minHeight: 56,
  },
  backBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  appBarTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: 'bold' },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: AppSpacing.lg,
    paddingVertical: AppSpacing.md,
  },
  formContainer: { width: '100%', maxWidth: 440 },
  centerRow: { alignItems: 'center' },
  badge: {
    width: 76,
    height: 76,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    fontFamily: AppFonts.bold,
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    marginTop: AppSpacing.md,
  },
  subheading: {
    fontSize: 14,
    textAlign: 'center',
    marginTop: AppSpacing.xs,
    marginBottom: AppSpacing.xl,
  },
  fieldLabel: { fontSize: 13, fontWeight: '500', marginTop: AppSpacing.sm, marginBottom: 4 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.2,
    borderRadius: AppRadius.md,
    paddingHorizontal: 14,
    minHeight: 52,
  },
  input: { flex: 1, marginLeft: 10, fontSize: 14, paddingVertical: 10 },
  eyeBtn: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -10,
  },
  errorText: { color: AppColors.accentRose, fontSize: 12, marginTop: 4 },
  submitBtn: {
    height: 52,
    borderRadius: AppRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: { color: '#FFFFFF', fontSize: 16, fontWeight: 'bold' },
});
