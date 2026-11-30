import React from 'react';

export interface PdfViewerProps {
  pathOrUrl: string;
  scale: number;
  onLoadComplete?: (numberOfPages: number) => void;
  onPageChanged?: (page: number, numberOfPages: number) => void;
  onError?: (errorMessage: string) => void;
}

export function PdfViewer(_props: PdfViewerProps): React.ReactElement | null {
  return null;
}
