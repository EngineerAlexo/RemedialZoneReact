import { CancelToken, createCancelToken, DownloadProgressCallback } from './coursePdfTypes';
import { coursePdfStorage } from './coursePdfStorage';

export { createCancelToken };
export type { CancelToken, DownloadProgressCallback };

export class CoursePdfService {
  static getLocalFilePath(fileName: string): Promise<string | null> {
    return coursePdfStorage.getLocalFilePath(fileName);
  }

  static isPdfDownloaded(fileName: string): Promise<boolean> {
    return coursePdfStorage.isPdfDownloaded(fileName);
  }

  static getFormattedFileSize(fileName: string): Promise<string | null> {
    return coursePdfStorage.getFormattedFileSize(fileName);
  }

  static downloadPdf(params: {
    url: string;
    fileName: string;
    onProgress: DownloadProgressCallback;
    cancelToken?: CancelToken;
  }): Promise<string> {
    return coursePdfStorage.downloadPdf(params);
  }

  static checkForOnlineUpdate(url: string, fileName: string): Promise<boolean> {
    return coursePdfStorage.checkForOnlineUpdate(url, fileName);
  }

  static deleteCachedPdf(fileName: string): Promise<boolean> {
    return coursePdfStorage.deleteCachedPdf(fileName);
  }
}
