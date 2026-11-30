import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { hardenHtmlForInAppViewing } from '../utils/contentProtection';
import type { HtmlContentViewProps } from './HtmlContentView';

export function HtmlContentView({
  htmlContent,
  empty,
}: HtmlContentViewProps): React.ReactElement {
  const protectedHtml = useMemo(
    () => (htmlContent ? hardenHtmlForInAppViewing(htmlContent) : ''),
    [htmlContent],
  );

  if (empty || !protectedHtml) {
    return <View style={styles.container} />;
  }

  return (
    <View style={styles.container}>
      <WebView
        source={{ html: protectedHtml, baseUrl: 'about:blank' }}
        originWhitelist={['about:blank', 'data:*']}
        javaScriptEnabled
        domStorageEnabled={false}
        allowFileAccess={false}
        allowFileAccessFromFileURLs={false}
        allowUniversalAccessFromFileURLs={false}
        setSupportMultipleWindows={false}
        allowsLinkPreview={false}
        dataDetectorTypes="none"
        onShouldStartLoadWithRequest={(req) =>
          req.url === 'about:blank' || req.url.startsWith('data:text/html')
        }
        style={styles.webview}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  webview: { flex: 1, backgroundColor: 'transparent' },
});
