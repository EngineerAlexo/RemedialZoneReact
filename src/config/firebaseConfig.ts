export const FirebaseConfig = {
  // Dedicated RemedialZone Firebase configuration loaded from .env
  get apiKey(): string {
    return process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? '';
  },
  get projectId(): string {
    return process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? '';
  },
};
