export interface FirestoreFields {
  [key: string]: Record<string, unknown> | undefined;
}

export interface UserModelProps {
  userId?: string;
  email?: string;
  isApproved?: boolean;
  deviceId?: string | null;
  fcmToken?: string | null;
  role?: string;
  stream?: string;
  createdAt?: Date | null;
  invitationBy?: string | null;
  migratedToV2?: boolean;
  migratedToV2At?: Date | null;
  previousDeviceId?: string | null;
}

export class UserModel {
  readonly userId: string;
  readonly email: string;
  readonly isApproved: boolean;
  readonly deviceId: string | null;
  readonly fcmToken: string | null;
  readonly role: string;
  readonly stream: string;
  readonly createdAt: Date | null;
  readonly invitationBy: string | null;
  readonly migratedToV2: boolean;
  readonly migratedToV2At: Date | null;
  readonly previousDeviceId: string | null;

  constructor(props: UserModelProps = {}) {
    this.userId = props.userId ?? '';
    this.email = props.email ?? '';
    this.isApproved = props.isApproved ?? false;
    this.deviceId = props.deviceId ?? null;
    this.fcmToken = props.fcmToken ?? null;
    this.role = props.role ?? 'user';
    this.stream = props.stream ?? 'natural';
    this.createdAt = props.createdAt ?? null;
    this.invitationBy = props.invitationBy ?? null;
    this.migratedToV2 = props.migratedToV2 ?? false;
    this.migratedToV2At = props.migratedToV2At ?? null;
    this.previousDeviceId = props.previousDeviceId ?? null;
  }

  static fromFirestore(userId: string, fields?: FirestoreFields | null): UserModel {
    if (!fields) {
      return new UserModel({ userId });
    }

    const getStr = (key: string): string | null => {
      const val = fields[key]?.stringValue;
      return val !== undefined && val !== null ? String(val) : null;
    };

    const getDate = (key: string): Date | null => {
      const ts = fields[key]?.timestampValue;
      if (!ts) return null;
      const ms = Date.parse(String(ts));
      return Number.isNaN(ms) ? null : new Date(ms);
    };

    return new UserModel({
      userId,
      email: getStr('email') ?? '',
      isApproved: fields.isApproved?.booleanValue === true,
      deviceId: getStr('deviceId'),
      fcmToken: getStr('fcmToken'),
      role: getStr('role') ?? 'user',
      stream: getStr('stream') ?? 'natural',
      createdAt: getDate('createdAt'),
      invitationBy: getStr('invitationBy') ?? getStr('invitationCode') ?? getStr('invitedBy'),
      migratedToV2: fields.migratedToV2?.booleanValue === true,
      migratedToV2At: getDate('migratedToV2At'),
      previousDeviceId: getStr('previousDeviceId'),
    });
  }

  toFirestoreFields(): { fields: Record<string, unknown> } {
    const trimmedInvite = this.invitationBy?.trim() ?? '';
    return {
      fields: {
        email: { stringValue: this.email },
        isApproved: { booleanValue: this.isApproved },
        ...(this.deviceId !== null ? { deviceId: { stringValue: this.deviceId } } : {}),
        ...(this.fcmToken !== null ? { fcmToken: { stringValue: this.fcmToken } } : {}),
        role: { stringValue: this.role },
        stream: { stringValue: this.stream },
        ...(trimmedInvite.length > 0
          ? {
              invitationBy: { stringValue: trimmedInvite },
              invitationCode: { stringValue: trimmedInvite },
            }
          : {}),
        createdAt: {
          timestampValue: (this.createdAt ?? new Date()).toISOString(),
        },
      },
    };
  }
}
