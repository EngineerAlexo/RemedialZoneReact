import { FirebaseConfig } from '../config/firebaseConfig';
import { ChallengeModel, ChallengeSubmissionModel } from '../models/challengeModel';
import { FirestoreFields } from '../models/userModel';
import { createDeviceUuid } from './deviceService';

export interface NotificationItem {
  title: string;
  body: string;
  createdAt: string;
}

function formatUuidWithHyphens(hex32: string): string {
  if (hex32.length !== 32) return hex32;
  return `${hex32.slice(0, 8)}-${hex32.slice(8, 12)}-${hex32.slice(12, 16)}-${hex32.slice(16, 20)}-${hex32.slice(20)}`;
}

export class ChallengeService {
  private get challengesBaseUrl(): string {
    return `https://firestore.googleapis.com/v1/projects/${FirebaseConfig.projectId}/databases/(default)/documents/challenges`;
  }

  private get submissionsBaseUrl(): string {
    return `https://firestore.googleapis.com/v1/projects/${FirebaseConfig.projectId}/databases/(default)/documents/challenge_submissions`;
  }

  private get notificationsBaseUrl(): string {
    return `https://firestore.googleapis.com/v1/projects/${FirebaseConfig.projectId}/databases/(default)/documents/notifications`;
  }

  private get runQueryUrl(): string {
    return `https://firestore.googleapis.com/v1/projects/${FirebaseConfig.projectId}/databases/(default)/documents:runQuery?key=${FirebaseConfig.apiKey}`;
  }

  async getActiveChallengesAsync(): Promise<ChallengeModel[]> {
    try {
      const payload = {
        structuredQuery: {
          from: [{ collectionId: 'challenges' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'isActive' },
              op: 'EQUAL',
              value: { booleanValue: true },
            },
          },
        },
      };
      return await this._runChallengeQueryAsync(payload);
    } catch {
      return [];
    }
  }

  async getAllChallengesAdminAsync(): Promise<ChallengeModel[]> {
    try {
      const payload = {
        structuredQuery: {
          from: [{ collectionId: 'challenges' }],
        },
      };
      return await this._runChallengeQueryAsync(payload);
    } catch {
      return [];
    }
  }

  async getChallengeByIdAsync(challengeId: string): Promise<ChallengeModel | null> {
    try {
      if (challengeId.trim().length === 0) return null;
      const url = `${this.challengesBaseUrl}/${challengeId}?key=${FirebaseConfig.apiKey}`;
      const response = await fetch(url, { method: 'GET' });
      if (response.status < 200 || response.status >= 300) {
        return null;
      }
      const doc = (await response.json()) as { fields?: FirestoreFields };
      return ChallengeModel.fromFirestore(challengeId, doc.fields);
    } catch {
      return null;
    }
  }

  async createChallengeAsync(challenge: ChallengeModel): Promise<boolean> {
    try {
      const id = challenge.id.length > 0 ? challenge.id : formatUuidWithHyphens(createDeviceUuid());
      const url = `${this.challengesBaseUrl}/${id}?key=${FirebaseConfig.apiKey}`;
      const response = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(challenge.toFirestoreFields()),
      });
      return response.status >= 200 && response.status < 300;
    } catch {
      return false;
    }
  }

  async updateChallengeAsync(challenge: ChallengeModel): Promise<boolean> {
    try {
      const url = `${this.challengesBaseUrl}/${challenge.id}?key=${FirebaseConfig.apiKey}`;
      const response = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(challenge.toFirestoreFields()),
      });
      return response.status >= 200 && response.status < 300;
    } catch {
      return false;
    }
  }

  async deleteChallengeAsync(challengeId: string): Promise<boolean> {
    try {
      if (challengeId.trim().length === 0) return false;
      const url = `${this.challengesBaseUrl}/${challengeId}?key=${FirebaseConfig.apiKey}`;
      const response = await fetch(url, { method: 'DELETE' });
      return response.status >= 200 && response.status < 300;
    } catch {
      return false;
    }
  }

  async getSubmissionAsync(
    challengeId: string,
    uid: string,
  ): Promise<ChallengeSubmissionModel | null> {
    try {
      if (challengeId.trim().length === 0 || uid.trim().length === 0) return null;
      const docId = `${challengeId}_${uid}`;
      const url = `${this.submissionsBaseUrl}/${docId}?key=${FirebaseConfig.apiKey}`;
      const response = await fetch(url, { method: 'GET' });
      if (response.status < 200 || response.status >= 300) {
        return null;
      }
      const doc = (await response.json()) as { fields?: FirestoreFields };
      return ChallengeSubmissionModel.fromFirestore(docId, doc.fields);
    } catch {
      return null;
    }
  }

  async submitChallengeAnswersAsync(submission: ChallengeSubmissionModel): Promise<boolean> {
    try {
      const docId = `${submission.challengeId}_${submission.uid}`;
      const url = `${this.submissionsBaseUrl}/${docId}?key=${FirebaseConfig.apiKey}`;
      const response = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(submission.toFirestoreFields()),
      });
      return response.status >= 200 && response.status < 300;
    } catch {
      return false;
    }
  }

  async getSubmissionsForChallengeAsync(challengeId: string): Promise<ChallengeSubmissionModel[]> {
    try {
      const payload = {
        structuredQuery: {
          from: [{ collectionId: 'challenge_submissions' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'challengeId' },
              op: 'EQUAL',
              value: { stringValue: challengeId },
            },
          },
        },
      };

      const results: ChallengeSubmissionModel[] = [];
      const response = await fetch(this.runQueryUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (response.status < 200 || response.status >= 300) {
        return results;
      }

      const body = await response.text();
      if (body.trim().length === 0) return results;
      const list = JSON.parse(body) as unknown;
      if (Array.isArray(list)) {
        for (const item of list) {
          const doc = (item as { document?: { name?: string; fields?: FirestoreFields } })
            ?.document;
          if (doc) {
            const id = this._extractId(doc.name ?? '');
            results.push(ChallengeSubmissionModel.fromFirestore(id, doc.fields));
          }
        }
      }
      results.sort((a, b) => b.score - a.score);
      return results;
    } catch {
      return [];
    }
  }

  async getRecentNotificationsAsync(): Promise<NotificationItem[]> {
    try {
      const payload = {
        structuredQuery: {
          from: [{ collectionId: 'notifications' }],
          orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'DESCENDING' }],
          limit: 20,
        },
      };

      const results: NotificationItem[] = [];
      const response = await fetch(this.runQueryUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (response.status < 200 || response.status >= 300) {
        return results;
      }

      const body = await response.text();
      if (body.trim().length === 0) return results;
      const list = JSON.parse(body) as unknown;
      if (Array.isArray(list)) {
        for (const item of list) {
          const doc = (item as { document?: { fields?: FirestoreFields } })?.document;
          if (doc) {
            const fields = doc.fields ?? {};
            results.push({
              title: fields.title?.stringValue ? String(fields.title.stringValue) : 'Notification',
              body: fields.body?.stringValue ? String(fields.body.stringValue) : '',
              createdAt: fields.createdAt?.timestampValue
                ? String(fields.createdAt.timestampValue)
                : '',
            });
          }
        }
      }
      return results;
    } catch {
      return [];
    }
  }

  async sendNotificationBroadcastAsync(title: string, bodyText: string): Promise<boolean> {
    try {
      const id = formatUuidWithHyphens(createDeviceUuid());
      const url = `${this.notificationsBaseUrl}/${id}?key=${FirebaseConfig.apiKey}`;
      const payload = {
        fields: {
          title: { stringValue: title },
          body: { stringValue: bodyText },
          createdAt: { timestampValue: new Date().toISOString() },
        },
      };

      const response = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      return response.status >= 200 && response.status < 300;
    } catch {
      return false;
    }
  }

  private async _runChallengeQueryAsync(
    payload: Record<string, unknown>,
  ): Promise<ChallengeModel[]> {
    const results: ChallengeModel[] = [];
    try {
      const response = await fetch(this.runQueryUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (response.status < 200 || response.status >= 300) {
        return results;
      }

      const body = await response.text();
      if (body.trim().length === 0) return results;
      const list = JSON.parse(body) as unknown;
      if (Array.isArray(list)) {
        for (const item of list) {
          const doc = (item as { document?: { name?: string; fields?: FirestoreFields } })
            ?.document;
          if (doc) {
            const id = this._extractId(doc.name ?? '');
            results.push(ChallengeModel.fromFirestore(id, doc.fields));
          }
        }
      }
      return results;
    } catch {
      return results;
    }
  }

  private _extractId(docName: string): string {
    if (docName.length === 0) return '';
    const prefix = '/challenges/';
    const idx = docName.lastIndexOf(prefix);
    if (idx < 0) {
      const lastSlash = docName.lastIndexOf('/');
      return lastSlash >= 0 ? docName.slice(lastSlash + 1) : docName;
    }
    return docName.slice(idx + prefix.length);
  }
}
