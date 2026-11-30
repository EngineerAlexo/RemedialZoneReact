import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { Platform } from 'react-native';
import { deleteReceiptFile, doesReceiptFileExist } from './paymentShare';
import { PaymentTelegramHelper } from './paymentTelegramHelper';

export interface PendingPayload {
  recipientUsername: string;
  transactionId: string;
  emailHint: string;
  screenshotFullPath?: string | null;
}

const PREF_KEY = 'payment_verify_pending_json';

export class PaymentVerificationQueue {
  static async hasPending(): Promise<boolean> {
    const json = await AsyncStorage.getItem(PREF_KEY);
    return json !== null && json.trim().length > 0;
  }

  static async enqueueAsync(payload: PendingPayload): Promise<void> {
    await AsyncStorage.setItem(PREF_KEY, JSON.stringify(payload));
  }

  static async clear(): Promise<void> {
    await AsyncStorage.removeItem(PREF_KEY);
  }

  static async readPending(): Promise<PendingPayload | null> {
    const jsonStr = await AsyncStorage.getItem(PREF_KEY);
    if (!jsonStr || jsonStr.trim().length === 0) return null;
    try {
      const parsed = JSON.parse(jsonStr) as Partial<PendingPayload>;
      return {
        recipientUsername: String(parsed.recipientUsername ?? ''),
        transactionId: String(parsed.transactionId ?? ''),
        emailHint: String(parsed.emailHint ?? ''),
        screenshotFullPath:
          parsed.screenshotFullPath !== undefined && parsed.screenshotFullPath !== null
            ? String(parsed.screenshotFullPath)
            : null,
      };
    } catch {
      return null;
    }
  }

  static async tryFlushPendingAsync(): Promise<void> {
    const net = await NetInfo.fetch();
    if (net.isConnected === false) return;

    const pending = await this.readPending();
    if (!pending) return;

    if (
      Platform.OS !== 'web' &&
      pending.screenshotFullPath &&
      pending.screenshotFullPath.length > 0
    ) {
      const exists = await doesReceiptFileExist(pending.screenshotFullPath);
      if (!exists) {
        await this.clear();
        return;
      }
    }

    const message = PaymentTelegramHelper.composeMessage(pending.emailHint, pending.transactionId);

    try {
      await PaymentTelegramHelper.sendToTelegramAsync(
        pending.recipientUsername,
        message,
        pending.screenshotFullPath,
      );

      if (
        Platform.OS !== 'web' &&
        pending.screenshotFullPath &&
        pending.screenshotFullPath.length > 0
      ) {
        await deleteReceiptFile(pending.screenshotFullPath);
      }

      await this.clear();
    } catch {
      // Retain queue item on send failure
    }
  }
}
