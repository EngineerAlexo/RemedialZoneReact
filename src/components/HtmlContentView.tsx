import React from 'react';

export interface HtmlContentViewProps {
  /** Inline HTML string fetched from GitHub / app-private cache (or error page). */
  htmlContent?: string;
  /** Render completely empty view when no content is available (QuizPage parity). */
  empty?: boolean;
}

export function HtmlContentView(_props: HtmlContentViewProps): React.ReactElement | null {
  return null;
}
