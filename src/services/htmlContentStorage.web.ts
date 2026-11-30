import AsyncStorage from '@react-native-async-storage/async-storage';
import { getRemoteAssetUrl } from '../constants/rawAssets';
import type { HtmlContentStorageAdapter, HtmlFetchOptions } from './htmlContentTypes';

const DB_NAME = 'remedial_zone_html_db';
const DB_VERSION = 1;
const STORE_NAME = 'html_files';

interface StoredHtmlRecord {
  fileName: string;
  content: string;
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

async function getRecord(fileName: string): Promise<StoredHtmlRecord | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(fileName);
    req.onsuccess = () => resolve((req.result as StoredHtmlRecord | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function putRecord(record: StoredHtmlRecord): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const req = tx.objectStore(STORE_NAME).put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function deleteRecord(fileName: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const req = tx.objectStore(STORE_NAME).delete(fileName);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export const htmlContentStorage: HtmlContentStorageAdapter = {
  async getCachedHtml(fileName: string): Promise<string | null> {
    try {
      const rec = await getRecord(fileName.trim());
      return rec && rec.content.length > 0 ? rec.content : null;
    } catch {
      return null;
    }
  },

  async isHtmlDownloaded(fileName: string): Promise<boolean> {
    try {
      const rec = await getRecord(fileName.trim());
      return Boolean(rec && rec.content.length > 0);
    } catch {
      return false;
    }
  },

  async getOrFetchHtml(fileName: string, options?: HtmlFetchOptions): Promise<string> {
    const safeName = fileName.trim();
    if (!options?.forceRefresh) {
      const cached = await this.getCachedHtml(safeName);
      if (cached !== null) {
        return cached;
      }
    }

    let response: Response;
    try {
      response = await fetch(getRemoteAssetUrl(safeName));
    } catch {
      throw new Error(
        'Browser CORS policy blocked GitHub Releases HTML download on web. Use the Android build for direct downloads.',
      );
    }

    if (!response.ok) {
      throw new Error(`Failed to fetch content from GitHub (HTTP ${response.status}).`);
    }

    const html = await response.text();
    if (html.trim().length === 0) {
      throw new Error('Downloaded content from GitHub was empty.');
    }

    await putRecord({ fileName: safeName, content: html, sizeBytes: html.length });
    return html;
  },

  async deleteCachedHtml(fileName: string): Promise<boolean> {
    try {
      const safeName = fileName.trim();
      await deleteRecord(safeName);
      await AsyncStorage.removeItem(`html_etag_${safeName}`);
      await AsyncStorage.removeItem(`html_modified_${safeName}`);
      await AsyncStorage.removeItem(`html_size_${safeName}`);
      return true;
    } catch {
      return false;
    }
  },
};
