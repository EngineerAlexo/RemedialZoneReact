import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStorage from './secureStorage';

export class UserSessionState {
  static readonly currentUserUidKey = 'CurrentUserUid';
  static readonly isLoggedInKey = 'IsLoggedIn';
  static readonly currentUserKey = 'CurrentUser';
  static readonly rememberEmailKey = 'RememberEmail';
  static readonly rememberPasswordKey = 'RememberPassword';
  static readonly rememberMeKey = 'RememberMe';
  static readonly darkModeKey = 'DarkMode';
  static readonly adminUserIdKey = 'AdminUserId';
  static readonly hasRegisteredKey = 'HasRegistered';
  static readonly userStreamKey = 'UserStream'; // 'natural' or 'social'

  static async clearUserSession(options: { clearRememberCredentials: boolean }): Promise<void> {
    await AsyncStorage.setItem(this.isLoggedInKey, 'false');
    await AsyncStorage.removeItem(this.currentUserKey);
    await AsyncStorage.removeItem(this.currentUserUidKey);

    if (options.clearRememberCredentials) {
      await AsyncStorage.removeItem(this.rememberEmailKey);
      await SecureStorage.deleteItemAsync(this.rememberPasswordKey);
      await AsyncStorage.setItem(this.rememberMeKey, 'false');
    }
  }

  static async setRememberPassword(password: string): Promise<void> {
    await SecureStorage.setItemAsync(this.rememberPasswordKey, password);
  }

  static async getRememberPassword(): Promise<string> {
    return (await SecureStorage.getItemAsync(this.rememberPasswordKey)) ?? '';
  }

  static async clearRememberPassword(): Promise<void> {
    await SecureStorage.deleteItemAsync(this.rememberPasswordKey);
  }

  static async isLoggedIn(): Promise<boolean> {
    const val = await AsyncStorage.getItem(this.isLoggedInKey);
    return val === 'true';
  }

  static async getCurrentUserUid(): Promise<string> {
    return (await AsyncStorage.getItem(this.currentUserUidKey)) ?? '';
  }

  static async getUserStream(): Promise<string> {
    return (await AsyncStorage.getItem(this.userStreamKey)) ?? 'natural';
  }

  static async setUserStream(stream: string): Promise<void> {
    await AsyncStorage.setItem(this.userStreamKey, stream);
  }
}
