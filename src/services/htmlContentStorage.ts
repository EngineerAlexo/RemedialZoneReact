import type { HtmlContentStorageAdapter } from './htmlContentTypes';

export const htmlContentStorage: HtmlContentStorageAdapter = {
  async getCachedHtml() {
    return null;
  },
  async isHtmlDownloaded() {
    return false;
  },
  async getOrFetchHtml() {
    throw new Error('Platform implementation missing');
  },
  async deleteCachedHtml() {
    return false;
  },
};
