import { ConfigContext, ExpoConfig } from 'expo/config';

// TODO(phase-2): Optimize assets/app_icon.png, natural.png, social.jpg and move assets/raw/ out of the binary.
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Remedial Zone',
  slug: 'remedial-zone',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/app_icon.png',
  scheme: 'remedialzone',
  userInterfaceStyle: 'automatic',
  android: {
    package: 'com.companyname.remedial_zone',
    versionCode: 1,
    adaptiveIcon: {
      foregroundImage: './assets/app_icon.png',
      backgroundColor: '#1E56A0',
    },
    predictiveBackGestureEnabled: false,
  },
  web: {
    bundler: 'metro',
    output: 'single',
    favicon: './assets/app_icon.png',
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      {
        image: './assets/app_icon.png',
        imageWidth: 104,
        resizeMode: 'contain',
        backgroundColor: '#F8FAFC',
        dark: {
          image: './assets/app_icon.png',
          backgroundColor: '#0F172A',
        },
      },
    ],
    'expo-secure-store',
    [
      'expo-build-properties',
      {
        android: {
          compileSdkVersion: 37,
          buildToolsVersion: '37.0.0',
          enableMinifyInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
          enablePngCrunchInReleaseBuilds: false,
          enableBundleCompression: true,
          useDayNightTheme: true,
          buildArchs: ['armeabi-v7a', 'arm64-v8a', 'x86', 'x86_64'],
        },
      },
    ],
    '@config-plugins/react-native-blob-util',
    '@config-plugins/react-native-pdf',
    './plugins/withRemedialZoneAndroid',
  ],
  experiments: {
    typedRoutes: true,
  },
});
