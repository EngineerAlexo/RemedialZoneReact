import { htmlContentStorage } from './htmlContentStorage';
import type { HtmlFetchOptions } from './htmlContentTypes';

/**
 * Retrieves HTML notes and quizzes from GitHub Releases and caches them in app-private storage.
 */
export class HtmlContentService {
  static getCachedHtml(fileName: string): Promise<string | null> {
    return htmlContentStorage.getCachedHtml(fileName);
  }

  static isHtmlDownloaded(fileName: string): Promise<boolean> {
    return htmlContentStorage.isHtmlDownloaded(fileName);
  }

  static getOrFetchHtml(fileName: string, options?: HtmlFetchOptions): Promise<string> {
    return htmlContentStorage.getOrFetchHtml(fileName, options);
  }

  static deleteCachedHtml(fileName: string): Promise<boolean> {
    return htmlContentStorage.deleteCachedHtml(fileName);
  }
}
