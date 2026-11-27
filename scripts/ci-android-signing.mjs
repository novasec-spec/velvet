// Switches the generated android/app/build.gradle to a real release keystore when
// ANDROID_KEYSTORE_BASE64 is present (GitHub secret). Without it, the APK stays signed
// with the debug key, which is fine for sideloading/testing.
import { writeFileSync, readFileSync } from 'node:fs';

const b64 = process.env.ANDROID_KEYSTORE_BASE64;
if (!b64) {
  console.log('No ANDROID_KEYSTORE_BASE64 secret: release APK will use the debug signing key.');
  process.exit(0);
}

writeFileSync('android/app/release.keystore', Buffer.from(b64, 'base64'));

const gradlePath = 'android/app/build.gradle';
let gradle = readFileSync(gradlePath, 'utf8');

const releaseConfig = `
        release {
            storeFile file('release.keystore')
            storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD')
            keyAlias System.getenv('ANDROID_KEY_ALIAS')
            keyPassword System.getenv('ANDROID_KEY_PASSWORD')
        }`;

if (!gradle.includes("file('release.keystore')")) {
  gradle = gradle.replace(/signingConfigs\s*\{/, (m) => m + releaseConfig);
}
// Point the release build type at the release signing config.
gradle = gradle.replace(
  /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/,
  '$1signingConfig signingConfigs.release',
);
writeFileSync(gradlePath, gradle);
console.log('Release signing configured from secrets.');
