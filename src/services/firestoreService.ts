import { FirebaseConfig } from '../config/firebaseConfig';
import { FirestoreFields, UserModel } from '../models/userModel';

export enum UserAccountStatus {
  approved = 'approved',
  notApproved = 'notApproved',
  deleted = 'deleted',
  networkError = 'networkError',
}

export interface GetUserResult {
  user?: UserModel;
  isPermissionDenied: boolean;
  isNotFound: boolean;
  isNetworkError: boolean;
}

export class FirestoreService {
  private get baseUrl(): string {
    return `https://firestore.googleapis.com/v1/projects/${FirebaseConfig.projectId}/databases/(default)/documents/users`;
  }

  async createUserDocumentAsync(
    uid: string,
    email: string,
    options?: {
      invitationBy?: string | null;
      stream?: string | null;
      idToken?: string | null;
    },
  ): Promise<boolean> {
    try {
      const requestUrl = `${this.baseUrl}/${uid}?key=${FirebaseConfig.apiKey}`;
      const timestampStr = `${new Date().toISOString().split('.')[0]}Z`;
      const trimmedInvite = options?.invitationBy?.trim() ?? '';

      const payload = {
        fields: {
          email: { stringValue: email },
          isApproved: { booleanValue: false },
          role: { stringValue: 'user' },
          ...(options?.stream && options.stream.length > 0
            ? { stream: { stringValue: options.stream } }
            : {}),
          createdAt: { timestampValue: timestampStr },
          ...(trimmedInvite.length > 0
            ? {
                invitationBy: { stringValue: trimmedInvite },
                invitationCode: { stringValue: trimmedInvite },
              }
            : {}),
        },
      };

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (options?.idToken && options.idToken.length > 0) {
        headers.Authorization = `Bearer ${options.idToken}`;
      }

      const response = await fetch(requestUrl, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(payload),
      });

      return response.status >= 200 && response.status < 300;
    } catch {
      return false;
    }
  }

  async getUserDocumentWithDetailsAsync(
    uid: string,
    options?: { idToken?: string | null },
  ): Promise<GetUserResult> {
    try {
      const requestUrl = `${this.baseUrl}/${uid}?key=${FirebaseConfig.apiKey}`;
      const headers: Record<string, string> = {};
      if (options?.idToken && options.idToken.length > 0) {
        headers.Authorization = `Bearer ${options.idToken}`;
      }

      const response = await fetch(requestUrl, { method: 'GET', headers });

      if (response.status === 403) {
        return { isPermissionDenied: true, isNotFound: false, isNetworkError: false };
      }
      if (response.status === 404) {
        return { isPermissionDenied: false, isNotFound: true, isNetworkError: false };
      }
      if (response.status >= 200 && response.status < 300) {
        const json = (await response.json()) as { fields?: FirestoreFields };
        if (!json.fields) {
          return { isPermissionDenied: false, isNotFound: true, isNetworkError: false };
        }
        return {
          user: UserModel.fromFirestore(uid, json.fields),
          isPermissionDenied: false,
          isNotFound: false,
          isNetworkError: false,
        };
      }
      return { isPermissionDenied: false, isNotFound: false, isNetworkError: true };
    } catch {
      return { isPermissionDenied: false, isNotFound: false, isNetworkError: true };
    }
  }

  async getUserDocumentAsync(
    uid: string,
    options?: { idToken?: string | null },
  ): Promise<UserModel | null> {
    const result = await this.getUserDocumentWithDetailsAsync(uid, options);
    return result.user ?? null;
  }

  async checkUserAccountStatusAsync(
    uid: string,
    options?: { idToken?: string | null },
  ): Promise<UserAccountStatus> {
    if (uid.trim().length === 0) return UserAccountStatus.deleted;
    try {
      const requestUrl = `${this.baseUrl}/${uid}?key=${FirebaseConfig.apiKey}`;
      const headers: Record<string, string> = {};
      if (options?.idToken && options.idToken.length > 0) {
        headers.Authorization = `Bearer ${options.idToken}`;
      }

      const response = await fetch(requestUrl, { method: 'GET', headers });

      if (response.status === 404) {
        return UserAccountStatus.deleted;
      }

      if (response.status >= 200 && response.status < 300) {
        const json = (await response.json()) as { fields?: FirestoreFields };
        if (!json.fields) return UserAccountStatus.deleted;
        const isApproved = json.fields.isApproved?.booleanValue === true;
        return isApproved ? UserAccountStatus.approved : UserAccountStatus.notApproved;
      }

      return UserAccountStatus.networkError;
    } catch {
      return UserAccountStatus.networkError;
    }
  }
}
