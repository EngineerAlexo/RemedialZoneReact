export async function copyReceiptToPrivateCache(sourceUri: string): Promise<string> {
  return sourceUri;
}

export async function doesReceiptFileExist(path: string): Promise<boolean> {
  return Boolean(path);
}

export async function deleteReceiptFile(_path: string): Promise<void> {}

export async function shareReceiptFile(_path: string, _message: string): Promise<void> {
  // Web browsers cannot invoke native share sheet for local files automatically
}
