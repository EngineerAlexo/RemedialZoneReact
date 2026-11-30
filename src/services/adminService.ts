import { FirebaseConfig } from '../config/firebaseConfig';
import { FirestoreFields, UserModel } from '../models/userModel';

export interface BulkActionResult {
  successCount: number;
  failureCount: number;
  failedUids: string[];
  readonly isAllSuccessful: boolean;
}

function makeBulkResult(
  successCount: number,
  failureCount: number,
  failedUids: string[] = [],
): BulkActionResult {
  return {
    successCount,
    failureCount,
    failedUids,
    get isAllSuccessful() {
      return this.failureCount === 0;
    },
  };
}

export class AdminService {
  private get usersBaseUrl(): string {
    return `https://firestore.googleapis.com/v1/projects/${FirebaseConfig.projectId}/databases/(default)/documents/users`;
  }

  private get runQueryUrl(): string {
    return `https://firestore.googleapis.com/v1/projects/${FirebaseConfig.projectId}/databases/(default)/documents:runQuery?key=${FirebaseConfig.apiKey}`;
  }

  private get batchWriteUrl(): string {
    return `https://firestore.googleapis.com/v1/projects/${FirebaseConfig.projectId}/databases/(default)/documents:batchWrite?key=${FirebaseConfig.apiKey}`;
  }

  async getPendingUsersAsync(): Promise<UserModel[]> {
    try {
      const payload = {
        structuredQuery: {
          from: [{ collectionId: 'users' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'isApproved' },
              op: 'EQUAL',
              value: { booleanValue: false },
            },
          },
        },
      };
      return await this._runQueryAsync(payload);
    } catch {
      return [];
    }
  }

  async getAllUsersAsync(): Promise<UserModel[]> {
    try {
      const payload = {
        structuredQuery: {
          from: [{ collectionId: 'users' }],
        },
      };
      return await this._runQueryAsync(payload);
    } catch {
      return [];
    }
  }

  async getUserByIdAsync(userId: string): Promise<UserModel | null> {
    try {
      if (userId.trim().length === 0) return null;
      const requestUrl = `${this.usersBaseUrl}/${userId}?key=${FirebaseConfig.apiKey}`;
      const response = await fetch(requestUrl, { method: 'GET' });
      if (response.status < 200 || response.status >= 300) {
        return null;
      }
      const body = await response.text();
      if (body.trim().length === 0) return null;
      const doc = JSON.parse(body) as { name?: string; fields?: FirestoreFields } | null;
      return this._parseUserFromDocument(doc);
    } catch {
      return null;
    }
  }

  async approveUserAsync(userId: string): Promise<void> {
    await this._patchApprovalAsync(userId, true);
  }

  async rejectUserAsync(userId: string): Promise<void> {
    await this._patchApprovalAsync(userId, false);
  }

  async bulkApproveUsers(uids: string[]): Promise<BulkActionResult> {
    return this._bulkUpdateApproval(uids, true);
  }

  async bulkRejectUsers(uids: string[]): Promise<BulkActionResult> {
    return this._bulkUpdateApproval(uids, false);
  }

  private async _bulkUpdateApproval(
    uids: string[],
    isApproved: boolean,
  ): Promise<BulkActionResult> {
    const validUids = uids.filter((u) => u.trim().length > 0);
    if (validUids.length === 0) {
      return makeBulkResult(0, 0);
    }

    try {
      const writes = validUids.map((uid) => {
        const docPath = `projects/${FirebaseConfig.projectId}/databases/(default)/documents/users/${uid}`;
        return {
          update: {
            name: docPath,
            fields: {
              isApproved: { booleanValue: isApproved },
            },
          },
          updateMask: {
            fieldPaths: ['isApproved'],
          },
        };
      });

      const response = await fetch(this.batchWriteUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ writes }),
      });

      if (response.status >= 200 && response.status < 300) {
        const body = (await response.json()) as { status?: { code?: number }[] } | null;
        const statusList = body?.status;
        if (Array.isArray(statusList) && statusList.length > 0) {
          let successes = 0;
          let failures = 0;
          const failedUids: string[] = [];
          for (let i = 0; i < statusList.length && i < validUids.length; i += 1) {
            const code = statusList[i]?.code ?? 0;
            if (code === 0) {
              successes += 1;
            } else {
              failures += 1;
              failedUids.push(validUids[i]);
            }
          }
          return makeBulkResult(successes, failures, failedUids);
        }
        return makeBulkResult(validUids.length, 0);
      }
      return makeBulkResult(0, validUids.length, validUids);
    } catch {
      return makeBulkResult(0, validUids.length, validUids);
    }
  }

  async bulkDeleteUsers(uids: string[]): Promise<BulkActionResult> {
    const validUids = uids.filter((u) => u.trim().length > 0);
    if (validUids.length === 0) {
      return makeBulkResult(0, 0);
    }

    try {
      const writes = validUids.map((uid) => {
        const docPath = `projects/${FirebaseConfig.projectId}/databases/(default)/documents/users/${uid}`;
        return { delete: docPath };
      });

      const response = await fetch(this.batchWriteUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ writes }),
      });

      if (response.status >= 200 && response.status < 300) {
        const body = (await response.json()) as { status?: { code?: number }[] } | null;
        const statusList = body?.status;
        if (Array.isArray(statusList) && statusList.length > 0) {
          let successes = 0;
          let failures = 0;
          const failedUids: string[] = [];
          for (let i = 0; i < statusList.length && i < validUids.length; i += 1) {
            const code = statusList[i]?.code ?? 0;
            if (code === 0) {
              successes += 1;
            } else {
              failures += 1;
              failedUids.push(validUids[i]);
            }
          }
          return makeBulkResult(successes, failures, failedUids);
        }
        return makeBulkResult(validUids.length, 0);
      }
      return makeBulkResult(0, validUids.length, validUids);
    } catch {
      return makeBulkResult(0, validUids.length, validUids);
    }
  }

  async updateUserAsync(userId: string, role: string, isApproved: boolean): Promise<void> {
    try {
      if (userId.trim().length === 0) return;
      const safeRole = role.toLowerCase() === 'admin' ? 'admin' : 'user';
      const requestUrl = `${this.usersBaseUrl}/${userId}?key=${FirebaseConfig.apiKey}&updateMask.fieldPaths=role&updateMask.fieldPaths=isApproved`;
      const payload = {
        fields: {
          role: { stringValue: safeRole },
          isApproved: { booleanValue: isApproved },
        },
      };
      await fetch(requestUrl, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch {
      // Matches legacy swallow
    }
  }

  async deleteUserAsync(userId: string): Promise<void> {
    if (userId.trim().length === 0) return;
    const requestUrl = `${this.usersBaseUrl}/${userId}?key=${FirebaseConfig.apiKey}`;
    const response = await fetch(requestUrl, { method: 'DELETE' });
    if (response.status < 200 || response.status >= 300) {
      const body = await response.text();
      throw new Error(`Failed to delete user (${response.status}): ${body}`);
    }
  }

  private async _runQueryAsync(payload: Record<string, unknown>): Promise<UserModel[]> {
    const results: UserModel[] = [];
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
          const model = this._parseUserFromDocument(doc ?? null);
          if (model) {
            results.push(model);
          }
        }
      }
      return results;
    } catch {
      return results;
    }
  }

  private async _patchApprovalAsync(userId: string, approved: boolean): Promise<void> {
    if (userId.trim().length === 0) return;
    const requestUrl = `${this.usersBaseUrl}/${userId}?key=${FirebaseConfig.apiKey}&updateMask.fieldPaths=isApproved`;
    const payload = {
      fields: {
        isApproved: { booleanValue: approved },
      },
    };

    const response = await fetch(requestUrl, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (response.status < 200 || response.status >= 300) {
      const body = await response.text();
      throw new Error(`Failed to update approval (${response.status}): ${body}`);
    }
  }

  private _parseUserFromDocument(
    doc: { name?: string; fields?: FirestoreFields } | null,
  ): UserModel | null {
    if (!doc || !doc.fields) return null;
    const userId = this._extractDocumentId(doc.name ?? '');
    return UserModel.fromFirestore(userId, doc.fields);
  }

  private _extractDocumentId(documentName: string): string {
    if (documentName.trim().length === 0) return '';
    const prefix = '/users/';
    const idx = documentName.lastIndexOf(prefix);
    if (idx < 0) {
      const lastSlash = documentName.lastIndexOf('/');
      return lastSlash >= 0 ? documentName.slice(lastSlash + 1) : documentName;
    }
    return documentName.slice(idx + prefix.length);
  }
}
