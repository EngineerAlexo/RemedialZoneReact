export interface CancelToken {
  readonly isCancelled: boolean;
  cancel(): void;
  onCancel(listener: () => void): void;
}

export function createCancelToken(): CancelToken {
  let cancelled = false;
  const listeners = new Set<() => void>();
  return {
    get isCancelled() {
      return cancelled;
    },
    cancel() {
      if (cancelled) return;
      cancelled = true;
      for (const listener of listeners) {
        try {
          listener();
        } catch {
          // ignore
        }
      }
      listeners.clear();
    },
    onCancel(listener: () => void) {
      if (cancelled) {
        listener();
      } else {
        listeners.add(listener);
      }
    },
  };
}

export type DownloadProgressCallback = (
  progress: number,
  receivedBytes: number,
  totalBytes: number,
) => void;

export interface CoursePdfStorageAdapter {
  getLocalFilePath(fileName: string): Promise<string | null>;
  isPdfDownloaded(fileName: string): Promise<boolean>;
  getFormattedFileSize(fileName: string): Promise<string | null>;
  downloadPdf(params: {
    url: string;
    fileName: string;
    onProgress: DownloadProgressCallback;
    cancelToken?: CancelToken;
  }): Promise<string>;
  checkForOnlineUpdate(url: string, fileName: string): Promise<boolean>;
  deleteCachedPdf(fileName: string): Promise<boolean>;
}

export function formatBytes(bytes: number): string | null {
  if (bytes <= 0) return null;
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${bytes} B`;
}
