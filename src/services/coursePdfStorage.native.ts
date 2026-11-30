import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import {
  CancelToken,
  CoursePdfStorageAdapter,
  DownloadProgressCallback,
  formatBytes,
} from './coursePdfTypes';

const SUB_DIRECTORY = 'courses';

function getCoursesDirectory(): Directory {
  const dir = new Directory(Paths.document, SUB_DIRECTORY);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

function getCourseFile(fileName: string): File {
  return new File(getCoursesDirectory(), fileName);
}

export const coursePdfStorage: CoursePdfStorageAdapter = {
  async getLocalFilePath(fileName: string): Promise<string | null> {
    try {
      const file = getCourseFile(fileName);
      return file.exists ? file.uri : null;
    } catch {
      return null;
    }
  },

  async isPdfDownloaded(fileName: string): Promise<boolean> {
    try {
      const file = getCourseFile(fileName);
      if (!file.exists) return false;
      return file.size > 1024;
    } catch {
      return false;
    }
  },

  async getFormattedFileSize(fileName: string): Promise<string | null> {
    try {
      const file = getCourseFile(fileName);
      if (!file.exists) return null;
      return formatBytes(file.size);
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
    const dir = getCoursesDirectory();
    const targetFile = new File(dir, fileName);
    const partFile = new File(dir, `${fileName}.part`);

    if (partFile.exists) {
      try {
        partFile.delete();
      } catch {
        // ignore stale .part
      }
    }

    const abortController = new AbortController();
    cancelToken?.onCancel(() => {
      abortController.abort();
    });

    if (cancelToken?.isCancelled) {
      throw new Error('Download cancelled by user.');
    }

    const task = File.createDownloadTask(url, partFile, {
      signal: abortController.signal,
      onProgress: ({ bytesWritten, totalBytes }) => {
        if (totalBytes > 0) {
          onProgress(bytesWritten / totalBytes, bytesWritten, totalBytes);
        } else {
          onProgress(-1, bytesWritten, 0);
        }
      },
    });

    try {
      const downloaded = await task.downloadAsync();
      if (!downloaded || cancelToken?.isCancelled) {
        if (partFile.exists) partFile.delete();
        throw new Error('Download cancelled by user.');
      }

      if (targetFile.exists) {
        targetFile.delete();
      }
      partFile.move(targetFile);

      // Save server metadata via HEAD for update detection
      try {
        const headResp = await fetch(url, { method: 'HEAD' });
        if (headResp.status >= 200 && headResp.status < 300) {
          const etag = headResp.headers.get('etag') ?? '';
          const lastModified = headResp.headers.get('last-modified') ?? '';
          const contentLen = Number(headResp.headers.get('content-length') ?? '0');
          if (etag.length > 0) await AsyncStorage.setItem(`course_etag_${fileName}`, etag);
          if (lastModified.length > 0) {
            await AsyncStorage.setItem(`course_modified_${fileName}`, lastModified);
          }
          if (contentLen > 0) {
            await AsyncStorage.setItem(`course_size_${fileName}`, String(contentLen));
          } else if (targetFile.size > 0) {
            await AsyncStorage.setItem(`course_size_${fileName}`, String(targetFile.size));
          }
        }
      } catch {
        if (targetFile.size > 0) {
          await AsyncStorage.setItem(`course_size_${fileName}`, String(targetFile.size));
        }
      }

      return targetFile.uri;
    } catch (err) {
      if (partFile.exists) {
        try {
          partFile.delete();
        } catch {
          // ignore cleanup failure
        }
      }
      if (cancelToken?.isCancelled) {
        throw new Error('Download cancelled by user.');
      }
      throw err;
    }
  },

  async checkForOnlineUpdate(url: string, fileName: string): Promise<boolean> {
    try {
      const downloaded = await this.isPdfDownloaded(fileName);
      if (!downloaded) return false;

      const savedEtag = (await AsyncStorage.getItem(`course_etag_${fileName}`)) ?? '';
      const savedModified = (await AsyncStorage.getItem(`course_modified_${fileName}`)) ?? '';
      const savedSizeRaw = (await AsyncStorage.getItem(`course_size_${fileName}`)) ?? '0';
      const savedSize = Number(savedSizeRaw) || 0;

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
      // Ignore network/update check errors
    }
    return false;
  },

  async deleteCachedPdf(fileName: string): Promise<boolean> {
    try {
      const file = getCourseFile(fileName);
      if (file.exists) {
        file.delete();
      }
      await AsyncStorage.removeItem(`course_etag_${fileName}`);
      await AsyncStorage.removeItem(`course_modified_${fileName}`);
      await AsyncStorage.removeItem(`course_size_${fileName}`);
      return true;
    } catch {
      return false;
    }
  },
};
