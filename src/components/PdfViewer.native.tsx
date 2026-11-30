import React from 'react';
import { StyleSheet, View } from 'react-native';
import Pdf from 'react-native-pdf';
import type { PdfViewerProps } from './PdfViewer';

export function PdfViewer({
  pathOrUrl,
  scale,
  onLoadComplete,
  onPageChanged,
  onError,
}: PdfViewerProps): React.ReactElement {
  return (
    <View style={styles.container}>
      <Pdf
        source={{ uri: pathOrUrl, cache: false }}
        scale={scale}
        minScale={1.0}
        maxScale={3.0}
        enablePaging={false}
        fitPolicy={0}
        onLoadComplete={(numberOfPages) => onLoadComplete?.(numberOfPages)}
        onPageChanged={(page, numberOfPages) => onPageChanged?.(page, numberOfPages)}
        onError={(err) => {
          const msg = err instanceof Error ? err.message : String(err);
          onError?.(msg);
        }}
        style={styles.pdf}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  pdf: { flex: 1, width: '100%', height: '100%' },
});
