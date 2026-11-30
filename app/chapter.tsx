import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HtmlContentView } from '../src/components/HtmlContentView';
import { resolveAvailableHtmlFile } from '../src/constants/rawAssets';
import { useRemoteHtmlAsset } from '../src/hooks/useRemoteHtmlAsset';
import { useAppTheme } from '../src/providers/ThemeProvider';
import { AppColors, AppSpacing } from '../src/theme/appTheme';

function safeDecode(raw?: string): string {
  if (!raw) return '';
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildErrorHtml(fileName: string, errorMessage: string): string {
  return `
    <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 24px; background-color: #f8fafc; margin: 0; color: #1e293b; }
          .error-container { background-color: white; padding: 32px; border-radius: 16px; border: 1px solid #e2e8f0; box-shadow: 0 4px 12px rgba(0,0,0,0.05); max-width: 600px; margin: 40px auto; }
          .error-title { color: #e11d48; font-size: 20px; font-weight: bold; margin-bottom: 16px; }
          .error-details { color: #64748b; line-height: 1.6; font-size: 14px; }
          .file-name { background-color: #f1f5f9; padding: 12px; border-radius: 8px; font-family: monospace; margin: 12px 0; color: #0f172a; }
        </style>
      </head>
      <body>
        <div class="error-container">
          <div class="error-title">Content Not Found</div>
          <div class="error-details">
            <p><strong>File:</strong></p>
            <div class="file-name">${escapeHtml(fileName)}</div>
            <p><strong>Error:</strong> ${escapeHtml(errorMessage)}</p>
          </div>
        </div>
      </body>
    </html>
  `;
}

export default function ChapterRoute() {
  const { isDark, colors } = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ file?: string; title?: string }>();

  const requestedFile = safeDecode(typeof params.file === 'string' ? params.file : '');
  const title = safeDecode(typeof params.title === 'string' ? params.title : '') || 'Chapter Notes';
  const availableFile = resolveAvailableHtmlFile(requestedFile);
  const { html, loading, error, reload } = useRemoteHtmlAsset(availableFile);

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
        {availableFile ? (
          <Pressable
            onPress={() => reload(true)}
            accessibilityLabel="Refresh from GitHub"
            style={styles.backBtn}
          >
            <MaterialIcons name="refresh" size={22} color="#FFFFFF" />
          </Pressable>
        ) : null}
      </View>

      {!availableFile ? (
        <HtmlContentView
          htmlContent={buildErrorHtml(requestedFile, 'File not found in GitHub catalog.')}
        />
      ) : loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.statusText, { color: colors.textSecondary }]}>
            Loading notes from GitHub & saving inside app...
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
