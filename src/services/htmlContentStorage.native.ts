import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { getRemoteAssetUrl } from '../constants/rawAssets';
import type { HtmlContentStorageAdapter, HtmlFetchOptions } from './htmlContentTypes';

const SUB_DIRECTORY = 'raw_html';

function sanitizeFileName(fileName: string): string {
  const cleaned = fileName.trim().split(/[/\\]/).pop() ?? '';
  if (!cleaned) {
    throw new Error('Invalid HTML filename.');
  }
  return cleaned;
}

function getHtmlDirectory(): Directory {
  const dir = new Directory(Paths.document, SUB_DIRECTORY);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

function getHtmlFile(fileName: string): File {
  return new File(getHtmlDirectory(), sanitizeFileName(fileName));
}

async function saveResponseMetadata(
  fileName: string,
  headers: Headers,
  byteLength: number,
): Promise<void> {
  const etag = headers.get('etag') ?? '';
  const lastModified = headers.get('last-modified') ?? '';
  const contentLen = Number(headers.get('content-length') ?? '0') || byteLength;
  if (etag.length > 0) await AsyncStorage.setItem(`html_etag_${fileName}`, etag);
  if (lastModified.length > 0) {
    await AsyncStorage.setItem(`html_modified_${fileName}`, lastModified);
  }
  if (contentLen > 0) {
    await AsyncStorage.setItem(`html_size_${fileName}`, String(contentLen));
  }
}

async function downloadAndSaveHtml(fileName: string): Promise<string> {
  const safeName = sanitizeFileName(fileName);
  const url = getRemoteAssetUrl(safeName);
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch content from GitHub (HTTP ${response.status}).`);
  }

  const html = await response.text();
  if (html.trim().length === 0) {
    throw new Error('Downloaded content from GitHub was empty.');
  }

  const dir = getHtmlDirectory();
  const targetFile = new File(dir, safeName);
  const partFile = new File(dir, `${safeName}.part`);

  if (partFile.exists) {
    try {
      partFile.delete();
    } catch {
      // ignore stale temp file
    }
  }

  partFile.write(html);
  if (targetFile.exists) {
    targetFile.delete();
  }
  partFile.move(targetFile);

  try {
    await saveResponseMetadata(safeName, response.headers, targetFile.size);
  } catch {
    // ignore non-critical metadata persistence errors
  }

  return html;
}

async function refreshInBackgroundIfUpdated(fileName: string): Promise<void> {
  const safeName = sanitizeFileName(fileName);
  const url = getRemoteAssetUrl(safeName);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);
  try {
    const head = await fetch(url, { method: 'HEAD', signal: controller.signal });
    if (!head.ok) return;

    const savedEtag = (await AsyncStorage.getItem(`html_etag_${safeName}`)) ?? '';
    const savedModified = (await AsyncStorage.getItem(`html_modified_${safeName}`)) ?? '';
    const savedSize = Number((await AsyncStorage.getItem(`html_size_${safeName}`)) ?? '0') || 0;

    const newEtag = head.headers.get('etag') ?? '';
    const newModified = head.headers.get('last-modified') ?? '';
    const newSize = Number(head.headers.get('content-length') ?? '0') || 0;

    const changed =
      (savedEtag.length > 0 && newEtag.length > 0 && savedEtag !== newEtag) ||
      (savedModified.length > 0 && newModified.length > 0 && savedModified !== newModified) ||
      (savedSize > 0 && newSize > 0 && savedSize !== newSize);

    if (changed) {
      await downloadAndSaveHtml(safeName);
    }
  } catch {
    // Offline or timeout; keep existing cached copy silently
  } finally {
    clearTimeout(timeoutId);
  }
}

export const htmlContentStorage: HtmlContentStorageAdapter = {
  async getCachedHtml(fileName: string): Promise<string | null> {
    try {
      const file = getHtmlFile(fileName);
      if (!file.exists || file.size === 0) return null;
      return await file.text();
    } catch {
      return null;
    }
  },

  async isHtmlDownloaded(fileName: string): Promise<boolean> {
    try {
      const file = getHtmlFile(fileName);
      return file.exists && file.size > 0;
    } catch {
      return false;
    }
  },

  async getOrFetchHtml(fileName: string, options?: HtmlFetchOptions): Promise<string> {
    if (!options?.forceRefresh) {
      const cached = await this.getCachedHtml(fileName);
      if (cached !== null) {
        void refreshInBackgroundIfUpdated(fileName);
        return cached;
      }
    }
    return downloadAndSaveHtml(fileName);
  },

  async deleteCachedHtml(fileName: string): Promise<boolean> {
    try {
      const safeName = sanitizeFileName(fileName);
      const file = getHtmlFile(safeName);
      if (file.exists) {
        file.delete();
      }
      await AsyncStorage.removeItem(`html_etag_${safeName}`);
      await AsyncStorage.removeItem(`html_modified_${safeName}`);
      await AsyncStorage.removeItem(`html_size_${safeName}`);
      return true;
    } catch {
      return false;
    }
  },
};
