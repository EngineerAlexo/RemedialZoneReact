import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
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

  const iframeStyle: React.CSSProperties = {
    border: 'none',
    width: '100%',
    height: '100%',
    flex: 1,
    backgroundColor: 'transparent',
  };

  return (
    <View style={styles.container}>
      <iframe
        title="content-view"
        srcDoc={protectedHtml}
        sandbox="allow-scripts allow-forms"
        style={iframeStyle}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
