export interface HtmlFetchOptions {
  forceRefresh?: boolean;
}

export interface HtmlContentStorageAdapter {
  getCachedHtml(fileName: string): Promise<string | null>;
  isHtmlDownloaded(fileName: string): Promise<boolean>;
  getOrFetchHtml(fileName: string, options?: HtmlFetchOptions): Promise<string>;
  deleteCachedHtml(fileName: string): Promise<boolean>;
}
