import { FirebaseConfig } from '../config/firebaseConfig';
import { FirestoreFields } from '../models/userModel';
import { DeviceService } from './deviceService';

export class UserSecurityService {
  private readonly deviceService: DeviceService;

  private get usersBaseUrl(): string {
    return `https://firestore.googleapis.com/v1/projects/${FirebaseConfig.projectId}/databases/(default)/documents/users`;
  }

  constructor(deviceService?: DeviceService) {
    this.deviceService = deviceService ?? new DeviceService();
  }

  async checkApprovalAsync(userId: string): Promise<boolean> {
    try {
      const doc = await this._getUserDocumentAsync(userId);
      const fields = doc?.fields;
      if (!fields) return false;
      return fields.isApproved?.booleanValue === true;
    } catch {
      return false;
    }
  }

  /**
   * Mirrors Flutter validateDeviceAsync plus Allowed Deviation #2 (Option A):
   * On first login in v2 (migratedToV2 !== true), if stored deviceId differs,
   * accept the new deviceId once, set migratedToV2 = true with a UTC timestamp,
   * and enforce the lock normally on subsequent logins.
   */
  async validateDeviceAsync(userId: string): Promise<boolean> {
    try {
      const doc = await this._getUserDocumentAsync(userId);
      const fields = doc?.fields;
      if (!fields) return false;

      const firestoreDeviceId = fields.deviceId?.stringValue
        ? String(fields.deviceId.stringValue)
        : null;
      if (firestoreDeviceId === null || firestoreDeviceId.trim().length === 0) {
        return true;
      }

      const currentDeviceId = await this.deviceService.getDeviceIdAsync();
      if (firestoreDeviceId.toLowerCase() === currentDeviceId.toLowerCase()) {
        return true;
      }

      // Option A one-time migration rebind when migratedToV2 is false or absent
      const migratedToV2 = fields.migratedToV2?.booleanValue === true;
      if (!migratedToV2) {
        return await this._performOneTimeV2RebindAsync(userId, currentDeviceId, firestoreDeviceId);
      }

      return false;
    } catch {
      return false;
    }
  }

  async registerDeviceAsync(userId: string): Promise<void> {
    try {
      const doc = await this._getUserDocumentAsync(userId);
      const fields = doc?.fields;
      if (!fields) return;

      const firestoreDeviceId = fields.deviceId?.stringValue
        ? String(fields.deviceId.stringValue)
        : null;
      if (firestoreDeviceId !== null && firestoreDeviceId.trim().length > 0) {
        return;
      }

      const currentDeviceId = await this.deviceService.getDeviceIdAsync();
      const nowIso = new Date().toISOString();
      const requestUrl =
        `${this.usersBaseUrl}/${userId}?key=${FirebaseConfig.apiKey}` +
        '&updateMask.fieldPaths=deviceId&updateMask.fieldPaths=migratedToV2&updateMask.fieldPaths=migratedToV2At';

      const payload = {
        fields: {
          deviceId: { stringValue: currentDeviceId },
          migratedToV2: { booleanValue: true },
          migratedToV2At: { timestampValue: nowIso },
        },
      };

      await fetch(requestUrl, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch {
      // Matches legacy fire-and-forget swallow
    }
  }

  private async _performOneTimeV2RebindAsync(
    userId: string,
    newDeviceId: string,
    previousDeviceId: string,
  ): Promise<boolean> {
    try {
      const nowIso = new Date().toISOString();
      const requestUrl =
        `${this.usersBaseUrl}/${userId}?key=${FirebaseConfig.apiKey}` +
        '&updateMask.fieldPaths=deviceId' +
        '&updateMask.fieldPaths=migratedToV2' +
        '&updateMask.fieldPaths=migratedToV2At' +
        '&updateMask.fieldPaths=previousDeviceId';

      const payload = {
        fields: {
          deviceId: { stringValue: newDeviceId },
          migratedToV2: { booleanValue: true },
          migratedToV2At: { timestampValue: nowIso },
          previousDeviceId: { stringValue: previousDeviceId },
        },
      };

      const response = await fetch(requestUrl, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      return response.status >= 200 && response.status < 300;
    } catch {
      return false;
    }
  }

  private async _getUserDocumentAsync(
    userId: string,
  ): Promise<{ fields?: FirestoreFields } | null> {
    if (userId.trim().length === 0) return null;

    const requestUrl = `${this.usersBaseUrl}/${userId}?key=${FirebaseConfig.apiKey}`;
    const response = await fetch(requestUrl, { method: 'GET' });
    if (response.status < 200 || response.status >= 300) {
      return null;
    }

    const body = await response.text();
    if (body.trim().length === 0) return null;
    return JSON.parse(body) as { fields?: FirestoreFields } | null;
  }
}
