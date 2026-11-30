import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PdfViewer } from '../src/components/PdfViewer';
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

export default function PdfViewerRoute() {
  const { isDark, colors } = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ file?: string; title?: string }>();

  const fileName = safeDecode(typeof params.file === 'string' ? params.file : '');
  const title =
    safeDecode(typeof params.title === 'string' ? params.title : '') || 'Course Document';

  const [scale, setScale] = useState(1.0);
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const clampZoom = (next: number) => Math.min(3.0, Math.max(1.0, Number(next.toFixed(2))));

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.scaffold }]}>
      <View
        style={[
          styles.appBar,
          { backgroundColor: isDark ? AppColors.darkSurface : AppColors.primarySeed },
        ]}
      >
        <Pressable onPress={() => router.back()} accessibilityLabel="Back" style={styles.iconBtn}>
          <MaterialIcons name="arrow-back" size={24} color="#FFFFFF" />
        </Pressable>

        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={styles.appBarTitle}>
            {title}
          </Text>
          <View style={styles.subRow}>
            <MaterialIcons name="offline-pin" size={12} color="rgba(255,255,255,0.75)" />
            <Text style={styles.appBarSub}>
              {pageCount > 0
                ? `Page ${currentPage} of ${pageCount} • Built-in Reader`
                : 'Built-in Private Reader'}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={() => setScale((prev) => clampZoom(prev + 0.25))}
          accessibilityLabel="Zoom In"
          style={styles.iconBtn}
        >
          <MaterialIcons name="zoom-in" size={22} color="#FFFFFF" />
        </Pressable>
        <Pressable
          onPress={() => setScale((prev) => clampZoom(prev - 0.25))}
          accessibilityLabel="Zoom Out"
          style={styles.iconBtn}
        >
          <MaterialIcons name="zoom-out" size={22} color="#FFFFFF" />
        </Pressable>
      </View>

      {errorMessage ? (
        <View style={styles.center}>
          <MaterialIcons name="error-outline" size={48} color={AppColors.accentRose} />
          <Text style={[styles.errorText, { color: colors.textSecondary }]}>{errorMessage}</Text>
          <Pressable
            onPress={() => setErrorMessage(null)}
            style={[styles.retryBtn, { backgroundColor: AppColors.primarySeed }]}
          >
            <MaterialIcons name="refresh" size={18} color="#FFFFFF" />
            <Text style={styles.retryBtnText}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <PdfViewer
          pathOrUrl={fileName}
          scale={scale}
          onLoadComplete={(total) => setPageCount(total)}
          onPageChanged={(page) => setCurrentPage(page)}
          onError={(msg) => setErrorMessage(`Could not load PDF in reader: ${msg}`)}
        />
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
  iconBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  appBarTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: 'bold' },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  appBarSub: { color: 'rgba(255,255,255,0.75)', fontSize: 11 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  errorText: { fontSize: 14, textAlign: 'center', marginTop: 16, marginBottom: 20 },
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
