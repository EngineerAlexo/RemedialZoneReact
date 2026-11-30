import { FirebaseConfig } from '../config/firebaseConfig';

export interface AuthResult {
  success: boolean;
  uid: string;
  idToken: string;
  errorMessage: string;
}

const BASE_URL = 'https://identitytoolkit.googleapis.com/v1/accounts:';

export class FirebaseAuthService {
  async registerAsync(email: string, password: string): Promise<AuthResult> {
    const requestUrl = `${BASE_URL}signUp?key=${FirebaseConfig.apiKey}`;
    const payload = {
      email,
      password,
      returnSecureToken: true,
    };
    return this._sendAuthRequestAsync(requestUrl, payload);
  }

  async loginAsync(email: string, password: string): Promise<AuthResult> {
    const requestUrl = `${BASE_URL}signInWithPassword?key=${FirebaseConfig.apiKey}`;
    const payload = {
      email,
      password,
      returnSecureToken: true,
    };
    return this._sendAuthRequestAsync(requestUrl, payload);
  }

  private async _sendAuthRequestAsync(
    url: string,
    payload: Record<string, unknown>,
  ): Promise<AuthResult> {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const responseContent = await response.text();
      if (response.status >= 200 && response.status < 300) {
        const json = JSON.parse(responseContent) as Record<string, unknown>;
        return {
          success: true,
          uid: json.localId ? String(json.localId) : '',
          idToken: json.idToken ? String(json.idToken) : '',
          errorMessage: '',
        };
      }

      let errorMsg = 'Authentication failed.';
      try {
        const errorJson = JSON.parse(responseContent) as {
          error?: { message?: unknown };
        };
        if (errorJson.error?.message) {
          errorMsg = String(errorJson.error.message);
        }
      } catch {
        // Ignore malformed error body
      }
      return {
        success: false,
        uid: '',
        idToken: '',
        errorMessage: errorMsg,
      };
    } catch (ex) {
      return {
        success: false,
        uid: '',
        idToken: '',
        errorMessage: String(ex),
      };
    }
  }
}
