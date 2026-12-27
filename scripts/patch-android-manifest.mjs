import fs from 'node:fs/promises';
import path from 'node:path';
import { renderFormaPng } from './generate-icons.mjs';

/**
 * Patches the generated Tauri v2 Android project so the native Android APK has:
 * 1. Complete Forma Architectural Geometric "F" Android Adaptive Icons (API 26+)
 *    + Android 13+ Material You Monochrome Themed Icons (`<monochrome>`)
 *    + all-density mipmap launcher & round icons + `android:roundIcon`
 *    + deletion of ALL stale Tauri / Android Studio default icon templates
 * 2. Branded Android 12+ SplashScreen themes (`values-v31/themes.xml` & `values-night-v31/themes.xml`)
 *    and dark/light launch window backgrounds (eliminates harsh unbranded white flash)
 * 3. Monochrome Android status-bar notification icon (`res/drawable/ic_stat_forma.xml`)
 * 4. Modern Android 10-15 Network Security Config (cleartext HTTP for LAN IPv4 / Home PC IPv6)
 * 5. Rear camera (拍题识图), microphone (语音提问), and notifications (番茄钟提醒)
 * 6. `adjustResize` soft keyboard behavior + `ACTION_SEND` (`text/plain`) intent filter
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
    // Strictly monotonic versionCode for seamless in-place Android upgrades (e.g. 1.3.0 -> 10300)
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
      .filter(
        (l) =>
          l.trim() &&
          !l.startsWith('tauri.android.versionCode=') &&
          !l.startsWith('tauri.android.versionName='),
      );
    lines.push(`tauri.android.versionCode=${versionCode}`);
    lines.push(`tauri.android.versionName=${versionName}`);
    await fs.writeFile(propsPath, `${lines.join('\n')}\n`, 'utf-8');
    console.log(
      `[Forma Android] Synced versionName=${versionName}, versionCode=${versionCode} in tauri.properties.`,
    );
  } catch (err) {
    console.warn(
      '[Forma Android] Skipping tauri.properties version sync:',
      err instanceof Error ? err.message : err,
    );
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
    <background android:drawable="@mipmap/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
    <monochrome android:drawable="@mipmap/ic_launcher_monochrome" />
</adaptive-icon>
`;

const LAUNCHER_BG_COLOR_XML = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#0F172A</color>
</resources>
`;

const COLORS_XML = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="forma_splash_bg_light">#F6F6F3</color>
    <color name="forma_splash_bg_dark">#0B1120</color>
    <color name="forma_icon_bg">#0F172A</color>
    <color name="forma_accent">#2563EB</color>
    <color name="black">#FF000000</color>
    <color name="white">#FFFFFFFF</color>
</resources>
`;

// Crisp 24dp monochrome white-on-transparent notification vector matching the Architectural Geometric F
// Scaled from 128x128 master grid cleanly into 24x24 with safe inset
const NOTIFICATION_ICON_XML = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="128"
    android:viewportHeight="128">
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="M37.2,18 H100.4 C103.3,18 105.2,20.8 104.2,23.5 L99.7,36.0 C99.1,37.6 97.6,38.7 95.8,38.7 H54.5 V105.5 C54.5,108.1 52.4,110 49.8,110 H37.2 C34.6,110 32.5,108.1 32.5,105.5 V22.7 C32.5,20.1 34.6,18 37.2,18 Z" />
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="M65.7,51.0 H90.5 C93.3,51.0 95.2,53.8 94.3,56.5 L90.2,67.6 C89.6,69.2 88.1,70.2 86.3,70.2 H65.7 C63.4,70.2 61.5,68.3 61.5,66.0 V55.2 C61.5,52.9 63.4,51.0 65.7,51.0 Z" />
</vector>
`;

// Android 12+ SplashScreen Animated Icon vector (288dp viewport; safe center circle is 160dp diameter = [64..224])
const SPLASH_ICON_XML = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="288dp"
    android:height="288dp"
    android:viewportWidth="288"
    android:viewportHeight="288">
    <group
        android:translateX="80"
        android:translateY="80">
        <!-- Plane 1: Pearl-Ivory Architectural Γ Frame -->
        <path
            android:fillColor="#FFF8FAFC"
            android:pathData="M40.7,26 H95.9 C98.4,26 100.1,28.4 99.2,30.8 L95.3,41.6 C94.8,43.0 93.5,44 91.9,44 H54.5 V97.8 C54.5,100.1 52.6,102 50.3,102 H40.7 C38.4,102 36.5,100.1 36.5,97.8 V30.2 C36.5,27.9 38.4,26 40.7,26 Z" />
        <!-- Plane 2: Floating Modular Cobalt Crossbar -->
        <path
            android:fillColor="#FF38BDF8"
            android:pathData="M65.0,54.5 H86.5 C88.9,54.5 90.6,56.9 89.8,59.2 L86.3,68.7 C85.8,70.1 84.5,71 83.0,71 H65.0 C63.1,71 61.5,69.4 61.5,67.5 V58.0 C61.5,56.1 63.1,54.5 65.0,54.5 Z" />
    </group>
</vector>
`;

function buildLightThemeXml(themeName) {
  return `<?xml version="1.0" encoding="utf-8"?>
<resources xmlns:tools="http://schemas.android.com/tools">
    <style name="${themeName}" parent="Theme.Material3.DayNight.NoActionBar">
        <item name="android:windowBackground">@color/forma_splash_bg_light</item>
        <item name="android:statusBarColor">@color/forma_splash_bg_light</item>
        <item name="android:navigationBarColor">@color/forma_splash_bg_light</item>
    </style>
</resources>
`;
}

function buildDarkThemeXml(themeName) {
  return `<?xml version="1.0" encoding="utf-8"?>
<resources xmlns:tools="http://schemas.android.com/tools">
    <style name="${themeName}" parent="Theme.Material3.DayNight.NoActionBar">
        <item name="android:windowBackground">@color/forma_splash_bg_dark</item>
        <item name="android:statusBarColor">@color/forma_splash_bg_dark</item>
        <item name="android:navigationBarColor">@color/forma_splash_bg_dark</item>
    </style>
</resources>
`;
}

function buildLightThemeV31Xml(themeName) {
  return `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="${themeName}" parent="Theme.Material3.DayNight.NoActionBar">
        <item name="android:windowBackground">@color/forma_splash_bg_light</item>
        <item name="android:windowSplashScreenBackground">@color/forma_splash_bg_light</item>
        <item name="android:windowSplashScreenAnimatedIcon">@drawable/ic_splash_forma</item>
        <item name="android:windowSplashScreenIconBackgroundColor">@color/forma_icon_bg</item>
    </style>
</resources>
`;
}

function buildDarkThemeV31Xml(themeName) {
  return `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="${themeName}" parent="Theme.Material3.DayNight.NoActionBar">
        <item name="android:windowBackground">@color/forma_splash_bg_dark</item>
        <item name="android:windowSplashScreenBackground">@color/forma_splash_bg_dark</item>
        <item name="android:windowSplashScreenAnimatedIcon">@drawable/ic_splash_forma</item>
        <item name="android:windowSplashScreenIconBackgroundColor">@color/forma_icon_bg</item>
    </style>
</resources>
`;
}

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

async function writeAndroidIconsAndThemes(themeName) {
  const drawableDir = path.join(resDir, 'drawable');
  const drawableV24Dir = path.join(resDir, 'drawable-v24');
  const drawableAnyDpiV24Dir = path.join(resDir, 'drawable-anydpi-v24');
  const valuesDir = path.join(resDir, 'values');
  const valuesNightDir = path.join(resDir, 'values-night');
  const valuesV31Dir = path.join(resDir, 'values-v31');
  const valuesNightV31Dir = path.join(resDir, 'values-night-v31');
  const anydpiDir = path.join(resDir, 'mipmap-anydpi-v26');

  await Promise.all([
    fs.mkdir(drawableDir, { recursive: true }),
    fs.mkdir(valuesDir, { recursive: true }),
    fs.mkdir(valuesNightDir, { recursive: true }),
    fs.mkdir(valuesV31Dir, { recursive: true }),
    fs.mkdir(valuesNightV31Dir, { recursive: true }),
    fs.mkdir(anydpiDir, { recursive: true }),
  ]);

  // 1. Delete ALL stale default Tauri / Android Studio vector launcher assets
  await Promise.all([
    fs.rm(path.join(drawableDir, 'ic_launcher_foreground.xml'), { force: true }).catch(() => {}),
    fs.rm(path.join(drawableDir, 'ic_launcher_background.xml'), { force: true }).catch(() => {}),
    fs.rm(path.join(drawableV24Dir, 'ic_launcher_foreground.xml'), { force: true }).catch(() => {}),
    fs.rm(path.join(drawableV24Dir, 'ic_launcher_background.xml'), { force: true }).catch(() => {}),
    fs.rm(drawableAnyDpiV24Dir, { recursive: true, force: true }).catch(() => {}),
  ]);
  // Clean up empty drawable-v24 dir if nothing else remains in it
  await fs.rmdir(drawableV24Dir).catch(() => {});

  // 2. Write Adaptive Icon XMLs (API 26+, with Material You <monochrome> for API 33+)
  await Promise.all([
    fs.writeFile(path.join(valuesDir, 'ic_launcher_background.xml'), LAUNCHER_BG_COLOR_XML, 'utf-8'),
    fs.writeFile(path.join(anydpiDir, 'ic_launcher.xml'), ADAPTIVE_ICON_XML, 'utf-8'),
    fs.writeFile(path.join(anydpiDir, 'ic_launcher_round.xml'), ADAPTIVE_ICON_XML, 'utf-8'),
    fs.writeFile(path.join(drawableDir, 'ic_stat_forma.xml'), NOTIFICATION_ICON_XML, 'utf-8'),
    fs.writeFile(path.join(drawableDir, 'ic_splash_forma.xml'), SPLASH_ICON_XML, 'utf-8'),
    fs.writeFile(path.join(valuesDir, 'colors.xml'), COLORS_XML, 'utf-8'),
    fs.writeFile(path.join(valuesDir, 'themes.xml'), buildLightThemeXml(themeName), 'utf-8'),
    fs.writeFile(path.join(valuesNightDir, 'themes.xml'), buildDarkThemeXml(themeName), 'utf-8'),
    fs.writeFile(path.join(valuesV31Dir, 'themes.xml'), buildLightThemeV31Xml(themeName), 'utf-8'),
    fs.writeFile(path.join(valuesNightV31Dir, 'themes.xml'), buildDarkThemeV31Xml(themeName), 'utf-8'),
  ]);

  // 3. Write all 5 mipmap densities (legacy, round, adaptive background, safe-zone foreground, monochrome)
  for (const { dir, legacySize, adaptiveSize } of ANDROID_MIPMAP_DENSITIES) {
    const out = path.join(resDir, dir);
    await fs.mkdir(out, { recursive: true });
    // Remove any stale .webp icons from Android Studio / Tauri templates
    for (const stale of [
      'ic_launcher.webp',
      'ic_launcher_round.webp',
      'ic_launcher_foreground.webp',
      'ic_launcher_background.webp',
      'ic_launcher_monochrome.webp',
    ]) {
      await fs.rm(path.join(out, stale), { force: true }).catch(() => {});
    }

    const legacyPng = renderFormaPng(legacySize, { mode: 'squircle', scale: 1.0 });
    const roundPng = renderFormaPng(legacySize, { mode: 'round', scale: 0.94 });
    const backgroundPng = renderFormaPng(adaptiveSize, { mode: 'background', scale: 1.0 });
    // Central 66dp of 108dp is the adaptive icon safe circle; 0.58 scale gives clean breathing room in circle/teardrop/squircle masks
    const foregroundPng = renderFormaPng(adaptiveSize, { mode: 'foreground', scale: 0.58 });
    const monochromePng = renderFormaPng(adaptiveSize, { mode: 'monochrome', scale: 0.58 });

    await Promise.all([
      fs.writeFile(path.join(out, 'ic_launcher.png'), legacyPng),
      fs.writeFile(path.join(out, 'ic_launcher_round.png'), roundPng),
      fs.writeFile(path.join(out, 'ic_launcher_background.png'), backgroundPng),
      fs.writeFile(path.join(out, 'ic_launcher_foreground.png'), foregroundPng),
      fs.writeFile(path.join(out, 'ic_launcher_monochrome.png'), monochromePng),
    ]);
  }
}

try {
  let xml = await fs.readFile(manifestPath, 'utf-8');

  // Extract exact generated theme name from AndroidManifest.xml (e.g. Theme.forma_native)
  const themeMatch = xml.match(/android:theme="@style\/([^"]+)"/);
  const themeName = themeMatch?.[1] || 'Theme.forma_native';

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

  if (!xml.includes('android:roundIcon')) {
    xml = xml.replace(
      'android:icon="@mipmap/ic_launcher"',
      'android:icon="@mipmap/ic_launcher"\n        android:roundIcon="@mipmap/ic_launcher_round"',
    );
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
  await writeAndroidIconsAndThemes(themeName);
  await patchAndroidVersionProperties();

  console.log(
    `[Forma Android] Patched AndroidManifest.xml (roundIcon + permissions + IME), Android 12+ SplashScreen (${themeName}), notification icon (ic_stat_forma), and replaced ALL Android adaptive/monochrome/mipmap launcher icons.`,
  );
} catch (err) {
  console.error(
    '[Forma Android] Could not find AndroidManifest.xml. Run `npm run android:init --workspace=@forma/desktop` first.',
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
}
