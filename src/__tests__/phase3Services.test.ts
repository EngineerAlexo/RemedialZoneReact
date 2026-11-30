import { createCancelToken, formatBytes } from '../services/coursePdfTypes';
import { ChallengeService } from '../services/challengeService';
import { normalizeLaunchUrl, parseNotificationBody } from '../utils/notificationLinks';

process.env.EXPO_PUBLIC_FIREBASE_API_KEY = 'test-api-key';
process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID = 'remedialcontrol';

describe('Phase 3 Utilities & Services Parity', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.clearAllMocks();
  });

  describe('CoursePdfTypes helpers', () => {
    it('formats byte sizes consistently with Flutter CoursePdfService', () => {
      expect(formatBytes(0)).toBeNull();
      expect(formatBytes(512)).toBe('512 B');
      expect(formatBytes(2048)).toBe('2.0 KB');
      expect(formatBytes(14.2 * 1024 * 1024)).toBe('14.2 MB');
    });

    it('CancelToken notifies subscribers and sets isCancelled', () => {
      const token = createCancelToken();
      const listener = jest.fn();
      token.onCancel(listener);
      expect(token.isCancelled).toBe(false);
      token.cancel();
      expect(token.isCancelled).toBe(true);
      expect(listener).toHaveBeenCalledTimes(1);
    });
  });

  describe('Notification Link Parsing (1:1 home_page.dart parity)', () => {
    it('extracts http, https, t.me, and www URLs and strips trailing punctuation', () => {
      const parsed = parseNotificationBody(
        'Join t.me/remedialszone, or visit https://example.com/quiz). Also check www.test.org.',
      );
      expect(parsed.firstUrl).toBe('t.me/remedialszone');
      const urlSegs = parsed.segments.filter((s) => s.isUrl);
      expect(urlSegs).toEqual([
        { text: 't.me/remedialszone', isUrl: true, launchUrl: 'https://t.me/remedialszone' },
        {
          text: 'https://example.com/quiz',
          isUrl: true,
          launchUrl: 'https://example.com/quiz',
        },
        { text: 'www.test.org', isUrl: true, launchUrl: 'https://www.test.org' },
      ]);
      expect(normalizeLaunchUrl('t.me/remedialszone!')).toBe('https://t.me/remedialszone!');
    });

    it('returns plain text segment when no URLs are present', () => {
      const parsed = parseNotificationBody('Exam starts tomorrow at 8:00 AM.');
      expect(parsed.firstUrl).toBeNull();
      expect(parsed.segments).toEqual([{ text: 'Exam starts tomorrow at 8:00 AM.', isUrl: false }]);
    });
  });

  describe('ChallengeService.getRecentNotificationsAsync', () => {
    it('sends exact Firestore runQuery payload ordered by createdAt DESC limit 20', async () => {
      const fetchMock = jest.fn().mockResolvedValue({
        status: 200,
        text: async () =>
          JSON.stringify([
            {
              document: {
                fields: {
                  title: { stringValue: 'Notice 1' },
                  body: { stringValue: 'See t.me/remedialszone' },
                  createdAt: { timestampValue: '2026-11-27T10:00:00Z' },
                },
              },
            },
          ]),
      });
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const svc = new ChallengeService();
      const notifs = await svc.getRecentNotificationsAsync();

      expect(notifs).toEqual([
        {
          title: 'Notice 1',
          body: 'See t.me/remedialszone',
          createdAt: '2026-11-27T10:00:00Z',
        },
      ]);
      expect(fetchMock).toHaveBeenCalledWith(
        'https://firestore.googleapis.com/v1/projects/remedialcontrol/databases/(default)/documents:runQuery?key=test-api-key',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            structuredQuery: {
              from: [{ collectionId: 'notifications' }],
              orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'DESCENDING' }],
              limit: 20,
            },
          }),
        },
      );
    });
  });
});
