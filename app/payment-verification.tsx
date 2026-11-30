import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { MaterialIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BouncingWidget } from '../src/components/motion/BouncingWidget';
import { useAppTheme } from '../src/providers/ThemeProvider';
import { SessionKeys } from '../src/routing/routeGuard';
import { copyReceiptToPrivateCache } from '../src/services/paymentShare';
import { PaymentTelegramHelper } from '../src/services/paymentTelegramHelper';
import { PaymentVerificationQueue } from '../src/services/paymentVerificationQueue';
import { AppColors, AppRadius, AppSpacing } from '../src/theme/appTheme';
import { showAlert } from '../src/utils/appAlert';

const RECIPIENT_USERNAMES = ['codecraftethiopia', 'remedialzonesupport'] as const;
const RECIPIENT_DISPLAY_NAMES = ['@codecraftethiopia', '@remedialzonesupport'] as const;

export default function PaymentVerificationRoute() {
  const { isDark, colors } = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();

  const [selectedRecipientIndex, setSelectedRecipientIndex] = useState(0);
  const [transactionId, setTransactionId] = useState('');
  const [screenshotPath, setScreenshotPath] = useState<string | null>(null);
  const [screenshotName, setScreenshotName] = useState<string | null>(null);
  const [emailHint, setEmailHint] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resolveEmailHint = async (): Promise<string | null> => {
    const rawQuery = typeof params.email === 'string' ? params.email : '';
    if (rawQuery.trim().length > 0) {
      try {
        const decoded = decodeURIComponent(rawQuery).trim();
        if (decoded.length > 0) return decoded;
      } catch {
        return rawQuery.trim();
      }
    }

    const isLoggedIn = (await AsyncStorage.getItem(SessionKeys.isLoggedInKey)) === 'true';
    if (isLoggedIn) {
      const currentUser = (await AsyncStorage.getItem(SessionKeys.currentUserKey)) ?? '';
      if (currentUser.trim().length > 0) return currentUser.trim();
    }

    const remembered = (await AsyncStorage.getItem(SessionKeys.rememberEmailKey)) ?? '';
    return remembered.trim().length > 0 ? remembered.trim() : null;
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      const hint = await resolveEmailHint();
      if (active) setEmailHint(hint);
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.email]);

  const onPickScreenshotClicked = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.9,
      });
      if (result.canceled || result.assets.length === 0) return;

      const asset = result.assets[0];
      const fileName =
        asset.fileName ?? asset.uri.split('/').pop()?.split('\\').pop() ?? 'receipt.jpg';
      const storedUri =
        Platform.OS === 'web' ? asset.uri : await copyReceiptToPrivateCache(asset.uri);

      setScreenshotPath(storedUri);
      setScreenshotName(fileName);
    } catch (ex) {
      showAlert('Image Error', ex instanceof Error ? ex.message : String(ex));
    }
  };

  const onSubmitClicked = async () => {
    setIsSubmitting(true);
    try {
      const latestHint = await resolveEmailHint();
      setEmailHint(latestHint);

      if (selectedRecipientIndex < 0 || selectedRecipientIndex >= RECIPIENT_USERNAMES.length) {
        showAlert('Recipient', 'Please choose a Telegram contact.');
        return;
      }

      const username = RECIPIENT_USERNAMES[selectedRecipientIndex];
      const txn = transactionId.trim();
      const message = PaymentTelegramHelper.composeMessage(
        latestHint,
        txn.length === 0 ? null : txn,
      );

      const net = await NetInfo.fetch();
      if (net.isConnected === false) {
        await PaymentVerificationQueue.enqueueAsync({
          recipientUsername: username,
          transactionId: txn,
          emailHint: latestHint ?? '',
          screenshotFullPath: screenshotPath,
        });
        showAlert(
          'Queued for Sending',
          'No internet connection detected. Your verification payload has been queued and will be automatically transmitted once connected.',
          () => router.back(),
        );
        return;
      }

      await PaymentTelegramHelper.sendToTelegramAsync(username, message, screenshotPath);
      showAlert(
        'Telegram Ready',
        'Your Transaction ID and payment info have been pre-filled into Telegram. Simply tap send in Telegram to complete approval.',
        () => {
          void PaymentVerificationQueue.tryFlushPendingAsync();
          router.back();
        },
      );
    } catch (ex) {
      showAlert('Error', ex instanceof Error ? ex.message : String(ex));
    } finally {
      setIsSubmitting(false);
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
        <Text style={styles.appBarTitle}>Verify Payment & Access</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.inner}>
          {/* 1. Prominent Payment Price Card */}
          <LinearGradient colors={[...AppColors.primaryGradient]} style={styles.priceCard}>
            <View style={styles.priceTopRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.priceSub}>Remedial Zone VIP & Study Access</Text>
                <Text style={styles.priceTitle}>Full Semester Fee</Text>
              </View>
              <View style={styles.priceBadge}>
                <Text style={styles.priceAmount}>250 ETB</Text>
              </View>
            </View>
            <View style={styles.priceInfoBox}>
              <MaterialIcons name="info-outline" size={16} color="rgba(255,255,255,0.75)" />
              <Text style={styles.priceInfoText}>
                One-time payment unlocks all Natural & Social Science courses, chapter notes & VIP
                quizzes.
              </Text>
            </View>
          </LinearGradient>

          {/* 2. Recipient Selection */}
          <Text style={[styles.sectionLabel, { color: colors.textPrimary }]}>
            Select Admin Telegram Contact:
          </Text>
          <View style={styles.recipientRow}>
            {RECIPIENT_DISPLAY_NAMES.map((displayName, index) => {
              const isSelected = selectedRecipientIndex === index;
              return (
                <Pressable
                  key={displayName}
                  onPress={() => setSelectedRecipientIndex(index)}
                  style={[
                    styles.recipientChip,
                    {
                      backgroundColor: isSelected
                        ? isDark
                          ? '#1E3A8A'
                          : '#EFF6FF'
                        : colors.surface,
                      borderColor: isSelected
                        ? isDark
                          ? AppColors.darkAccentBlue
                          : AppColors.primarySeed
                        : colors.border,
                      borderWidth: isSelected ? 1.8 : 1,
                    },
                  ]}
                >
                  <MaterialIcons
                    name="send"
                    size={16}
                    color={
                      isSelected
                        ? isDark
                          ? AppColors.darkAccentBlue
                          : AppColors.primarySeed
                        : AppColors.lightTextSecondary
                    }
                  />
                  <Text
                    style={[
                      styles.recipientText,
                      {
                        fontWeight: isSelected ? 'bold' : '500',
                        color: isSelected
                          ? isDark
                            ? '#93C5FD'
                            : AppColors.primarySeed
                          : colors.textSecondary,
                      },
                    ]}
                  >
                    {displayName}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* 3. Transaction ID */}
          <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>
            Transaction ID / Reference (Optional)
          </Text>
          <View
            style={[
              styles.inputBox,
              { backgroundColor: colors.inputBg, borderColor: colors.border },
            ]}
          >
            <MaterialIcons name="receipt-long" size={20} color={colors.textSecondary} />
            <TextInput
              value={transactionId}
              onChangeText={setTransactionId}
              placeholder="e.g. FT234859034"
              placeholderTextColor={colors.textSecondary}
              style={[styles.input, { color: colors.textPrimary }]}
            />
          </View>
          {emailHint ? (
            <Text style={[styles.hintCaption, { color: colors.textSecondary }]}>
              Account: {emailHint}
            </Text>
          ) : null}

          {/* 4. Screenshot Picker */}
          <View style={{ marginTop: AppSpacing.md }}>
            <BouncingWidget onTap={() => void onPickScreenshotClicked()}>
              <View
                style={[
                  styles.pickerBtn,
                  {
                    backgroundColor: isDark
                      ? 'rgba(51, 65, 85, 0.5)'
                      : AppColors.lightSurfaceVariant,
                    borderColor: colors.border,
                  },
                ]}
              >
                <MaterialIcons
                  name={screenshotPath ? 'check-circle' : 'add-photo-alternate'}
                  size={20}
                  color={
                    screenshotPath
                      ? AppColors.accentEmerald
                      : isDark
                        ? AppColors.darkAccentBlue
                        : AppColors.primarySeed
                  }
                />
                <Text style={[styles.pickerBtnText, { color: colors.textPrimary }]}>
                  {screenshotPath
                    ? 'Change Screenshot Receipt'
                    : 'Attach Payment Receipt Screenshot'}
                </Text>
              </View>
            </BouncingWidget>
          </View>

          {screenshotPath ? (
            <View
              style={[
                styles.previewCard,
                {
                  backgroundColor: isDark ? AppColors.darkSurface : '#F0FDF4',
                  borderColor: 'rgba(16, 185, 129, 0.4)',
                },
              ]}
            >
              <Image source={{ uri: screenshotPath }} style={styles.previewImg} />
              <View style={{ flex: 1, marginLeft: AppSpacing.sm }}>
                <Text numberOfLines={1} style={[styles.previewName, { color: colors.textPrimary }]}>
                  {screenshotName ?? 'receipt.jpg'}
                </Text>
                <Text style={styles.previewTag}>Receipt attached</Text>
              </View>
              <Pressable
                onPress={() => {
                  setScreenshotPath(null);
                  setScreenshotName(null);
                }}
                accessibilityLabel="Remove receipt"
                style={styles.removeBtn}
              >
                <MaterialIcons name="close" size={18} color={colors.textSecondary} />
              </Pressable>
            </View>
          ) : null}

          {/* 5. Submit */}
          <View style={{ marginTop: AppSpacing.xl }}>
            <BouncingWidget onTap={isSubmitting ? null : () => void onSubmitClicked()}>
              <LinearGradient colors={[...AppColors.primaryGradient]} style={styles.submitBtn}>
                {isSubmitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <View style={styles.submitRow}>
                    <MaterialIcons name="send" size={18} color="#FFFFFF" />
                    <Text style={styles.submitText}>Submit Verification on Telegram</Text>
                  </View>
                )}
              </LinearGradient>
            </BouncingWidget>
          </View>
        </View>
      </ScrollView>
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
  appBarTitle: { flex: 1, color: '#FFFFFF', fontSize: 18, fontWeight: 'bold' },
  scrollContent: {
    paddingHorizontal: AppSpacing.lg,
    paddingVertical: AppSpacing.md,
    alignItems: 'center',
  },
  inner: { width: '100%', maxWidth: 560 },
  priceCard: { padding: AppSpacing.lg, borderRadius: AppRadius.lg, marginBottom: AppSpacing.lg },
  priceTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  priceSub: { color: 'rgba(255,255,255,0.9)', fontSize: 13, fontWeight: '500' },
  priceTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: 'bold', marginTop: 2 },
  priceBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    borderRadius: AppRadius.md,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  priceAmount: { color: '#FFFFFF', fontSize: 20, fontWeight: '900' },
  priceInfoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.2)',
    borderRadius: AppRadius.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: AppSpacing.md,
    gap: 8,
  },
  priceInfoText: { flex: 1, color: 'rgba(255,255,255,0.9)', fontSize: 11 },
  sectionLabel: { fontSize: 14, fontWeight: 'bold', marginBottom: AppSpacing.sm },
  recipientRow: { flexDirection: 'row', gap: AppSpacing.sm, marginBottom: AppSpacing.lg },
  recipientChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 10,
    borderRadius: AppRadius.md,
    gap: 6,
  },
  recipientText: { fontSize: 12 },
  inputLabel: { fontSize: 13, fontWeight: '500', marginBottom: 4 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.2,
    borderRadius: AppRadius.md,
    paddingHorizontal: 14,
    minHeight: 52,
  },
  input: { flex: 1, marginLeft: 10, fontSize: 14, paddingVertical: 10 },
  hintCaption: { fontSize: 11, marginTop: 6 },
  pickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    paddingHorizontal: AppSpacing.md,
    borderRadius: AppRadius.md,
    borderWidth: 1,
    gap: 8,
  },
  pickerBtnText: { fontSize: 13, fontWeight: '600' },
  previewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: AppSpacing.sm,
    borderRadius: AppRadius.md,
    borderWidth: 1,
    marginTop: AppSpacing.sm,
  },
  previewImg: { width: 48, height: 48, borderRadius: AppRadius.sm },
  previewName: { fontSize: 13, fontWeight: '600' },
  previewTag: { fontSize: 11, color: AppColors.accentEmerald, fontWeight: '500', marginTop: 2 },
  removeBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  submitBtn: {
    height: 52,
    borderRadius: AppRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  submitText: { color: '#FFFFFF', fontSize: 15, fontWeight: 'bold' },
});
