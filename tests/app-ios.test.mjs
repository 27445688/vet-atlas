// The iOS project's settings, read from its files (no Xcode needed): what the app is called, what it
// may ask for, the keychain plugin, and an IPA that anyone can re-sign.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (p) => readFile(p, 'utf8');
// The value element right after <key>k</key> in a plist (enough for these flat keys).
const plistValue = (xml, k) => xml.match(new RegExp(`<key>${k}</key>\\s*(<(?:true|false)/>|<(string|array)>[\\s\\S]*?</\\2>)`))?.[1] ?? null;

test('capacitor.config.json：appId、appName、webDir；正文铺满屏幕；键盘不让原生缩放网页（它要等键盘动画再加 0.2 s 才动），外层网页不滚；只用打包进 App 的页面', async () => {
  const c = JSON.parse(await read('capacitor.config.json'));
  assert.equal(c.appId, 'com.amoroneself.vetatlas');
  assert.equal(c.appName, '宠医图谱');
  assert.equal(c.webDir, 'dist-app');
  assert.equal(c.ios?.contentInset, 'never');
  assert.equal(c.plugins?.Keyboard?.resize, 'none');
  assert.equal(c.ios?.scrollEnabled, false, '键盘弹出时 iOS 不去滚整个网页');
  assert.equal(c.server?.url, undefined, '不从网上加载页面');
});

test('Info.plist：相机和相册用途说明、只允许竖屏、只支持 iPhone、没有推送和后台等特殊权限', async () => {
  const plist = await read('ios/App/App/Info.plist');
  const why = '拍摄或选择病例照片，发给 AI 分析';
  assert.ok(plistValue(plist, 'NSCameraUsageDescription')?.includes(why));
  assert.ok(plistValue(plist, 'NSPhotoLibraryUsageDescription')?.includes(why));
  assert.deepEqual([...plistValue(plist, 'UISupportedInterfaceOrientations').matchAll(/<string>([^<]+)<\/string>/g)].map((m) => m[1]), ['UIInterfaceOrientationPortrait']);
  assert.equal(plistValue(plist, 'ITSAppUsesNonExemptEncryption'), '<false/>');
  assert.ok(plistValue(plist, 'CFBundleDisplayName')?.includes('宠医图谱'));
  for (const k of ['UIBackgroundModes', 'NSLocationWhenInUseUsageDescription', 'NSMicrophoneUsageDescription', 'NSContactsUsageDescription', 'UISupportedInterfaceOrientations~ipad']) assert.ok(!plist.includes(`<key>${k}</key>`), k);
  const pbx = await read('ios/App/App.xcodeproj/project.pbxproj');
  const families = [...pbx.matchAll(/TARGETED_DEVICE_FAMILY = "?([^";]+)"?;/g)].map((m) => m[1]);
  assert.ok(families.length && families.every((f) => f === '1'), `TARGETED_DEVICE_FAMILY: ${families}`);
  assert.ok(!/aps-environment/.test(pbx));
});

test('120 Hz：允许 ProMotion 屏上的动画用满帧率（滚动、页面滑动、Dock 镜片、键盘输入栏都是 Core Animation 跑的）；网页自己的帧节奏保持 WebKit 默认', async () => {
  const plist = await read('ios/App/App/Info.plist');
  assert.equal(plistValue(plist, 'CADisableMinimumFrameDurationOnPhone'), '<true/>');
  // Turning off WebKit's PreferPageRenderingUpdatesNear60FPSEnabled halved requestAnimationFrame to 30 fps
  // on the simulator (61 frames in 2 s against 121), so the page keeps WebKit's own pacing.
  assert.ok(!(await read('ios/App/App/MainViewController.swift')).includes('PreferPageRenderingUpdatesNear60FPSEnabled'));
});

test('工程里注册了 Keychain 插件：通用密码、本 App 的服务名、首次解锁后可读', async () => {
  const vc = await read('ios/App/App/MainViewController.swift');
  assert.match(vc, /class MainViewController: CAPBridgeViewController/);
  assert.match(vc, /registerPluginInstance\(KeychainPlugin\(\)\)/);
  assert.match(await read('ios/App/App/SceneDelegate.swift'), /rootViewController = MainViewController\(\)/, '场景创建的就是它');
  const story = await read('ios/App/App/Base.lproj/Main.storyboard');
  assert.match(story, /customClass="MainViewController"/);
  const kc = await read('ios/App/App/KeychainPlugin.swift');
  assert.match(kc, /jsName = "Keychain"/);
  for (const s of ['kSecClassGenericPassword', 'kSecAttrAccessibleAfterFirstUnlock', '"com.amoroneself.vetatlas"', 'func get(', 'func set(', 'func remove(']) assert.ok(kc.includes(s), s);
  assert.ok(!kc.includes('kSecAttrAccessGroup'), '默认访问组（重签后照样能用）');
});

test('app-ipa.sh 不签名、文件名用英文；package.json 有 app:ios 和 app:ipa', async () => {
  const sh = await read('tools/app-ipa.sh');
  assert.match(sh, /CODE_SIGNING_ALLOWED=NO/);
  assert.match(sh, /Payload/);
  const out = sh.match(/release\/(VetAtlas-[^"'\s]+\.ipa)/)?.[1];
  assert.ok(out && /^[\x20-\x7e]+$/.test(out), `IPA 文件名：${out}`);
  const pkg = JSON.parse(await read('package.json'));
  assert.ok(pkg.scripts['app:ios'] && pkg.scripts['app:ipa']);
  for (const d of ['@capacitor/core', '@capacitor/ios', '@capacitor/status-bar', '@capacitor/keyboard']) assert.ok(pkg.dependencies[d], d);
  assert.ok(pkg.devDependencies['@capacitor/cli']);
});

test('钥匙串插件：签名没有钥匙串权限（-34018）时改存 App 容器里的受保护文件，不进备份；读和删两处都管', async () => {
  const kc = await read('ios/App/App/KeychainPlugin.swift');
  for (const s of ['errSecMissingEntitlement', 'completeFileProtectionUntilFirstUserAuthentication', 'isExcludedFromBackup = true', '"storage": "file"', '"storage": "keychain"', '.applicationSupportDirectory']) assert.ok(kc.includes(s), s);
  const removeBody = kc.slice(kc.indexOf('func remove('));
  assert.ok(removeBody.includes('SecItemDelete') && removeBody.includes('removeFile('), 'remove 两处都删');
});
