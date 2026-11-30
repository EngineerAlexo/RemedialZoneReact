import NetInfo from '@react-native-community/netinfo';
import { FirestoreService, UserAccountStatus } from './firestoreService';
import { UserSessionState } from './userSessionState';

export class UserSessionMonitorService {
  private readonly firestore: FirestoreService;
  private timer: ReturnType<typeof setInterval> | null = null;
  private activeUid: string | null = null;
  private isRevoking = false;
  static readonly pollIntervalMs = 10000;

  // Global navigation callback for when user is revoked
  static onRevokeAccess: ((title: string, message: string) => void) | null = null;

  constructor(firestore?: FirestoreService) {
    this.firestore = firestore ?? new FirestoreService();
  }

  startMonitoring(uid: string): void {
    if (uid.trim().length === 0) return;
    if (this.activeUid === uid && this.timer !== null) return;

    this.stopMonitoring();
    this.activeUid = uid;
    this.timer = setInterval(() => {
      void this._pollAsync();
    }, UserSessionMonitorService.pollIntervalMs);
    void this._pollAsync();
  }

  stopMonitoring(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.activeUid = null;
    this.isRevoking = false;
  }

  requestImmediateRecheck(): void {
    if (this.activeUid !== null && this.activeUid.trim().length > 0) {
      void this._pollAsync();
    }
  }

  async _pollAsync(): Promise<void> {
    const uid = this.activeUid;
    if (uid === null || uid.trim().length === 0) return;

    const loggedIn = await UserSessionState.isLoggedIn();
    if (!loggedIn) {
      this.stopMonitoring();
      return;
    }

    const netState = await NetInfo.fetch();
    if (netState.isConnected === false) {
      return;
    }

    try {
      const status = await this.firestore.checkUserAccountStatusAsync(uid);

      if (status === UserAccountStatus.approved) return;
      if (status === UserAccountStatus.networkError) return;

      if (this.isRevoking) return;
      this.isRevoking = true;

      const isDeleted = status === UserAccountStatus.deleted;
      await this._handleRevokedAsync(isDeleted);
    } catch {
      return;
    }
  }

  private async _handleRevokedAsync(isDeleted: boolean): Promise<void> {
    try {
      this.stopMonitoring();
      await UserSessionState.clearUserSession({ clearRememberCredentials: true });

      if (UserSessionMonitorService.onRevokeAccess !== null) {
        UserSessionMonitorService.onRevokeAccess(
          isDeleted ? 'Account Deleted' : 'Access Denied',
          isDeleted
            ? 'Your account has been deleted by admin.'
            : 'Your account has been rejected or disabled by admin.',
        );
      }
    } finally {
      this.isRevoking = false;
    }
  }
}

export const sessionMonitor = new UserSessionMonitorService();
