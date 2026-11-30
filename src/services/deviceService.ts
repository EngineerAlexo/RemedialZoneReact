import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

const DEVICE_ID_KEY = 'device_unique_id';

function generateFallbackUuidV4(): string {
  const bytes = new Uint8Array(16);
  const webCrypto = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (webCrypto && typeof webCrypto.getRandomValues === 'function') {
    webCrypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  // RFC 4122 version 4 and variant 1
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  let hex = '';
  for (let i = 0; i < 16; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export function createDeviceUuid(): string {
  try {
    if (typeof Crypto.randomUUID === 'function') {
      const uuid = Crypto.randomUUID();
      if (typeof uuid === 'string' && uuid.length > 0) {
        return uuid.replace(/-/g, '');
      }
    }
  } catch {
    // Non-secure HTTP contexts (e.g. http://<LAN-IP>:8081) lack crypto.randomUUID
  }
  return generateFallbackUuidV4();
}

export class DeviceService {
  async getDeviceIdAsync(): Promise<string> {
    let id = await AsyncStorage.getItem(DEVICE_ID_KEY);
    if (id === null || id.trim().length === 0) {
      id = createDeviceUuid();
      await AsyncStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  }
}
