import * as Clipboard from 'expo-clipboard';
import { Platform } from 'react-native';
import { openExternalUrl } from './externalLinks';
import { shareReceiptFile } from './paymentShare';

export class PaymentTelegramHelper {
  static composeMessage(email?: string | null, transactionId?: string | null): string {
    let lines = 'Remedial Zone\n\nPlease verify my payment.';
    if (transactionId && transactionId.trim().length > 0) {
      lines += `\nTransaction ID: ${transactionId.trim()}`;
    }
    if (email && email.trim().length > 0) {
      lines += `\nEmail: ${email.trim()}`;
    }
    return lines;
  }

  static async sendToTelegramAsync(
    telegramUsername: string,
    message: string,
    screenshotPath?: string | null,
  ): Promise<void> {
    if (telegramUsername.trim().length === 0) {
      throw new Error('telegramUsername is required');
    }

    let cleanUsername = telegramUsername.trim();
    if (cleanUsername.startsWith('@')) {
      cleanUsername = cleanUsername.slice(1);
    }

    await Clipboard.setStringAsync(message);

    const encodedText = encodeURIComponent(message);
    const url = `https://t.me/${cleanUsername}?text=${encodedText}`;
    await openExternalUrl(url);

    if (Platform.OS !== 'web' && screenshotPath && screenshotPath.length > 0) {
      await shareReceiptFile(screenshotPath, message);
    }
  }
}
