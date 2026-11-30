import type { ConfirmOptions } from './appAlert';

export function showAlert(title: string, message: string, onOk?: () => void): void {
  if (typeof window !== 'undefined' && typeof window.alert === 'function') {
    window.alert(title ? `${title}\n\n${message}` : message);
  }
  onOk?.();
}

export async function showConfirm(
  title: string,
  message: string,
  _options?: ConfirmOptions,
): Promise<boolean> {
  if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
    return window.confirm(title ? `${title}\n\n${message}` : message);
  }
  return false;
}
