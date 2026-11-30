import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CancelToken,
  CoursePdfStorageAdapter,
  DownloadProgressCallback,
  formatBytes,
} from './coursePdfTypes';

// Web IndexedDB adapter (NOT private device storage — browser origin storage)
const DB_NAME = 'remedial_zone_courses_db';
const DB_VERSION = 1;
const STORE_NAME = 'pdfs';

interface StoredPdfRecord {
  fileName: string;
  blob: Blob;
  sizeBytes: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'fileName' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

async function getRecord(fileName: string): Promise<StoredPdfRecord | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(fileName);
    req.onsuccess = () => resolve((req.result as StoredPdfRecord | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function putRecord(record: StoredPdfRecord): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function deleteRecord(fileName: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(fileName);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function getWebPdfBlobUrl(fileName: string): Promise<string | null> {
  try {
    const rec = await getRecord(fileName);
    if (!rec || !rec.blob || rec.blob.size === 0) return null;
    return URL.createObjectURL(rec.blob);
  } catch {
    return null;
  }
}

export const coursePdfStorage: CoursePdfStorageAdapter = {
  async getLocalFilePath(fileName: string): Promise<string | null> {
    try {
      const rec = await getRecord(fileName);
      return rec && rec.sizeBytes > 1024 ? fileName : null;
    } catch {
      return null;
    }
  },

  async isPdfDownloaded(fileName: string): Promise<boolean> {
    try {
      const rec = await getRecord(fileName);
      return Boolean(rec && rec.sizeBytes > 1024);
    } catch {
      return false;
    }
  },

  async getFormattedFileSize(fileName: string): Promise<string | null> {
    try {
      const rec = await getRecord(fileName);
      if (!rec) return null;
      return formatBytes(rec.sizeBytes);
    } catch {
      return null;
    }
  },

  async downloadPdf({
    url,
    fileName,
    onProgress,
    cancelToken,
  }: {
    url: string;
    fileName: string;
    onProgress: DownloadProgressCallback;
    cancelToken?: CancelToken;
  }): Promise<string> {
    const abortController = new AbortController();
    cancelToken?.onCancel(() => {
      abortController.abort();
    });

    if (cancelToken?.isCancelled) {
      throw new Error('Download cancelled by user.');
    }

    let response: Response;
    try {
      response = await fetch(url, { signal: abortController.signal });
    } catch (err) {
      if (cancelToken?.isCancelled || (err instanceof Error && err.name === 'AbortError')) {
        throw new Error('Download cancelled by user.');
      }
      throw new Error(
        'Browser CORS policy blocked GitHub Releases PDF download on web. Use the Android build for direct GitHub Releases downloads.',
      );
    }

    if (response.status < 200 || response.status >= 300) {
      throw new Error(`Failed to download PDF. Server responded with HTTP ${response.status}`);
    }

    const totalBytes = Number(response.headers.get('content-length') ?? '0') || 0;
    let blob: Blob;

    if (response.body && typeof response.body.getReader === 'function') {
      const reader = response.body.getReader();
      const chunks: Uint8Array<ArrayBuffer>[] = [];
      let receivedBytes = 0;

      while (true) {
        if (cancelToken?.isCancelled) {
          await reader.cancel();
          throw new Error('Download cancelled by user.');
        }
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(new Uint8Array(value));
          receivedBytes += value.byteLength;
          if (totalBytes > 0) {
            onProgress(receivedBytes / totalBytes, receivedBytes, totalBytes);
          } else {
            onProgress(-1, receivedBytes, 0);
          }
        }
      }

      blob = new Blob(chunks, { type: 'application/pdf' });
    } else {
      blob = await response.blob();
      onProgress(1, blob.size, blob.size);
    }

    await putRecord({ fileName, blob, sizeBytes: blob.size });

    try {
      const etag = response.headers.get('etag') ?? '';
      const lastModified = response.headers.get('last-modified') ?? '';
      if (etag.length > 0) await AsyncStorage.setItem(`course_etag_${fileName}`, etag);
      if (lastModified.length > 0) {
        await AsyncStorage.setItem(`course_modified_${fileName}`, lastModified);
      }
      await AsyncStorage.setItem(`course_size_${fileName}`, String(totalBytes || blob.size));
    } catch {
      // Ignore metadata storage errors
    }

    return fileName;
  },

  async checkForOnlineUpdate(url: string, fileName: string): Promise<boolean> {
    try {
      const downloaded = await this.isPdfDownloaded(fileName);
      if (!downloaded) return false;

      const savedEtag = (await AsyncStorage.getItem(`course_etag_${fileName}`)) ?? '';
      const savedModified = (await AsyncStorage.getItem(`course_modified_${fileName}`)) ?? '';
      const savedSize = Number((await AsyncStorage.getItem(`course_size_${fileName}`)) ?? '0') || 0;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);
      try {
        const response = await fetch(url, { method: 'HEAD', signal: controller.signal });
        if (response.status >= 200 && response.status < 300) {
          const newEtag = response.headers.get('etag') ?? '';
          const newModified = response.headers.get('last-modified') ?? '';
          const newSize = Number(response.headers.get('content-length') ?? '0') || 0;

          if (savedEtag.length > 0 && newEtag.length > 0 && savedEtag !== newEtag) return true;
          if (savedModified.length > 0 && newModified.length > 0 && savedModified !== newModified) {
            return true;
          }
          if (savedSize > 0 && newSize > 0 && savedSize !== newSize) return true;
        }
      } finally {
        clearTimeout(timeoutId);
      }
    } catch {
      // Ignore CORS/network errors during background check
    }
    return false;
  },

  async deleteCachedPdf(fileName: string): Promise<boolean> {
    try {
      await deleteRecord(fileName);
      await AsyncStorage.removeItem(`course_etag_${fileName}`);
      await AsyncStorage.removeItem(`course_modified_${fileName}`);
      await AsyncStorage.removeItem(`course_size_${fileName}`);
      return true;
    } catch {
      return false;
    }
  },
};
