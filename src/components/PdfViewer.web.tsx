import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { getWebPdfBlobUrl } from '../services/coursePdfStorage.web';
import { useAppTheme } from '../providers/ThemeProvider';
import { AppColors, AppSpacing } from '../theme/appTheme';
import type { PdfViewerProps } from './PdfViewer';

export function PdfViewer({
  pathOrUrl,
  onLoadComplete,
  onError,
}: PdfViewerProps): React.ReactElement {
  const { isDark, colors } = useAppTheme();
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let createdObjectUrl: string | null = null;

    const resolveSource = async () => {
      setLoading(true);
      try {
        if (/^https?:\/\//i.test(pathOrUrl) || pathOrUrl.startsWith('blob:')) {
          if (active) {
            setBlobUrl(pathOrUrl);
            setLoading(false);
            onLoadComplete?.(0);
          }
          return;
        }

        createdObjectUrl = await getWebPdfBlobUrl(pathOrUrl);
        if (!active) {
          if (createdObjectUrl) URL.revokeObjectURL(createdObjectUrl);
          return;
        }
        if (!createdObjectUrl) {
          setLoading(false);
          onError?.('Cached PDF not found in browser IndexedDB storage.');
          return;
        }
        setBlobUrl(createdObjectUrl);
        setLoading(false);
        onLoadComplete?.(0);
      } catch (err) {
        if (active) {
          setLoading(false);
          onError?.(err instanceof Error ? err.message : String(err));
        }
      }
    };

    void resolveSource();

    return () => {
      active = false;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [onError, onLoadComplete, pathOrUrl]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.hintText, { color: colors.textSecondary }]}>
          Loading module inside built-in reader...
        </Text>
      </View>
    );
  }

  if (!blobUrl) {
    return <View style={styles.container} />;
  }

  const protectedBlobUrl = `${blobUrl}#toolbar=0&navpanes=0&scrollbar=1`;

  return (
    <View
      style={styles.container}
      // @ts-expect-error web-only context menu suppression
      onContextMenu={(e: { preventDefault: () => void }) => e.preventDefault()}
    >
      <View
        style={[
          styles.webBanner,
          {
            backgroundColor: isDark ? AppColors.darkSurface : '#EFF6FF',
            borderColor: isDark ? AppColors.darkBorder : '#BFDBFE',
          },
        ]}
      >
        <Text style={[styles.bannerText, { color: colors.textSecondary }]}>
          In-app protected PDF reader (external sharing & printing disabled).
        </Text>
      </View>
      <iframe
        title="PDF Viewer"
        src={protectedBlobUrl}
        style={{ border: 'none', width: '100%', height: '100%', flex: 1 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  hintText: { marginTop: 12, fontSize: 13 },
  webBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: AppSpacing.md,
    paddingVertical: AppSpacing.xs,
    borderBottomWidth: 1,
  },
  bannerText: { flex: 1, fontSize: 11 },
});
