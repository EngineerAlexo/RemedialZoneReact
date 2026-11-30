import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import * as Clipboard from 'expo-clipboard';
import { ChallengeModel, ChallengeSubmissionModel } from '../models/challengeModel';
import { ChallengeService } from '../services/challengeService';
import { openExternalUrl } from '../services/externalLinks';
import { PaymentTelegramHelper } from '../services/paymentTelegramHelper';
import { PaymentVerificationQueue } from '../services/paymentVerificationQueue';

process.env.EXPO_PUBLIC_FIREBASE_API_KEY = 'test-api-key';
process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID = 'remedialcontrol';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

jest.mock('@react-native-community/netinfo', () => ({
  fetch: jest.fn(),
}));

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(),
}));

jest.mock('../services/externalLinks', () => ({
  openExternalUrl: jest.fn(),
}));

jest.mock('../services/paymentShare', () => ({
  doesReceiptFileExist: jest.fn().mockResolvedValue(true),
  deleteReceiptFile: jest.fn().mockResolvedValue(undefined),
  shareReceiptFile: jest.fn().mockResolvedValue(undefined),
  copyReceiptToPrivateCache: jest.fn(),
}));

const mockedStorage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;
const mockedNetInfo = NetInfo as jest.Mocked<typeof NetInfo>;

describe('Phase 5 Challenges & Payment Parity', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('ChallengeModel & ChallengeService', () => {
    it('infers natural/social/both stream from title when stream field is absent', () => {
      const bio = ChallengeModel.fromFirestore('c1', {
        title: { stringValue: 'Biology Unit 1' },
      });
      const hist = ChallengeModel.fromFirestore('c2', {
        title: { stringValue: 'History Midterm' },
      });
      const eng = ChallengeModel.fromFirestore('c3', {
        title: { stringValue: 'English Grammar' },
      });
      expect(bio.stream).toBe('natural');
      expect(hist.stream).toBe('social');
      expect(eng.stream).toBe('both');
    });

    it('submits answers to challenge_submissions/{challengeId}_{uid} with exact Firestore fields', async () => {
      const fetchMock = jest.fn().mockResolvedValue({ status: 200 });
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const svc = new ChallengeService();
      const sub = new ChallengeSubmissionModel({
        challengeId: 'chal-1',
        uid: 'stu@test.com',
        userEmail: 'stu@test.com',
        answers: [1, 0, -1],
        score: 2,
        totalQuestions: 3,
        submittedAt: new Date('2026-11-27T12:00:00Z'),
      });

      const ok = await svc.submitChallengeAnswersAsync(sub);
      expect(ok).toBe(true);
      expect(fetchMock).toHaveBeenCalledWith(
        'https://firestore.googleapis.com/v1/projects/remedialcontrol/databases/(default)/documents/challenge_submissions/chal-1_stu@test.com?key=test-api-key',
        expect.objectContaining({ method: 'PATCH' }),
      );
      const sent = JSON.parse(fetchMock.mock.calls[0][1].body as string) as {
        fields: Record<string, unknown>;
      };
      expect(sent.fields.score).toEqual({ integerValue: '2' });
      expect(sent.fields.totalQuestions).toEqual({ integerValue: '3' });
      expect(sent.fields.answers).toEqual({
        arrayValue: {
          values: [{ integerValue: '1' }, { integerValue: '0' }, { integerValue: '-1' }],
        },
      });
    });

    it('getActiveChallengesAsync queries challenges where isActive == true', async () => {
      const fetchMock = jest.fn().mockResolvedValue({
        status: 200,
        text: async () =>
          JSON.stringify([
            {
              document: {
                name: 'projects/remedialcontrol/databases/(default)/documents/challenges/c-100',
                fields: {
                  title: { stringValue: 'Physics Quiz' },
                  isActive: { booleanValue: true },
                  questions: { arrayValue: { values: [] } },
                },
              },
            },
          ]),
      });
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const svc = new ChallengeService();
      const list = await svc.getActiveChallengesAsync();
      expect(list).toHaveLength(1);
      expect(list[0].id).toBe('c-100');
      expect(list[0].stream).toBe('natural');
    });
  });

  describe('PaymentTelegramHelper & PaymentVerificationQueue', () => {
    it('composeMessage formats email and transactionId identically to Flutter', () => {
      expect(PaymentTelegramHelper.composeMessage('a@b.com', 'FT123')).toBe(
        'Remedial Zone\n\nPlease verify my payment.\nTransaction ID: FT123\nEmail: a@b.com',
      );
      expect(PaymentTelegramHelper.composeMessage(null, null)).toBe(
        'Remedial Zone\n\nPlease verify my payment.',
      );
    });

    it('sendToTelegramAsync copies message and opens t.me URL without @ prefix', async () => {
      await PaymentTelegramHelper.sendToTelegramAsync('@codecraftethiopia', 'Hello', null);
      expect(Clipboard.setStringAsync).toHaveBeenCalledWith('Hello');
      expect(openExternalUrl).toHaveBeenCalledWith('https://t.me/codecraftethiopia?text=Hello');
    });

    it('PaymentVerificationQueue enqueues and flushes when online', async () => {
      const payload = {
        recipientUsername: 'codecraftethiopia',
        transactionId: 'TX99',
        emailHint: 'user@mail.com',
        screenshotFullPath: null,
      };
      await PaymentVerificationQueue.enqueueAsync(payload);
      expect(mockedStorage.setItem).toHaveBeenCalledWith(
        'payment_verify_pending_json',
        JSON.stringify(payload),
      );

      mockedNetInfo.fetch.mockResolvedValue({ isConnected: true } as never);
      mockedStorage.getItem.mockResolvedValue(JSON.stringify(payload));
      await PaymentVerificationQueue.tryFlushPendingAsync();

      expect(openExternalUrl).toHaveBeenCalledWith(
        expect.stringContaining('https://t.me/codecraftethiopia?text='),
      );
      expect(mockedStorage.removeItem).toHaveBeenCalledWith('payment_verify_pending_json');
    });
  });
});
