import type { CoursePdfStorageAdapter } from './coursePdfTypes';

export const coursePdfStorage: CoursePdfStorageAdapter = {
  async getLocalFilePath() {
    return null;
  },
  async isPdfDownloaded() {
    return false;
  },
  async getFormattedFileSize() {
    return null;
  },
  async downloadPdf() {
    throw new Error('Platform implementation missing');
  },
  async checkForOnlineUpdate() {
    return false;
  },
  async deleteCachedPdf() {
    return false;
  },
};
