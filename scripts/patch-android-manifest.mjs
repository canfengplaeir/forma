import fs from 'node:fs/promises';
import path from 'node:path';
import { renderFormaPng } from './generate-icons.mjs';

/**
 * Patches the generated Tauri v2 Android project so the native Android APK has:
 * 1. Bespoke Forma Android Adaptive Icons (API 26+) + all-density mipmap launcher icons
 *    (replaces Tauri's default placeholder icon completely!)
 * 2. Modern Android 10-15 Network Security Config (cleartext HTTP for LAN IPv4 / Home PC IPv6)
 * 3. Rear camera (拍题识图), microphone (语音提问), and notifications (番茄钟提醒)
 * 4. `adjustResize` soft keyboard behavior so the floating Chat composer stays above IME
 * 5. Android `ACTION_SEND` (`text/plain`) intent filter so text/links can be shared into Forma
 */
const mainDir = path.resolve('apps/desktop/src-tauri/gen/android/app/src/main');
const appDir = path.resolve('apps/desktop/src-tauri/gen/android/app');
const manifestPath = path.join(mainDir, 'AndroidManifest.xml');
const resDir = path.join(mainDir, 'res');
const xmlDir = path.join(resDir, 'xml');
const netSecPath = path.join(xmlDir, 'network_security_config.xml');

async function patchAndroidVersionProperties() {
  try {
    const pkgRaw = await fs.readFile(path.resolve('package.json'), 'utf-8');
    const pkg = JSON.parse(pkgRaw);
    const versionName = (pkg.version || '1.0.0').trim();
    const [maj = 1, min = 0, pat = 0] = versionName
      .split(/[.+-]/)
      .slice(0, 3)
      .map((n) => Number.parseInt(n, 10) || 0);
    // Strictly monotonic versionCode for seamless in-place Android upgrades (e.g. 1.2.0 -> 10200)
    const versionCode = Math.max(1, maj * 10000 + min * 100 + pat);

    const propsPath = path.join(appDir, 'tauri.properties');
    let content = '';
    try {
      content = await fs.readFile(propsPath, 'utf-8');
    } catch {
      // File may not exist yet; create cleanly
    }

    const lines = content
      .split(/\r?\n/)
      .filter((l) => l.trim() && !l.startsWith('tauri.android.versionCode=') && !l.startsWith('tauri.android.versionName='));
    lines.push(`tauri.android.versionCode=${versionCode}`);
    lines.push(`tauri.android.versionName=${versionName}`);
    await fs.writeFile(propsPath, `${lines.join('\n')}\n`, 'utf-8');
    console.log(`[Forma Android] Synced versionName=${versionName}, versionCode=${versionCode} in tauri.properties.`);
  } catch (err) {
    console.warn('[Forma Android] Skipping tauri.properties version sync:', err instanceof Error ? err.message : err);
  }
}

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

const ADAPTIVE_ICON_XML = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
`;

const ADAPTIVE_BACKGROUND_XML = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <gradient
        android:angle="315"
        android:startColor="#0B1122"
        android:centerColor="#0F172C"
        android:endColor="#132347"
        android:type="linear" />
</shape>
`;

const LAUNCHER_BG_COLOR_XML = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#0D1324</color>
</resources>
`;

const SHARE_INTENT_FILTER = `            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="text/plain" />
            </intent-filter>`;

const ANDROID_MIPMAP_DENSITIES = [
  { dir: 'mipmap-mdpi', legacySize: 48, adaptiveSize: 108 },
  { dir: 'mipmap-hdpi', legacySize: 72, adaptiveSize: 162 },
  { dir: 'mipmap-xhdpi', legacySize: 96, adaptiveSize: 216 },
  { dir: 'mipmap-xxhdpi', legacySize: 144, adaptiveSize: 324 },
  { dir: 'mipmap-xxxhdpi', legacySize: 192, adaptiveSize: 432 },
];

async function writeAndroidIcons() {
  const drawableDir = path.join(resDir, 'drawable');
  const valuesDir = path.join(resDir, 'values');
  const anydpiDir = path.join(resDir, 'mipmap-anydpi-v26');

  await fs.mkdir(drawableDir, { recursive: true });
  await fs.mkdir(valuesDir, { recursive: true });
  await fs.mkdir(anydpiDir, { recursive: true });

  await fs.writeFile(path.join(drawableDir, 'ic_launcher_background.xml'), ADAPTIVE_BACKGROUND_XML, 'utf-8');
  await fs.writeFile(path.join(valuesDir, 'ic_launcher_background.xml'), LAUNCHER_BG_COLOR_XML, 'utf-8');
  await fs.writeFile(path.join(anydpiDir, 'ic_launcher.xml'), ADAPTIVE_ICON_XML, 'utf-8');
  await fs.writeFile(path.join(anydpiDir, 'ic_launcher_round.xml'), ADAPTIVE_ICON_XML, 'utf-8');

  // Remove any default Tauri vector foreground drawable that might shadow our mipmap foreground
  await fs.rm(path.join(drawableDir, 'ic_launcher_foreground.xml'), { force: true }).catch(() => {});

  for (const { dir, legacySize, adaptiveSize } of ANDROID_MIPMAP_DENSITIES) {
    const out = path.join(resDir, dir);
    await fs.mkdir(out, { recursive: true });
    // Remove any existing .webp icons generated by Android Studio / Tauri templates
    for (const stale of ['ic_launcher.webp', 'ic_launcher_round.webp', 'ic_launcher_foreground.webp']) {
      await fs.rm(path.join(out, stale), { force: true }).catch(() => {});
    }

    const legacyPng = renderFormaPng(legacySize, { mode: 'squircle', scale: 1.0 });
    const roundPng = renderFormaPng(legacySize, { mode: 'round', scale: 0.94 });
    // Android adaptive icon safe-zone is the central 66dp of 108dp (~0.62 scale keeps crisp padding)
    const foregroundPng = renderFormaPng(adaptiveSize, { mode: 'foreground', scale: 0.64 });

    await fs.writeFile(path.join(out, 'ic_launcher.png'), legacyPng);
    await fs.writeFile(path.join(out, 'ic_launcher_round.png'), roundPng);
    await fs.writeFile(path.join(out, 'ic_launcher_foreground.png'), foregroundPng);
  }
}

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
    xml = xml.replace('<application', '<application\n        android:usesCleartextTraffic="true"');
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
  await writeAndroidIcons();
  await patchAndroidVersionProperties();

  console.log(
    '[Forma Android] Patched AndroidManifest.xml, network_security_config.xml, and replaced ALL Android adaptive/mipmap launcher icons with Forma sculptural icon.',
  );
} catch (err) {
  console.error(
    '[Forma Android] Could not find AndroidManifest.xml. Run `npm run android:init --workspace=@forma/desktop` first.',
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
}
