const {
  withAppBuildGradle,
  withAndroidManifest,
  withGradleProperties,
  withMainActivity,
} = require('expo/config-plugins');

const withRemedialZoneAndroid = (config) => {
  // 1. Ensure AndroidManifest has required permissions and disables external backups of private files
  config = withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults.manifest;
    manifest['uses-permission'] = manifest['uses-permission'] || [];
    const perms = [
      'android.permission.INTERNET',
      'android.permission.ACCESS_NETWORK_STATE',
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.WAKE_LOCK',
    ];
    for (const perm of perms) {
      const exists = manifest['uses-permission'].some(
        (item) => item.$ && item.$['android:name'] === perm,
      );
      if (!exists) {
        manifest['uses-permission'].push({ $: { 'android:name': perm } });
      }
    }

    const application = manifest.application && manifest.application[0];
    if (application && application.$) {
      application.$['android:allowBackup'] = 'false';
    }
    return modConfig;
  });

  // 2. Prevent screenshots, screen recording, and system share/print capture via FLAG_SECURE
  config = withMainActivity(config, (modConfig) => {
    let contents = modConfig.modResults.contents;
    if (!contents.includes('android.view.WindowManager')) {
      contents = contents.replace(
        'import android.os.Bundle',
        'import android.os.Bundle\nimport android.view.WindowManager',
      );
    }
    if (!contents.includes('FLAG_SECURE')) {
      contents = contents.replace(
        'super.onCreate(null)',
        'super.onCreate(null)\n    window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)',
      );
    }
    modConfig.modResults.contents = contents;
    return modConfig;
  });

  // 3. Configure debug .dev variant and strict release keystore signing (no debug fallback)
  config = withAppBuildGradle(config, (modConfig) => {
    let contents = modConfig.modResults.contents;

    const headerInjection = `
import java.util.Properties
import java.io.FileInputStream

def releaseKeystoreProperties = new Properties()
def releaseKeystorePropertiesFile = rootProject.file("key.properties")
if (releaseKeystorePropertiesFile.exists()) {
    releaseKeystoreProperties.load(new FileInputStream(releaseKeystorePropertiesFile))
}
`;

    if (!contents.includes('releaseKeystorePropertiesFile')) {
      contents = headerInjection + '\n' + contents;
    }

    if (!contents.includes('CMAKE_OBJECT_PATH_MAX')) {
      contents = contents.replace(
        /defaultConfig\s*\{([\s\S]*?)versionName[^\n]*\n/,
        `$&        externalNativeBuild {
            cmake {
                arguments "-DCMAKE_OBJECT_PATH_MAX=128"
            }
        }\n`,
      );
    }

    if (!contents.includes('remedialReleaseConfig')) {
      contents = contents.replace(
        /signingConfigs\s*\{/,
        `signingConfigs {
        release {
            // remedialReleaseConfig - strict release signing, no debug fallback
            if (releaseKeystorePropertiesFile.exists() && releaseKeystoreProperties.getProperty("storeFile")) {
                def storeFilePath = releaseKeystoreProperties.getProperty("storeFile")
                def resolvedStoreFile = rootProject.file(storeFilePath)
                storeFile resolvedStoreFile.exists() ? resolvedStoreFile : file(storeFilePath)
                storePassword releaseKeystoreProperties.getProperty("storePassword")
                keyAlias releaseKeystoreProperties.getProperty("keyAlias")
                keyPassword releaseKeystoreProperties.getProperty("keyPassword")
            }
        }`,
      );
    }

    if (!contents.includes('applicationIdSuffix ".dev"')) {
      contents = contents.replace(
        /buildTypes\s*\{\s*\n\s*debug\s*\{/,
        `buildTypes {
        debug {
            applicationIdSuffix ".dev"
            resValue "string", "app_name", "Remedial Zone Dev"`,
      );
    }

    contents = contents.replace(
      /(buildTypes\s*\{[\s\S]*?)release\s*\{([\s\S]*?)signingConfig\s+signingConfigs\.debug/,
      `$1release {$2// Fail release builds if key.properties or keystore file is missing (no debug fallback)
            def isReleaseTask = gradle.startParameter.taskNames.any { it.toLowerCase().contains("release") }
            if (isReleaseTask) {
                if (!releaseKeystorePropertiesFile.exists()) {
                    throw new GradleException("Missing android/key.properties. Release builds require a valid keystore (debug fallback disabled).")
                }
                def sfProp = releaseKeystoreProperties.getProperty("storeFile")
                if (!sfProp) {
                    throw new GradleException("Missing storeFile in android/key.properties.")
                }
                def sf = rootProject.file(sfProp).exists() ? rootProject.file(sfProp) : file(sfProp)
                if (!sf.exists()) {
                    throw new GradleException("Release keystore not found at: " + sf.absolutePath)
                }
            }
            signingConfig signingConfigs.release`,
    );

    contents = contents.replace(
      /findProperty\('android\.enableShrinkResourcesInReleaseBuilds'\)\s*\?:\s*'false'/,
      "findProperty('android.enableShrinkResourcesInReleaseBuilds') ?: 'true'",
    );

    modConfig.modResults.contents = contents;
    return modConfig;
  });

  // 4. Keep Windows CMake object paths short so Ninja never hits MAX_PATH (260 chars)
  config = withGradleProperties(config, (modConfig) => {
    modConfig.modResults = modConfig.modResults.filter(
      (item) => !(item.type === 'property' && item.key === 'expo.android.cmakeObjectPathMax'),
    );
    modConfig.modResults.push({
      type: 'property',
      key: 'expo.android.cmakeObjectPathMax',
      value: '128',
    });
    return modConfig;
  });

  return config;
};

module.exports = withRemedialZoneAndroid;
