import React, { useEffect, useState } from 'react';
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
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import { MaterialIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BouncingWidget } from '../src/components/motion/BouncingWidget';
import { useAppTheme } from '../src/providers/ThemeProvider';
import { SessionKeys } from '../src/routing/routeGuard';
import { openExternalUrl } from '../src/services/externalLinks';
import { FirebaseAuthService } from '../src/services/firebaseAuthService';
import { FirestoreService } from '../src/services/firestoreService';
import { LoginGuard } from '../src/services/loginGuard';
import { sessionMonitor } from '../src/services/userSessionMonitorService';
import { UserSessionState } from '../src/services/userSessionState';
import { AppColors, AppFonts, AppRadius, AppSpacing } from '../src/theme/appTheme';
import { showAlert } from '../src/utils/appAlert';

const authService = new FirebaseAuthService();
const firestoreService = new FirestoreService();
const loginGuard = new LoginGuard();

function isValidEmail(email: string): boolean {
  const emailRegex = /^[a-zA-Z0-9.a-zA-Z0-9.!#$%&'*+-/=?^_`{|}~]+@[a-zA-Z0-9]+\.[a-zA-Z]+/;
  return emailRegex.test(email);
}

export default function LoginRoute() {
  const { isDark, colors } = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; created?: string }>();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [obscurePassword, setObscurePassword] = useState(true);
  const [snackMessage, setSnackMessage] = useState<string | null>(() =>
    params.created === '1' ? 'Account created successfully! Please sign in to continue.' : null,
  );
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  useEffect(() => {
    if (params.created === '1') {
      const t = setTimeout(() => setSnackMessage(null), 4000);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [params.created]);

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      let paramEmail = '';
      if (typeof params.email === 'string' && params.email.length > 0) {
        try {
          paramEmail = decodeURIComponent(params.email);
        } catch {
          paramEmail = params.email;
        }
      }
      const remember = (await AsyncStorage.getItem(SessionKeys.rememberMeKey)) === 'true';
      const savedEmail = (await AsyncStorage.getItem(SessionKeys.rememberEmailKey)) ?? '';
      const savedPassword = remember ? await UserSessionState.getRememberPassword() : '';

      if (!mounted) return;
      if (paramEmail.length > 0) {
        setEmail(paramEmail);
      } else if (savedEmail.length > 0) {
        setEmail(savedEmail);
      }

      if (remember) {
        setPassword(savedPassword);
        setRememberMe(true);
      } else {
        setRememberMe(false);
      }
    };
    void init();
    return () => {
      mounted = false;
    };
  }, [params.email]);

  const validate = (): boolean => {
    const next: typeof errors = {};
    if (email.trim().length === 0) {
      next.email = 'Please enter your email';
    } else if (!isValidEmail(email.trim())) {
      next.email = 'Please enter a valid email address';
    }
    if (password.length === 0) {
      next.password = 'Please enter your password';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const onLoginClicked = async () => {
    if (!validate()) return;

    const cleanEmail = email.trim();
    setIsLoading(true);

    try {
      // 1. Firebase Authentication Login
      const authResult = await authService.loginAsync(cleanEmail, password);
      if (!authResult.success) {
        showAlert('Login Failed', authResult.errorMessage);
        return;
      }

      // 2. Firestore Document Fetch
      const userResult = await firestoreService.getUserDocumentWithDetailsAsync(authResult.uid, {
        idToken: authResult.idToken,
      });

      if (userResult.isPermissionDenied) {
        showAlert(
          'Firebase Permission Error',
          'Cloud Firestore returned 403 Forbidden.\n\nPlease ensure Firestore Security Rules allow read/write in Firebase Console (remedialcontrol).',
        );
        return;
      }

      if (userResult.isNetworkError) {
        showAlert(
          'Connection Error',
          'Could not reach Firebase Firestore. Please check your internet connection.',
        );
        return;
      }

      const userDoc = userResult.user;
      if (!userDoc) {
        await UserSessionState.clearUserSession({ clearRememberCredentials: true });
        showAlert('Access Denied', 'Your account data has been removed or deleted by admin.');
        return;
      }

      // 3. Approval check (remote access control)
      if (!userDoc.isApproved) {
        await UserSessionState.clearUserSession({ clearRememberCredentials: false });
        showAlert(
          'Access Denied / Hayyama Dhorkameera / መግባት አልተፈቀደም',
          '• English:\nYour account has been disabled or is awaiting approval by admin.\n\n' +
            '• Afaan Oromoo:\nAkkaawuntiin keessan cufameera yookiin hayyama bulchaa (admin) eeggachaa jira.\n\n' +
            '• አማርኛ:\nመለያዎ ታግዷል ወይም የአስተዳዳሪውን (admin) ፈቃድ በመጠባበቅ ላይ ነው።',
        );
        return;
      }

      // 4. Device lock + approval enforcement (+ Option A migratedToV2 rebind)
      const accessOk = await loginGuard.validateUserAccess(authResult.uid);
      if (!accessOk) {
        showAlert('Access Denied', 'Login blocked. Your account may be locked to another device.');
        return;
      }

      // Persist session (Allowed Deviation #1: password in expo-secure-store)
      if (rememberMe) {
        await AsyncStorage.setItem(SessionKeys.rememberEmailKey, cleanEmail);
        await UserSessionState.setRememberPassword(password);
        await AsyncStorage.setItem(SessionKeys.rememberMeKey, 'true');
      } else {
        await AsyncStorage.removeItem(SessionKeys.rememberEmailKey);
        await UserSessionState.clearRememberPassword();
        await AsyncStorage.setItem(SessionKeys.rememberMeKey, 'false');
      }

      await AsyncStorage.setItem(SessionKeys.isLoggedInKey, 'true');
      await AsyncStorage.setItem(SessionKeys.hasRegisteredKey, 'true');
      await AsyncStorage.setItem(SessionKeys.currentUserKey, cleanEmail);
      await AsyncStorage.setItem(SessionKeys.currentUserUidKey, authResult.uid);
      if (userDoc.stream.length > 0) {
        await UserSessionState.setUserStream(userDoc.stream);
      }

      sessionMonitor.startMonitoring(authResult.uid);

      if (userDoc.role.toLowerCase() === 'admin') {
        await AsyncStorage.setItem(SessionKeys.adminUserIdKey, authResult.uid);
      }
      router.replace('/home');
    } catch (ex) {
      showAlert('Error', `Login failed: ${String(ex)}`);
    } finally {
      setIsLoading(false);
    }
  };

  const onAdminLoginTapped = async () => {
    const cleanEmail = email.trim();
    if (cleanEmail.length > 0 && password.length > 0) {
      setIsLoading(true);
      try {
        const authResult = await authService.loginAsync(cleanEmail, password);
        if (authResult.success) {
          const userDoc = await firestoreService.getUserDocumentAsync(authResult.uid, {
            idToken: authResult.idToken,
          });
          if (userDoc && userDoc.isApproved && userDoc.role.toLowerCase() === 'admin') {
            await AsyncStorage.setItem(SessionKeys.adminUserIdKey, authResult.uid);
            await AsyncStorage.setItem(SessionKeys.isLoggedInKey, 'true');
            await AsyncStorage.setItem(SessionKeys.currentUserKey, cleanEmail);
            await AsyncStorage.setItem(SessionKeys.currentUserUidKey, authResult.uid);
            router.replace('/admin-dashboard');
            return;
          }
        }
      } catch {
        // Fall back to opening admin portal
      } finally {
        setIsLoading(false);
      }
    }
    const param = cleanEmail.length > 0 ? `?email=${encodeURIComponent(cleanEmail)}` : '';
    router.push(`/admin-login${param}` as never);
  };

  const copyToClipboard = async (text: string, label: string) => {
    await Clipboard.setStringAsync(text);
    setSnackMessage(`${label} (${text}) copied to clipboard!`);
    setTimeout(() => setSnackMessage(null), 2000);
  };

  const openSupportLink = async (url: string) => {
    try {
      await openExternalUrl(url);
    } catch {
      // Ignore link failures
    }
  };

  const primaryBlue = isDark ? AppColors.darkAccentBlue : AppColors.primarySeed;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.scaffold }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.formContainer}>
            {/* Top Admin Icon Button */}
            <View style={styles.topAdminRow}>
              <Pressable
                onPress={() => void onAdminLoginTapped()}
                accessibilityLabel="Admin Portal"
                style={styles.adminIconBtn}
              >
                <MaterialIcons name="admin-panel-settings" size={24} color={colors.textPrimary} />
              </Pressable>
            </View>

            {/* Logo */}
            <View style={styles.centerRow}>
              <Pressable
                onPress={() => void onAdminLoginTapped()}
                accessibilityLabel="Admin Portal Logo"
                style={styles.logoWrap}
              >
                {/* TODO(phase-2): optimize verbatim app_icon.png */}
                <Image source={require('../assets/app_icon.png')} style={styles.logo} />
              </Pressable>
            </View>

            <Text
              style={[styles.heading, { color: isDark ? '#FFFFFF' : AppColors.lightTextPrimary }]}
            >
              Remedial Zone
            </Text>
            <Text style={[styles.subheading, { color: colors.textSecondary }]}>
              Welcome back! Please sign in to continue.
            </Text>

            {/* Email Field */}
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

            {/* Password Field */}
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
                placeholder="Enter your password"
                placeholderTextColor={colors.textSecondary}
                secureTextEntry={obscurePassword}
                style={[styles.input, { color: colors.textPrimary }]}
                onSubmitEditing={() => void onLoginClicked()}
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

            {/* Remember Me & Forgot Password */}
            <View style={styles.rememberRow}>
              <Pressable
                onPress={() => setRememberMe((prev) => !prev)}
                style={styles.rememberCheck}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: rememberMe }}
              >
                <MaterialIcons
                  name={rememberMe ? 'check-box' : 'check-box-outline-blank'}
                  size={22}
                  color={rememberMe ? AppColors.primarySeed : colors.textSecondary}
                />
                <Text style={[styles.rememberText, { color: colors.textSecondary }]}>
                  Remember Me
                </Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  showAlert(
                    'Forgot Password',
                    'Please contact administration or support to reset your credentials.',
                  )
                }
                style={styles.forgotBtn}
              >
                <Text style={[styles.forgotText, { color: primaryBlue }]}>Forgot Password?</Text>
              </Pressable>
            </View>

            {/* Sign In Button */}
            <BouncingWidget onTap={isLoading ? null : () => void onLoginClicked()}>
              <LinearGradient
                colors={[...AppColors.primaryGradient]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.submitBtn}
              >
                {isLoading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitText}>Sign In</Text>
                )}
              </LinearGradient>
            </BouncingWidget>

            {/* Create Account Link */}
            <View style={styles.registerRow}>
              <Text style={[styles.registerPrompt, { color: colors.textSecondary }]}>
                {"Don't have an account? "}
              </Text>
              <Pressable onPress={() => router.replace('/signup')} style={styles.inlineLinkTouch}>
                <Text style={[styles.registerLink, { color: primaryBlue }]}>Create Account</Text>
              </Pressable>
            </View>

            {/* Payment Information Section */}
            <View
              style={[
                styles.paymentCard,
                {
                  backgroundColor: isDark ? 'rgba(30, 41, 59, 0.7)' : 'rgba(239, 246, 255, 0.7)',
                  borderColor: isDark ? '#334155' : '#BFDBFE',
                },
              ]}
            >
              <View style={styles.paymentHeaderRow}>
                <View style={styles.paymentCircle}>
                  <MaterialIcons name="payments" size={24} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={[styles.paymentTitle, { color: isDark ? '#93C5FD' : '#1D4ED8' }]}>
                    Payment Information
                  </Text>
                  <Text style={[styles.paymentSub, { color: isDark ? '#94A3B8' : '#334155' }]}>
                    This service requires a payment to access all features.
                  </Text>
                  <View style={styles.amountRow}>
                    <Text style={[styles.amountPrefix, { color: isDark ? '#CBD5E1' : '#334155' }]}>
                      The amount is{' '}
                    </Text>
                    <Text style={styles.amountDash}>- </Text>
                    <View style={styles.amountBadge}>
                      <Text style={styles.amountBadgeText}>250 ETB</Text>
                    </View>
                    <Text style={styles.amountDash}> -</Text>
                  </View>
                </View>
              </View>

              {/* English Card */}
              <LanguageCard
                isDark={isDark}
                flagEmoji="🇬🇧"
                languageName="English"
                badgeColor="#1D4ED8"
                cardBgLight="#EFF6FF"
                cardBorderLight="#BFDBFE"
                textColorLight="#1E3A8A"
                line1="Remedial Zone requires payment to access the service."
                line2="Please complete your payment and send your receipt for verification."
              />
              {/* Afaan Oromoo Card */}
              <LanguageCard
                isDark={isDark}
                flagEmoji="🇪🇹"
                languageName="Afaan Oromoo"
                badgeColor="#059669"
                cardBgLight="#F0FDF4"
                cardBorderLight="#BBF7D0"
                textColorLight="#065F46"
                line1="Remedial Zone tajaajila isaa fayyadamuuf kaffaltiin barbaachisaadha."
                line2="Mee kaffaltii kee raawwadhuutii ragaa kaffaltii mirkaneessuuf ergi."
              />
              {/* Amharic Card */}
              <LanguageCard
                isDark={isDark}
                flagEmoji="🇪🇹"
                languageName="አማርኛ"
                badgeColor="#7C3AED"
                cardBgLight="#FAF5FF"
                cardBorderLight="#E9D5FF"
                textColorLight="#6B21A8"
                line1="Remedial Zone አገልግሎቱን ለመጠቀም ክፍያ ያስፈልጋል።"
                line2="እባክዎ ክፍያዎን ከፈጸሙ በኋላ ደረሰኝዎን ለማረጋገጥ ይላኩ።"
              />

              {/* Bank Account Card */}
              <View
                style={[
                  styles.bankBox,
                  {
                    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                    borderColor: isDark ? '#334155' : '#93C5FD',
                  },
                ]}
              >
                <View style={styles.bankBanner}>
                  <MaterialIcons name="account-balance-wallet" size={15} color="#FFFFFF" />
                  <Text style={styles.bankBannerTitle}>Bank Account / Payment Details</Text>
                  <MaterialIcons name="verified-user" size={13} color="#FFFFFF" />
                  <Text style={styles.bankBannerHint}>Tap to copy details</Text>
                </View>

                <View style={styles.bankTilesRow}>
                  <BankTile
                    isDark={isDark}
                    bankName="Telebirr"
                    iconName="phone-android"
                    headerColor="#0284C7"
                    borderColor="#7DD3FC"
                    bgLight="#F0F9FF"
                    accountNumber="0979005248"
                    accountName="(Haile Yilma)"
                    numColor={isDark ? '#7DD3FC' : '#0369A1'}
                    nameColor={isDark ? '#38BDF8' : '#0284C7'}
                    onTap={() => void copyToClipboard('0979005248', 'Telebirr')}
                  />
                  <View style={{ width: 6 }} />
                  <BankTile
                    isDark={isDark}
                    bankName="CBE"
                    iconName="account-balance"
                    headerColor="#D97706"
                    borderColor="#FDE68A"
                    bgLight="#FFFBEB"
                    accountNumber="1000370905707"
                    accountName="(Haile Yilma)"
                    numColor={isDark ? '#FDE68A' : '#92400E'}
                    nameColor={isDark ? '#FCD34D' : '#B45309'}
                    onTap={() => void copyToClipboard('1000370905707', 'CBE')}
                  />
                  <View style={{ width: 6 }} />
                  <BankTile
                    isDark={isDark}
                    bankName="Awash Bank"
                    iconName="account-balance"
                    headerColor="#059669"
                    borderColor="#86EFAC"
                    bgLight="#F0FDF4"
                    accountNumber="01320541527000"
                    accountName="(Haile Yilma)"
                    numColor={isDark ? '#86EFAC' : '#065F46'}
                    nameColor={isDark ? '#6EE7B7' : '#047857'}
                    onTap={() => void copyToClipboard('01320541527000', 'Awash Bank')}
                  />
                </View>
              </View>

              {/* Telegram Contact & Channel */}
              <View style={styles.telegramRow}>
                <Pressable
                  onPress={() => void openSupportLink('https://t.me/codecraftethiopia')}
                  style={[styles.outlinedBtn, { borderColor: primaryBlue }]}
                >
                  <MaterialIcons name="send" size={14} color="#0284C7" />
                  <Text style={[styles.outlinedBtnText, { color: primaryBlue }]}>
                    Admin Contact
                  </Text>
                </Pressable>
                <View style={{ width: 8 }} />
                <Pressable
                  onPress={() => void openSupportLink('https://t.me/remedialszone')}
                  style={[styles.outlinedBtn, { borderColor: primaryBlue }]}
                >
                  <MaterialIcons name="campaign" size={14} color="#059669" />
                  <Text style={[styles.outlinedBtnText, { color: primaryBlue }]}>
                    Telegram Channel
                  </Text>
                </Pressable>
              </View>

              {/* Verify Payment Button */}
              <BouncingWidget
                onTap={() => {
                  const encoded = encodeURIComponent(email.trim());
                  router.push(`/payment-verification?email=${encoded}` as never);
                }}
              >
                <View
                  style={[styles.verifyBtn, { backgroundColor: isDark ? '#1E293B' : '#F0F7FF' }]}
                >
                  <MaterialIcons name="verified" size={18} color="#0284C7" />
                  <Text style={styles.verifyBtnText}>Verify Payment / Send Receipt</Text>
                </View>
              </BouncingWidget>
            </View>

            {/* Quick Support Box */}
            <View
              style={[
                styles.supportBox,
                {
                  backgroundColor: isDark ? 'rgba(51, 65, 85, 0.4)' : AppColors.lightSurfaceVariant,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={styles.supportTitleRow}>
                <MaterialIcons name="support-agent" size={18} color={AppColors.primarySeed} />
                <Text
                  style={[
                    styles.supportTitle,
                    { color: isDark ? '#FFFFFF' : AppColors.lightTextPrimary },
                  ]}
                >
                  Help & Support
                </Text>
              </View>

              <View style={styles.chipsWrap}>
                <SupportChip
                  icon="phone"
                  iconColor="green"
                  label="+251979005248"
                  colors={colors}
                  onPress={() => void openSupportLink('tel:+251979005248')}
                />
                <SupportChip
                  icon="phone"
                  iconColor="green"
                  label="+251930097476"
                  colors={colors}
                  onPress={() => void openSupportLink('tel:+251930097476')}
                />
                <SupportChip
                  icon="email"
                  iconColor="red"
                  label="engineerhaile1@gmail.com"
                  colors={colors}
                  onPress={() => void openSupportLink('mailto:engineerhaile1@gmail.com')}
                />
                <SupportChip
                  icon="email"
                  iconColor="red"
                  label="kingorespect@gmail.com"
                  colors={colors}
                  onPress={() => void openSupportLink('mailto:kingorespect@gmail.com')}
                />
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {snackMessage ? (
        <View style={styles.snackBar}>
          <Text style={styles.snackText}>{snackMessage}</Text>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function LanguageCard(props: {
  isDark: boolean;
  flagEmoji: string;
  languageName: string;
  badgeColor: string;
  cardBgLight: string;
  cardBorderLight: string;
  textColorLight: string;
  line1: string;
  line2: string;
}) {
  return (
    <View
      style={[
        styles.langCard,
        {
          backgroundColor: props.isDark ? '#1E293B' : props.cardBgLight,
          borderColor: props.isDark ? '#334155' : props.cardBorderLight,
        },
      ]}
    >
      <View style={[styles.langBadge, { backgroundColor: props.badgeColor }]}>
        <Text style={styles.langFlag}>{props.flagEmoji}</Text>
        <Text style={styles.langBadgeText}>{props.languageName}</Text>
      </View>
      <Text style={[styles.langLine, { color: props.isDark ? '#E2E8F0' : props.textColorLight }]}>
        {props.line1}
      </Text>
      <Text style={[styles.langLine, { color: props.isDark ? '#E2E8F0' : props.textColorLight }]}>
        {props.line2}
      </Text>
    </View>
  );
}

function BankTile(props: {
  isDark: boolean;
  bankName: string;
  iconName: 'phone-android' | 'account-balance';
  headerColor: string;
  borderColor: string;
  bgLight: string;
  accountNumber: string;
  accountName: string;
  numColor: string;
  nameColor: string;
  onTap: () => void;
}) {
  return (
    <Pressable
      onPress={props.onTap}
      style={[
        styles.bankTile,
        {
          backgroundColor: props.isDark ? '#1E293B' : props.bgLight,
          borderColor: props.isDark ? '#334155' : props.borderColor,
        },
      ]}
    >
      <View style={[styles.bankTileHeader, { backgroundColor: props.headerColor }]}>
        <View style={styles.bankTileIconCircle}>
          <MaterialIcons name={props.iconName} size={10} color={props.headerColor} />
        </View>
        <Text style={styles.bankTileHeaderText}>{props.bankName}</Text>
      </View>
      <View style={styles.bankTileBody}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.bankNum, { color: props.numColor }]}
        >
          {props.accountNumber}
        </Text>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.bankNameText, { color: props.nameColor }]}
        >
          {props.accountName}
        </Text>
        <View style={styles.copyRow}>
          <MaterialIcons
            name="content-copy"
            size={9}
            color={props.isDark ? 'rgba(255,255,255,0.54)' : '#4B5563'}
          />
          <Text
            style={[
              styles.copyText,
              { color: props.isDark ? 'rgba(255,255,255,0.54)' : '#4B5563' },
            ]}
          >
            Copy
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

function SupportChip(props: {
  icon: 'phone' | 'email';
  iconColor: string;
  label: string;
  colors: { surface: string; border: string; textPrimary: string };
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={props.onPress}
      style={[
        styles.supportChip,
        { backgroundColor: props.colors.surface, borderColor: props.colors.border },
      ]}
    >
      <MaterialIcons name={props.icon} size={14} color={props.iconColor} />
      <Text style={[styles.supportChipText, { color: props.colors.textPrimary }]}>
        {props.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: AppSpacing.lg,
    paddingVertical: AppSpacing.md,
  },
  formContainer: { width: '100%', maxWidth: 440 },
  topAdminRow: { alignItems: 'flex-end' },
  adminIconBtn: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerRow: { alignItems: 'center' },
  logoWrap: {
    width: 92,
    height: 92,
    borderRadius: 46,
    overflow: 'hidden',
    elevation: 8,
    shadowColor: AppColors.primarySeed,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
  },
  logo: { width: 92, height: 92, resizeMode: 'cover' },
  heading: {
    fontFamily: AppFonts.bold,
    fontSize: 26,
    fontWeight: 'bold',
    textAlign: 'center',
    marginTop: AppSpacing.md,
  },
  subheading: {
    fontFamily: AppFonts.regular,
    fontSize: 14,
    textAlign: 'center',
    marginTop: AppSpacing.xs,
    marginBottom: AppSpacing.lg,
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
  errorText: { color: AppColors.accentRose, fontSize: 12, marginTop: 4 },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: AppSpacing.sm,
    marginBottom: AppSpacing.md,
  },
  rememberCheck: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
  },
  rememberText: { fontSize: 13, marginLeft: 6 },
  forgotBtn: { minHeight: 48, justifyContent: 'center' },
  forgotText: { fontSize: 13, fontWeight: '600' },
  submitBtn: {
    height: 52,
    borderRadius: AppRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: { fontFamily: AppFonts.bold, color: '#FFFFFF', fontSize: 16, fontWeight: 'bold' },
  registerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: AppSpacing.md,
    marginBottom: AppSpacing.md,
  },
  registerPrompt: { fontSize: 14 },
  inlineLinkTouch: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 4 },
  registerLink: { fontSize: 14, fontWeight: 'bold' },
  paymentCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 12,
    marginBottom: AppSpacing.lg,
  },
  paymentHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
  paymentCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#0284C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  paymentTitle: { fontSize: 15.5, fontWeight: 'bold' },
  paymentSub: { fontSize: 11.5, fontWeight: '500', marginTop: 2 },
  amountRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  amountPrefix: { fontSize: 12, fontWeight: '600' },
  amountDash: { color: '#EF4444', fontWeight: '900', fontSize: 13 },
  amountBadge: {
    backgroundColor: '#DC2626',
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 2,
  },
  amountBadgeText: { color: '#FFFFFF', fontWeight: '900', fontSize: 12 },
  langCard: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
  },
  langBadge: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    marginBottom: 5,
  },
  langFlag: { fontSize: 11 },
  langBadgeText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 11, marginLeft: 4 },
  langLine: { fontSize: 11.5, fontWeight: '600', lineHeight: 16 },
  bankBox: {
    borderRadius: 10,
    borderWidth: 1.2,
    overflow: 'hidden',
    marginTop: 2,
    marginBottom: 10,
  },
  bankBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0284C7',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  bankBannerTitle: {
    flex: 1,
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 11.5,
    marginLeft: 6,
  },
  bankBannerHint: { color: '#FFFFFF', fontSize: 9.5, fontWeight: '500', marginLeft: 4 },
  bankTilesRow: { flexDirection: 'row', padding: 7 },
  bankTile: {
    flex: 1,
    borderRadius: 8,
    borderWidth: 1.2,
    overflow: 'hidden',
    minHeight: 48,
  },
  bankTileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 3.5,
    paddingHorizontal: 4,
  },
  bankTileIconCircle: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bankTileHeaderText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 10.5,
    marginLeft: 3,
  },
  bankTileBody: { paddingVertical: 5, paddingHorizontal: 2, alignItems: 'center' },
  bankNum: { fontWeight: '900', fontSize: 11 },
  bankNameText: { fontWeight: '600', fontSize: 9.5, marginTop: 2 },
  copyRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  copyText: { fontSize: 8.5, fontWeight: '500', marginLeft: 2 },
  telegramRow: { flexDirection: 'row', marginBottom: 10 },
  outlinedBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderRadius: 10,
    minHeight: 48,
  },
  outlinedBtnText: { fontSize: 12, fontWeight: 'bold', marginLeft: 6 },
  verifyBtn: {
    height: 48,
    borderRadius: 10,
    borderWidth: 1.2,
    borderColor: '#93C5FD',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifyBtnText: { color: '#0284C7', fontWeight: 'bold', fontSize: 13, marginLeft: 8 },
  supportBox: {
    borderRadius: AppRadius.md,
    borderWidth: 1,
    padding: AppSpacing.md,
    marginBottom: AppSpacing.lg,
  },
  supportTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  supportTitle: { fontSize: 13, fontWeight: 'bold', marginLeft: 8 },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginTop: 10,
    gap: 8,
  },
  supportChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 12,
    minHeight: 48,
  },
  supportChipText: { fontSize: 12, marginLeft: 6 },
  snackBar: {
    position: 'absolute',
    bottom: 20,
    left: 20,
    right: 20,
    backgroundColor: AppColors.primarySeed,
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
  },
  snackText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
});
