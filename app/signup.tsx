import { MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BouncingWidget } from '../src/components/motion/BouncingWidget';
import { useAppTheme } from '../src/providers/ThemeProvider';
import { SessionKeys } from '../src/routing/routeGuard';
import { FirebaseAuthService } from '../src/services/firebaseAuthService';
import { FirestoreService } from '../src/services/firestoreService';
import { UserSessionState } from '../src/services/userSessionState';
import { AppColors, AppFonts, AppRadius, AppSpacing } from '../src/theme/appTheme';
import { showAlert } from '../src/utils/appAlert';

const DEFAULT_INVITATION = 'NAAFII';

const authService = new FirebaseAuthService();
const firestoreService = new FirestoreService();

function isValidEmail(email: string): boolean {
  const emailRegex = /^[a-zA-Z0-9.a-zA-Z0-9.!#$%&'*+-/=?^_`{|}~]+@[a-zA-Z0-9]+\.[a-zA-Z]+/;
  return emailRegex.test(email);
}

export default function SignUpRoute() {
  const { isDark, colors } = useAppTheme();
  const router = useRouter();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [invitation, setInvitation] = useState(DEFAULT_INVITATION);
  const [selectedStream, setSelectedStream] = useState<'natural' | 'social'>('natural');
  const [obscurePassword, setObscurePassword] = useState(true);
  const [obscureConfirmPassword, setObscureConfirmPassword] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<{
    fullName?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
  }>({});

  const validate = (): boolean => {
    const nextErrors: typeof errors = {};
    if (fullName.trim().length === 0) {
      nextErrors.fullName = 'Please enter your full name';
    }
    if (email.trim().length === 0) {
      nextErrors.email = 'Please enter your email';
    } else if (!isValidEmail(email.trim())) {
      nextErrors.email = 'Please enter a valid email address';
    }
    if (password.length === 0) {
      nextErrors.password = 'Please enter a password';
    } else if (password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters';
    }
    if (confirmPassword.length === 0) {
      nextErrors.confirmPassword = 'Please confirm your password';
    } else if (confirmPassword !== password) {
      nextErrors.confirmPassword = 'Passwords do not match';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const onSignupClicked = async () => {
    if (!validate()) return;

    const cleanEmail = email.trim();
    const cleanInvite = invitation.trim();
    setIsLoading(true);

    try {
      const authResult = await authService.registerAsync(cleanEmail, password);
      if (!authResult.success) {
        showAlert('Signup Failed', authResult.errorMessage);
        return;
      }

      // 1:1 parity: Full Name is validated in the form and not persisted in Firestore
      await firestoreService.createUserDocumentAsync(authResult.uid, cleanEmail, {
        invitationBy: cleanInvite.length > 0 ? cleanInvite : null,
        stream: selectedStream,
        idToken: authResult.idToken,
      });

      await AsyncStorage.setItem(SessionKeys.hasRegisteredKey, 'true');
      await AsyncStorage.setItem(SessionKeys.rememberEmailKey, cleanEmail);
      // Allowed Deviation #1: store remembered password in expo-secure-store
      await UserSessionState.setRememberPassword(password);
      await AsyncStorage.setItem(SessionKeys.rememberMeKey, 'true');
      await UserSessionState.setUserStream(selectedStream);

      const encodedEmail = encodeURIComponent(cleanEmail);
      setFullName('');
      setEmail('');
      setPassword('');
      setConfirmPassword('');
      setInvitation(DEFAULT_INVITATION);

      router.replace(`/login?email=${encodedEmail}&created=1` as never);
    } catch (ex) {
      showAlert('Error', `Signup failed: ${String(ex)}`);
    } finally {
      setIsLoading(false);
    }
  };

  const primaryBlue = isDark ? AppColors.darkAccentBlue : AppColors.primarySeed;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.scaffold }]}>
      {/* AppBar */}
      <View style={styles.appBar}>
        <Pressable
          onPress={() => router.replace('/login')}
          accessibilityLabel="Back to login"
          style={styles.iconBtn}
        >
          <MaterialIcons
            name="arrow-back"
            size={24}
            color={isDark ? '#FFFFFF' : AppColors.lightTextPrimary}
          />
        </Pressable>
        <Text
          style={[styles.appBarTitle, { color: isDark ? '#FFFFFF' : AppColors.lightTextPrimary }]}
        >
          Sign Up
        </Text>
        <View style={styles.iconBtn} />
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
            {/* Header Logo (tap opens Admin Portal) */}
            <View style={styles.centerRow}>
              <Pressable
                onPress={() => {
                  const cleanEmail = email.trim();
                  const param =
                    cleanEmail.length > 0 ? `?email=${encodeURIComponent(cleanEmail)}` : '';
                  router.push(`/admin-login${param}` as never);
                }}
                accessibilityLabel="Admin Portal"
                style={styles.logoWrap}
              >
                {/* TODO(phase-2): optimize verbatim app_icon.png */}
                <Image source={require('../assets/app_icon.png')} style={styles.logo} />
              </Pressable>
            </View>

            <Text
              style={[styles.heading, { color: isDark ? '#FFFFFF' : AppColors.lightTextPrimary }]}
            >
              Create Account
            </Text>
            <Text style={[styles.subheading, { color: colors.textSecondary }]}>
              Join Remedial Zone learning community
            </Text>

            {/* Full Name */}
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Full Name</Text>
            <View
              style={[
                styles.inputBox,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: errors.fullName ? AppColors.accentRose : colors.border,
                },
              ]}
            >
              <MaterialIcons name="person-outline" size={20} color={colors.textSecondary} />
              <TextInput
                value={fullName}
                onChangeText={setFullName}
                placeholder="John Doe"
                placeholderTextColor={colors.textSecondary}
                style={[styles.input, { color: colors.textPrimary }]}
                returnKeyType="next"
              />
            </View>
            {errors.fullName ? <Text style={styles.errorText}>{errors.fullName}</Text> : null}

            {/* Email Address */}
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Email Address</Text>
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
                placeholder="student@example.com"
                placeholderTextColor={colors.textSecondary}
                keyboardType="email-address"
                autoCapitalize="none"
                style={[styles.input, { color: colors.textPrimary }]}
                returnKeyType="next"
              />
            </View>
            {errors.email ? <Text style={styles.errorText}>{errors.email}</Text> : null}

            {/* Password */}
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
                placeholder="At least 6 characters"
                placeholderTextColor={colors.textSecondary}
                secureTextEntry={obscurePassword}
                style={[styles.input, { color: colors.textPrimary }]}
                returnKeyType="next"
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

            {/* Confirm Password */}
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              Confirm Password
            </Text>
            <View
              style={[
                styles.inputBox,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: errors.confirmPassword ? AppColors.accentRose : colors.border,
                },
              ]}
            >
              <MaterialIcons name="lock-reset" size={20} color={colors.textSecondary} />
              <TextInput
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Repeat password"
                placeholderTextColor={colors.textSecondary}
                secureTextEntry={obscureConfirmPassword}
                style={[styles.input, { color: colors.textPrimary }]}
                returnKeyType="next"
              />
              <Pressable
                onPress={() => setObscureConfirmPassword((prev) => !prev)}
                accessibilityLabel="Toggle confirm password visibility"
                style={styles.eyeBtn}
              >
                <MaterialIcons
                  name={obscureConfirmPassword ? 'visibility' : 'visibility-off'}
                  size={20}
                  color={colors.textSecondary}
                />
              </Pressable>
            </View>
            {errors.confirmPassword ? (
              <Text style={styles.errorText}>{errors.confirmPassword}</Text>
            ) : null}

            {/* Stream Selection */}
            <Text
              style={[
                styles.streamHeading,
                { color: isDark ? '#FFFFFF' : AppColors.lightTextPrimary },
              ]}
            >
              Choose Your Stream
            </Text>
            <View style={styles.streamRow}>
              {/* Natural Science Card */}
              <Pressable
                onPress={() => setSelectedStream('natural')}
                style={[
                  styles.streamCard,
                  {
                    backgroundColor: isDark ? AppColors.darkSurface : '#FFFFFF',
                    borderColor:
                      selectedStream === 'natural' ? AppColors.primarySeed : colors.border,
                    borderWidth: selectedStream === 'natural' ? 2.5 : 1.2,
                  },
                ]}
              >
                <View
                  style={[
                    styles.streamCardHeader,
                    {
                      backgroundColor:
                        selectedStream === 'natural'
                          ? isDark
                            ? 'rgba(30, 86, 160, 0.25)'
                            : 'rgba(30, 86, 160, 0.12)'
                          : isDark
                            ? 'rgba(255,255,255,0.04)'
                            : '#F8FAFC',
                    },
                  ]}
                >
                  <MaterialIcons
                    name={selectedStream === 'natural' ? 'check-circle' : 'radio-button-unchecked'}
                    size={18}
                    color={selectedStream === 'natural' ? AppColors.primarySeed : 'grey'}
                  />
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.streamCardTitle,
                      {
                        color:
                          selectedStream === 'natural'
                            ? AppColors.primarySeed
                            : isDark
                              ? '#FFFFFF'
                              : AppColors.lightTextPrimary,
                      },
                    ]}
                  >
                    Natural Science
                  </Text>
                </View>
                {/* TODO(phase-2): optimize verbatim natural.png */}
                <View style={styles.streamImgWrap}>
                  <Image
                    source={require('../assets/natural.png')}
                    style={styles.streamImg}
                    resizeMode="cover"
                  />
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.streamSub,
                    {
                      color:
                        selectedStream === 'natural' ? AppColors.primarySeed : colors.textSecondary,
                    },
                  ]}
                >
                  Maths, Bio, Chem, Phys
                </Text>
              </Pressable>

              <View style={{ width: AppSpacing.sm }} />

              {/* Social Science Card */}
              <Pressable
                onPress={() => setSelectedStream('social')}
                style={[
                  styles.streamCard,
                  {
                    backgroundColor: isDark ? AppColors.darkSurface : '#FFFFFF',
                    borderColor: selectedStream === 'social' ? '#2563EB' : colors.border,
                    borderWidth: selectedStream === 'social' ? 2.5 : 1.2,
                  },
                ]}
              >
                <View
                  style={[
                    styles.streamCardHeader,
                    {
                      backgroundColor:
                        selectedStream === 'social'
                          ? isDark
                            ? 'rgba(37, 99, 235, 0.25)'
                            : 'rgba(37, 99, 235, 0.12)'
                          : isDark
                            ? 'rgba(255,255,255,0.04)'
                            : '#F8FAFC',
                    },
                  ]}
                >
                  <MaterialIcons
                    name={selectedStream === 'social' ? 'check-circle' : 'radio-button-unchecked'}
                    size={18}
                    color={selectedStream === 'social' ? '#2563EB' : 'grey'}
                  />
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.streamCardTitle,
                      {
                        color:
                          selectedStream === 'social'
                            ? '#2563EB'
                            : isDark
                              ? '#FFFFFF'
                              : AppColors.lightTextPrimary,
                      },
                    ]}
                  >
                    Social Science
                  </Text>
                </View>
                {/* TODO(phase-2): optimize verbatim social.jpg */}
                <View style={styles.streamImgWrap}>
                  <Image
                    source={require('../assets/social.jpg')}
                    style={styles.streamImg}
                    resizeMode="cover"
                  />
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.streamSub,
                    {
                      color: selectedStream === 'social' ? '#2563EB' : colors.textSecondary,
                    },
                  ]}
                >
                  Maths, Geog, Hist, Eng
                </Text>
              </Pressable>
            </View>

            {/* Invited By (Default Partner) - locked to NAAFII matching sign_up_page.dart */}
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              Invited By (Default Partner)
            </Text>
            <View
              style={[
                styles.inputBox,
                { backgroundColor: colors.inputBg, borderColor: colors.border },
              ]}
            >
              <MaterialIcons name="verified" size={24} color="#10B981" />
              <TextInput
                value={invitation}
                editable={false}
                selectTextOnFocus={false}
                style={[styles.input, styles.lockedInviteInput, { color: colors.textPrimary }]}
              />
              <View style={styles.lockIconWrap}>
                <MaterialIcons
                  name="lock"
                  size={20}
                  color={isDark ? 'rgba(255,255,255,0.38)' : '#94A3B8'}
                />
              </View>
            </View>

            <View style={{ height: AppSpacing.lg }} />

            {/* Submit Button */}
            <BouncingWidget onTap={isLoading ? null : () => void onSignupClicked()}>
              <LinearGradient
                colors={[...AppColors.primaryGradient]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.submitBtn}
              >
                {isLoading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitText}>Create Account</Text>
                )}
              </LinearGradient>
            </BouncingWidget>

            <View style={styles.signInRow}>
              <Text style={[styles.signInPrompt, { color: colors.textSecondary }]}>
                Already have an account?{' '}
              </Text>
              <Pressable onPress={() => router.replace('/login')} style={styles.inlineLinkTouch}>
                <Text style={[styles.signInLink, { color: primaryBlue }]}>Sign in</Text>
              </Pressable>
            </View>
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
    justifyContent: 'space-between',
    paddingHorizontal: AppSpacing.sm,
    height: 52,
  },
  iconBtn: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appBarTitle: {
    fontFamily: AppFonts.bold,
    fontSize: 18,
    fontWeight: 'bold',
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: AppSpacing.lg,
    paddingBottom: AppSpacing.lg,
  },
  formContainer: {
    width: '100%',
    maxWidth: 440,
  },
  centerRow: { alignItems: 'center' },
  logoWrap: {
    width: 90,
    height: 90,
    borderRadius: 45,
    overflow: 'hidden',
    elevation: 8,
    shadowColor: AppColors.primarySeed,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
  },
  logo: { width: 90, height: 90, resizeMode: 'cover' },
  heading: {
    fontFamily: AppFonts.bold,
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    marginTop: AppSpacing.md,
  },
  subheading: {
    fontFamily: AppFonts.regular,
    fontSize: 14,
    textAlign: 'center',
    marginTop: AppSpacing.xs,
    marginBottom: AppSpacing.md,
  },
  fieldLabel: {
    fontFamily: AppFonts.medium,
    fontSize: 13,
    marginTop: AppSpacing.sm,
    marginBottom: 4,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.2,
    borderRadius: AppRadius.md,
    paddingHorizontal: 14,
    minHeight: 52,
  },
  input: {
    flex: 1,
    fontFamily: AppFonts.regular,
    fontSize: 14,
    marginLeft: 10,
    paddingVertical: 10,
  },
  eyeBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -10,
  },
  errorText: {
    color: AppColors.accentRose,
    fontSize: 12,
    marginTop: 4,
  },
  streamHeading: {
    fontFamily: AppFonts.bold,
    fontSize: 15,
    fontWeight: 'bold',
    marginTop: AppSpacing.md,
    marginBottom: AppSpacing.sm,
  },
  streamRow: {
    flexDirection: 'row',
    marginBottom: AppSpacing.sm,
  },
  streamCard: {
    flex: 1,
    borderRadius: 16,
    overflow: 'hidden',
  },
  streamCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  streamCardTitle: {
    fontFamily: AppFonts.extraBold,
    fontSize: 13,
    fontWeight: '800',
    marginLeft: 6,
    flex: 1,
  },
  streamImgWrap: {
    width: '100%',
    aspectRatio: 1.5,
    overflow: 'hidden',
    position: 'relative',
  },
  streamImg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  streamSub: {
    fontSize: 10.5,
    fontWeight: '600',
    textAlign: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  submitBtn: {
    height: 52,
    borderRadius: AppRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: {
    fontFamily: AppFonts.bold,
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
  signInRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: AppSpacing.md,
  },
  signInPrompt: { fontSize: 14 },
  inlineLinkTouch: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  signInLink: { fontSize: 14, fontWeight: 'bold' },
  lockedInviteInput: {
    fontFamily: AppFonts.bold,
    fontWeight: 'bold',
    fontSize: 15,
    letterSpacing: 0.5,
  },
  lockIconWrap: {
    width: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
