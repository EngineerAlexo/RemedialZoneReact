export async function openExternalUrl(url: string): Promise<void> {
  if (typeof window === 'undefined') return;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    window.open(trimmed, '_blank', 'noopener,noreferrer');
  } else {
    window.location.href = trimmed;
  }
}
