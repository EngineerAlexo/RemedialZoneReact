import { UserSecurityService } from './userSecurityService';

export class LoginGuard {
  private readonly userSecurityService: UserSecurityService;

  constructor(userSecurityService?: UserSecurityService) {
    this.userSecurityService = userSecurityService ?? new UserSecurityService();
  }

  async validateUserAccess(userId: string): Promise<boolean> {
    try {
      const approved = await this.userSecurityService.checkApprovalAsync(userId);
      if (!approved) return false;

      const validDevice = await this.userSecurityService.validateDeviceAsync(userId);
      if (!validDevice) return false;

      await this.userSecurityService.registerDeviceAsync(userId);
      return true;
    } catch {
      return false;
    }
  }
}
