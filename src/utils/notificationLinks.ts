export interface NotificationBodySegment {
  text: string;
  isUrl: boolean;
  launchUrl?: string;
}

export interface ParsedNotificationBody {
  segments: NotificationBodySegment[];
  firstUrl: string | null;
}

const TRAILING_PUNCTUATION = new Set(['.', ',', ')', ']', ';', '"', "'"]);

export function stripTrailingPunctuation(raw: string): { clean: string; trailing: string } {
  let clean = raw.trim();
  while (clean.length > 0 && TRAILING_PUNCTUATION.has(clean[clean.length - 1])) {
    clean = clean.slice(0, -1);
  }
  const trailing = raw.slice(clean.length);
  return { clean, trailing };
}

export function normalizeLaunchUrl(rawUrl: string): string {
  const { clean } = stripTrailingPunctuation(rawUrl);
  if (!/^https?:\/\//i.test(clean)) {
    return `https://${clean}`;
  }
  return clean;
}

export function parseNotificationBody(body: string): ParsedNotificationBody {
  const regex = /(https?:\/\/[^\s]+|t\.me\/[^\s]+|www\.[^\s]+)/gi;
  const segments: NotificationBodySegment[] = [];
  let lastIndex = 0;
  let firstUrl: string | null = null;

  for (const match of body.matchAll(regex)) {
    const start = match.index ?? 0;
    const rawUrl = match[0];

    if (start > lastIndex) {
      segments.push({ text: body.slice(lastIndex, start), isUrl: false });
    }

    const { clean, trailing } = stripTrailingPunctuation(rawUrl);
    if (firstUrl === null && clean.length > 0) {
      firstUrl = clean;
    }

    segments.push({
      text: clean,
      isUrl: true,
      launchUrl: normalizeLaunchUrl(clean),
    });

    if (trailing.length > 0) {
      segments.push({ text: trailing, isUrl: false });
    }

    lastIndex = start + rawUrl.length;
  }

  if (lastIndex < body.length) {
    segments.push({ text: body.slice(lastIndex), isUrl: false });
  }

  if (segments.length === 0) {
    segments.push({ text: body, isUrl: false });
  }

  return { segments, firstUrl };
}
