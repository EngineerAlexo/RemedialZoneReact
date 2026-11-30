import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { FirebaseAuthService } from '../services/firebaseAuthService';
import { FirestoreService, UserAccountStatus } from '../services/firestoreService';
import { DeviceService } from '../services/deviceService';
import { UserSecurityService } from '../services/userSecurityService';
import { LoginGuard } from '../services/loginGuard';
import { UserSessionState } from '../services/userSessionState';
import { UserSessionMonitorService } from '../services/userSessionMonitorService';

process.env.EXPO_PUBLIC_FIREBASE_API_KEY = 'test-api-key';
process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID = 'remedialcontrol';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(),
  getItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => '11111111-2222-3333-4444-555555555555'),
}));

jest.mock('@react-native-community/netinfo', () => ({
  fetch: jest.fn(),
}));

const mockedStorage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;
const mockedSecure = SecureStore as jest.Mocked<typeof SecureStore>;
const mockedNetInfo = NetInfo as jest.Mocked<typeof NetInfo>;

describe('Phase 2 Services Parity', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.useRealTimers();
  });

  describe('FirebaseAuthService', () => {
    it('sends exact signUp REST payload and parses localId + idToken', async () => {
      const fetchMock = jest.fn().mockResolvedValue({
        status: 200,
        text: async () => JSON.stringify({ localId: 'uid-1', idToken: 'tok-1' }),
      });
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const svc = new FirebaseAuthService();
      const res = await svc.registerAsync('a@b.com', 'secret12');

      expect(res).toEqual({
        success: true,
        uid: 'uid-1',
        idToken: 'tok-1',
        errorMessage: '',
      });
      expect(fetchMock).toHaveBeenCalledWith(
        'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=test-api-key',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: 'a@b.com',
            password: 'secret12',
            returnSecureToken: true,
          }),
        },
      );
    });

    it('sends exact signInWithPassword REST payload and parses Firebase error message', async () => {
      const fetchMock = jest.fn().mockResolvedValue({
        status: 400,
        text: async () => JSON.stringify({ error: { message: 'INVALID_PASSWORD' } }),
      });
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const svc = new FirebaseAuthService();
      const res = await svc.loginAsync('a@b.com', 'wrong');

      expect(res).toEqual({
        success: false,
        uid: '',
        idToken: '',
        errorMessage: 'INVALID_PASSWORD',
      });
      expect(fetchMock).toHaveBeenCalledWith(
        'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=test-api-key',
        expect.objectContaining({ method: 'POST' }),
      );
    });
  });

  describe('FirestoreService', () => {
    it('createUserDocumentAsync sends exact Firestore PATCH document body', async () => {
      const fetchMock = jest.fn().mockResolvedValue({ status: 200 });
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const svc = new FirestoreService();
      const ok = await svc.createUserDocumentAsync('uid-123', 'a@b.com', {
        invitationBy: 'ABDII SABAA',
        stream: 'social',
        idToken: 'id-tok',
      });

      expect(ok).toBe(true);
      expect(fetchMock).toHaveBeenCalledWith(
        'https://firestore.googleapis.com/v1/projects/remedialcontrol/databases/(default)/documents/users/uid-123?key=test-api-key',
        expect.objectContaining({
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer id-tok',
          },
        }),
      );

      const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body as string) as {
        fields: Record<string, Record<string, unknown>>;
      };
      expect(sentBody.fields.email).toEqual({ stringValue: 'a@b.com' });
      expect(sentBody.fields.isApproved).toEqual({ booleanValue: false });
      expect(sentBody.fields.role).toEqual({ stringValue: 'user' });
      expect(sentBody.fields.stream).toEqual({ stringValue: 'social' });
      expect(sentBody.fields.invitationBy).toEqual({ stringValue: 'ABDII SABAA' });
      expect(sentBody.fields.invitationCode).toEqual({ stringValue: 'ABDII SABAA' });
    });

    it('getUserDocumentWithDetailsAsync maps 403, 404, and 200 correctly', async () => {
      const svc = new FirestoreService();

      globalThis.fetch = jest.fn().mockResolvedValue({ status: 403 }) as unknown as typeof fetch;
      expect((await svc.getUserDocumentWithDetailsAsync('u1')).isPermissionDenied).toBe(true);

      globalThis.fetch = jest.fn().mockResolvedValue({ status: 404 }) as unknown as typeof fetch;
      expect((await svc.getUserDocumentWithDetailsAsync('u1')).isNotFound).toBe(true);

      globalThis.fetch = jest.fn().mockResolvedValue({
        status: 200,
        json: async () => ({
          fields: {
            email: { stringValue: 'stu@test.com' },
            isApproved: { booleanValue: true },
            role: { stringValue: 'user' },
            stream: { stringValue: 'natural' },
          },
        }),
      }) as unknown as typeof fetch;

      const res = await svc.getUserDocumentWithDetailsAsync('u1', { idToken: 'tok' });
      expect(res.user?.email).toBe('stu@test.com');
      expect(res.user?.isApproved).toBe(true);
      expect(res.user?.stream).toBe('natural');
    });

    it('checkUserAccountStatusAsync maps 404, approved, notApproved, and errors', async () => {
      const svc = new FirestoreService();

      globalThis.fetch = jest.fn().mockResolvedValue({ status: 404 }) as unknown as typeof fetch;
      expect(await svc.checkUserAccountStatusAsync('u1')).toBe(UserAccountStatus.deleted);

      globalThis.fetch = jest.fn().mockResolvedValue({
        status: 200,
        json: async () => ({ fields: { isApproved: { booleanValue: false } } }),
      }) as unknown as typeof fetch;
      expect(await svc.checkUserAccountStatusAsync('u1')).toBe(UserAccountStatus.notApproved);

      globalThis.fetch = jest.fn().mockResolvedValue({
        status: 200,
        json: async () => ({ fields: { isApproved: { booleanValue: true } } }),
      }) as unknown as typeof fetch;
      expect(await svc.checkUserAccountStatusAsync('u1')).toBe(UserAccountStatus.approved);

      globalThis.fetch = jest.fn().mockResolvedValue({ status: 403 }) as unknown as typeof fetch;
      expect(await svc.checkUserAccountStatusAsync('u1')).toBe(UserAccountStatus.networkError);
    });
  });

  describe('DeviceService, UserSecurityService (Option A), & LoginGuard', () => {
    it('DeviceService persists stripped UUID v4 in AsyncStorage', async () => {
      mockedStorage.getItem.mockResolvedValueOnce(null);
      const svc = new DeviceService();
      const id = await svc.getDeviceIdAsync();
      expect(id).toBe('11111111222233334444555555555555');
      expect(Crypto.randomUUID).toHaveBeenCalledTimes(1);
      expect(mockedStorage.setItem).toHaveBeenCalledWith(
        'device_unique_id',
        '11111111222233334444555555555555',
      );
    });

    it('DeviceService falls back to RFC4122 v4 hex when Crypto.randomUUID throws (HTTP LAN)', async () => {
      mockedStorage.getItem.mockResolvedValueOnce(null);
      (Crypto.randomUUID as jest.Mock).mockImplementationOnce(() => {
        throw new TypeError('crypto.randomUUID is not a function');
      });

      const svc = new DeviceService();
      const id = await svc.getDeviceIdAsync();
      expect(id).toMatch(/^[0-9a-f]{12}4[0-9a-f]{3}[89ab][0-9a-f]{15}$/);
      expect(mockedStorage.setItem).toHaveBeenCalledWith('device_unique_id', id);
    });

    it('performs one-time migratedToV2 rebind when deviceId differs and migratedToV2 is absent', async () => {
      mockedStorage.getItem.mockResolvedValue('new-rn-device-id');
      const fetchMock = jest
        .fn()
        .mockResolvedValueOnce({
          status: 200,
          text: async () =>
            JSON.stringify({
              fields: {
                isApproved: { booleanValue: true },
                deviceId: { stringValue: 'old-flutter-device-id' },
              },
            }),
        })
        .mockResolvedValueOnce({ status: 200 });
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const sec = new UserSecurityService();
      const ok = await sec.validateDeviceAsync('uid-1');
      expect(ok).toBe(true);

      expect(fetchMock).toHaveBeenCalledTimes(2);
      const patchUrl = fetchMock.mock.calls[1][0] as string;
      const patchBody = JSON.parse(fetchMock.mock.calls[1][1].body as string) as {
        fields: Record<string, Record<string, unknown>>;
      };
      expect(patchUrl).toContain('updateMask.fieldPaths=migratedToV2');
      expect(patchBody.fields.deviceId).toEqual({ stringValue: 'new-rn-device-id' });
      expect(patchBody.fields.migratedToV2).toEqual({ booleanValue: true });
      expect(patchBody.fields.previousDeviceId).toEqual({
        stringValue: 'old-flutter-device-id',
      });
      expect(patchBody.fields.migratedToV2At?.timestampValue).toBeDefined();
    });

    it('blocks mismatched device when migratedToV2 is already true', async () => {
      mockedStorage.getItem.mockResolvedValue('another-device-id');
      globalThis.fetch = jest.fn().mockResolvedValueOnce({
        status: 200,
        text: async () =>
          JSON.stringify({
            fields: {
              isApproved: { booleanValue: true },
              deviceId: { stringValue: 'bound-v2-device-id' },
              migratedToV2: { booleanValue: true },
            },
          }),
      }) as unknown as typeof fetch;

      const sec = new UserSecurityService();
      const ok = await sec.validateDeviceAsync('uid-1');
      expect(ok).toBe(false);
    });

    it('LoginGuard denies when unapproved and allows when approved + valid device', async () => {
      const mockSec = {
        checkApprovalAsync: jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
        validateDeviceAsync: jest.fn().mockResolvedValueOnce(true),
        registerDeviceAsync: jest.fn().mockResolvedValueOnce(undefined),
      } as unknown as UserSecurityService;

      const guard = new LoginGuard(mockSec);
      expect(await guard.validateUserAccess('u1')).toBe(false);
      expect(await guard.validateUserAccess('u1')).toBe(true);
      expect(mockSec.registerDeviceAsync).toHaveBeenCalledWith('u1');
    });
  });

  describe('UserSessionState & UserSessionMonitorService', () => {
    it('stores remembered password in SecureStore and clears on clearRememberCredentials', async () => {
      await UserSessionState.setRememberPassword('pw123');
      expect(mockedSecure.setItemAsync).toHaveBeenCalledWith('RememberPassword', 'pw123');

      await UserSessionState.clearUserSession({ clearRememberCredentials: true });
      expect(mockedStorage.setItem).toHaveBeenCalledWith('IsLoggedIn', 'false');
      expect(mockedStorage.removeItem).toHaveBeenCalledWith('CurrentUser');
      expect(mockedStorage.removeItem).toHaveBeenCalledWith('CurrentUserUid');
      expect(mockedSecure.deleteItemAsync).toHaveBeenCalledWith('RememberPassword');
    });

    it('polls every 10s and invokes onRevokeAccess when account is disabled', async () => {
      jest.useFakeTimers();
      mockedStorage.getItem.mockImplementation(async (k) => (k === 'IsLoggedIn' ? 'true' : null));
      mockedNetInfo.fetch.mockResolvedValue({ isConnected: true } as never);

      const mockFirestore = {
        checkUserAccountStatusAsync: jest
          .fn()
          .mockResolvedValueOnce(UserAccountStatus.approved)
          .mockResolvedValueOnce(UserAccountStatus.notApproved),
      } as unknown as FirestoreService;

      const revokeSpy = jest.fn();
      UserSessionMonitorService.onRevokeAccess = revokeSpy;

      const monitor = new UserSessionMonitorService(mockFirestore);
      monitor.startMonitoring('uid-9');

      for (let i = 0; i < 8; i++) await Promise.resolve();
      expect(revokeSpy).not.toHaveBeenCalled();

      await jest.advanceTimersByTimeAsync(10000);
      for (let i = 0; i < 8; i++) await Promise.resolve();

      expect(revokeSpy).toHaveBeenCalledWith(
        'Access Denied',
        'Your account has been rejected or disabled by admin.',
      );
      monitor.stopMonitoring();
      UserSessionMonitorService.onRevokeAccess = null;
    });
  });
});
