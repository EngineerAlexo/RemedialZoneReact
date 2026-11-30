import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HtmlContentView } from '../src/components/HtmlContentView';
import { RAW_HTML_FILES } from '../src/constants/rawAssets';
import { useRemoteHtmlAsset } from '../src/hooks/useRemoteHtmlAsset';
import { useAppTheme } from '../src/providers/ThemeProvider';
import { AppColors, AppSpacing } from '../src/theme/appTheme';
import { showAlert } from '../src/utils/appAlert';

function safeDecode(raw?: string): string {
  if (!raw) return '';
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export default function QuizRoute() {
  const { isDark, colors } = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ file?: string; title?: string }>();

  const requestedFile = safeDecode(typeof params.file === 'string' ? params.file : '').trim();
  const title =
    safeDecode(typeof params.title === 'string' ? params.title : '') || 'VIP Quiz Practice';
  const exists = requestedFile.length > 0 && RAW_HTML_FILES.has(requestedFile);
  const { html, loading, error, reload } = useRemoteHtmlAsset(exists ? requestedFile : null);

  // 1:1 legacy defect preserved (quiz_page.dart:42-61): alert on missing quiz asset and render empty view
  useEffect(() => {
    if (!exists) {
      showAlert(
        'Error',
        `Failed to load quiz: Unable to load quiz "${requestedFile}" from catalog.`,
      );
    }
  }, [exists, requestedFile]);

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
        <Text numberOfLines={1} style={styles.appBarTitle}>
          {title}
        </Text>
        {exists ? (
          <Pressable
            onPress={() => reload(true)}
            accessibilityLabel="Refresh from GitHub"
            style={styles.backBtn}
          >
            <MaterialIcons name="refresh" size={22} color="#FFFFFF" />
          </Pressable>
        ) : null}
      </View>

      {!exists ? (
        <HtmlContentView empty />
      ) : loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.statusText, { color: colors.textSecondary }]}>
            Loading quiz from GitHub & saving inside app...
          </Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <MaterialIcons name="cloud-off" size={48} color={AppColors.accentRose} />
          <Text style={[styles.statusText, { color: colors.textSecondary }]}>{error}</Text>
          <Pressable
            onPress={() => reload(true)}
            style={[styles.retryBtn, { backgroundColor: AppColors.primarySeed }]}
          >
            <MaterialIcons name="refresh" size={18} color="#FFFFFF" />
            <Text style={styles.retryBtnText}>Retry Download</Text>
          </Pressable>
        </View>
      ) : (
        <HtmlContentView htmlContent={html ?? ''} />
      )}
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
  appBarTitle: { flex: 1, color: '#FFFFFF', fontSize: 17, fontWeight: 'bold', marginRight: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  statusText: { fontSize: 14, textAlign: 'center', marginTop: 14, marginBottom: 18 },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    minHeight: 48,
    borderRadius: 12,
    gap: 8,
  },
  retryBtnText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 14 },
});
