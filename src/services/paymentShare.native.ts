import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { createDeviceUuid } from './deviceService';

export async function copyReceiptToPrivateCache(sourceUri: string): Promise<string> {
  const cacheDir = new Directory(Paths.document, 'payment_cache');
  if (!cacheDir.exists) {
    cacheDir.create({ intermediates: true, idempotent: true });
  }
  const dest = new File(cacheDir, `${createDeviceUuid()}.jpg`);
  const src = new File(sourceUri);
  src.copy(dest);
  return dest.uri;
}

export async function doesReceiptFileExist(path: string): Promise<boolean> {
  try {
    if (!path) return false;
    return new File(path).exists;
  } catch {
    return false;
  }
}

export async function deleteReceiptFile(path: string): Promise<void> {
  try {
    if (!path) return;
    const f = new File(path);
    if (f.exists) {
      f.delete();
    }
  } catch {
    // ignore
  }
}

export async function shareReceiptFile(path: string, _message: string): Promise<void> {
  if (!path) return;
  const f = new File(path);
  if (!f.exists) return;
  const available = await Sharing.isAvailableAsync();
  if (available) {
    await Sharing.shareAsync(path, {
      dialogTitle: 'Remedial Zone — payment proof (share to Telegram)',
    });
  }
}
