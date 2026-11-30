import { useCallback, useEffect, useState } from 'react';
import { HtmlContentService } from '../services/htmlContentService';

export interface RemoteHtmlState {
  html: string | null;
  loading: boolean;
  error: string | null;
  reload: (forceRefresh?: boolean) => void;
}

/**
 * Fetches an HTML asset from GitHub (or app-private cache) and tracks loading/error state.
 */
export function useRemoteHtmlAsset(fileName: string | null): RemoteHtmlState {
  const [html, setHtml] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(fileName));
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState<{ count: number; force: boolean }>({
    count: 0,
    force: false,
  });

  useEffect(() => {
    if (!fileName) {
      setHtml(null);
      setLoading(false);
      setError(null);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    void (async () => {
      try {
        const content = await HtmlContentService.getOrFetchHtml(fileName, {
          forceRefresh: refreshTick.force,
        });
        if (active) {
          setHtml(content);
          setLoading(false);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : String(err));
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [fileName, refreshTick]);

  const reload = useCallback((forceRefresh = false) => {
    setRefreshTick((prev) => ({ count: prev.count + 1, force: forceRefresh }));
  }, []);

  return { html, loading, error, reload };
}
