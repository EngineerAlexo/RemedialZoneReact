export async function copyReceiptToPrivateCache(sourceUri: string): Promise<string> {
  return sourceUri;
}

export async function doesReceiptFileExist(_path: string): Promise<boolean> {
  return false;
}

export async function deleteReceiptFile(_path: string): Promise<void> {}

export async function shareReceiptFile(_path: string, _message: string): Promise<void> {}
