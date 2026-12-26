import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Patches the generated Tauri v2 Android project so the native Android APK supports:
 * 1. Modern Android 10-15 Network Security Config (cleartext HTTP for LAN IPv4 / Home PC IPv6)
 * 2. Rear camera (拍题识图), microphone (语音提问), and notifications (番茄钟提醒)
 * 3. `adjustResize` soft keyboard behavior so the floating Chat composer stays above IME
 * 4. Android `ACTION_SEND` (`text/plain`) intent filter so text/links can be shared into Forma
 */
const mainDir = path.resolve('apps/desktop/src-tauri/gen/android/app/src/main');
const manifestPath = path.join(mainDir, 'AndroidManifest.xml');
const xmlDir = path.join(mainDir, 'res', 'xml');
const netSecPath = path.join(xmlDir, 'network_security_config.xml');

const NETWORK_SECURITY_XML = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <!-- Allow cleartext HTTP so Forma Android can connect to your self-hosted Home PC IPv6 or LAN Server -->
  <base-config cleartextTrafficPermitted="true">
    <trust-anchors>
      <certificates src="system" />
    </trust-anchors>
  </base-config>
</network-security-config>
`;

const SHARE_INTENT_FILTER = `            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="text/plain" />
            </intent-filter>`;

try {
  let xml = await fs.readFile(manifestPath, 'utf-8');

  const permissions = [
    '<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.CAMERA" />',
    '<uses-permission android:name="android.permission.RECORD_AUDIO" />',
    '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
  ];

  for (const perm of permissions) {
    const nameMatch = perm.match(/android:name="([^"]+)"/);
    if (nameMatch && !xml.includes(nameMatch[1])) {
      xml = xml.replace('<application', `    ${perm}\n    <application`);
    }
  }

  if (!xml.includes('android:usesCleartextTraffic')) {
    xml = xml.replace(
      '<application',
      '<application\n        android:usesCleartextTraffic="true"',
    );
  }

  if (!xml.includes('android:networkSecurityConfig')) {
    xml = xml.replace(
      '<application',
      '<application\n        android:networkSecurityConfig="@xml/network_security_config"',
    );
  }

  if (!xml.includes('android:windowSoftInputMode')) {
    xml = xml.replace(
      /<activity\b/,
      '<activity\n            android:windowSoftInputMode="adjustResize"',
    );
  }

  if (!xml.includes('android.intent.action.SEND')) {
    xml = xml.replace('</activity>', `${SHARE_INTENT_FILTER}\n        </activity>`);
  }

  await fs.mkdir(xmlDir, { recursive: true });
  await fs.writeFile(netSecPath, NETWORK_SECURITY_XML, 'utf-8');
  await fs.writeFile(manifestPath, xml, 'utf-8');
  console.log(
    '[Forma Android] Patched AndroidManifest.xml + network_security_config.xml (IPv6 HTTP, Camera, Mic, Notifications, adjustResize, Share Intent).',
  );
} catch (err) {
  console.error(
    '[Forma Android] Could not find AndroidManifest.xml. Run `npm run android:init --workspace=@forma/desktop` first.',
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
}
