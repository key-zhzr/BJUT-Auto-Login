import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const { routerCounter, routerBytes, routerBillingSummary } = await import('../src/router-model.ts');
assert.equal(routerCounter('9007199254740993'), 9007199254740993n);
assert.equal(routerCounter('../counter'), 0n);
assert.equal(routerBytes(1024n ** 3n), '1.0 GiB');
const routerJob = item => ({uplink:'test',account:'current',ticket:'',running:false,starting:false,item});
assert.deepEqual(routerBillingSummary([
  routerJob({state:'ready',account:'one',balance:'12.125',updatedAt:1}),
  routerJob({state:'ready',account:'one',balance:'13.125',updatedAt:2}),
  routerJob({state:'ready',account:'two',balance:'20'}),
  routerJob({state:'error',account:'three',balance:'500'}),
]), {accounts:2,balance:33.125,totalFlow:null,remainingFlow:null});
assert.deepEqual(routerBillingSummary([routerJob({state:'ready',account:'one',balance:''})]), {accounts:1,balance:null,totalFlow:null,remainingFlow:null});
assert.deepEqual(routerBillingSummary([
  routerJob({state:'ready',account:'one',balance:'1',totalFlow:'1024',remainingFlow:'512',updatedAt:1}),
  routerJob({state:'ready',account:'one',balance:'2',totalFlow:'2048',remainingFlow:'256',updatedAt:2}),
  routerJob({state:'ready',account:'two',balance:'3',totalFlow:'0',remainingFlow:'0'}),
]),{accounts:2,balance:5,totalFlow:2048,remainingFlow:256});
assert.equal(routerBillingSummary([routerJob({state:'ready',account:'one',totalFlow:'-1',remainingFlow:'unlimited'})]).totalFlow,null);
console.log('Router counters and deduplicated billing regression cases passed');

const { compareVersions } = await import('../src/update-utils.ts');
const {
  findReinstallPackage,
  getReleaseUpdate,
  loadGitHubReleases,
  officialReleaseManifestUrl,
  releaseFromOfficialManifest,
  selectCompatibleUpdate,
  selectOfficialUpdate,
} = await import('../src/update-source.ts');
const {
  buildWechatPaymentRelayUrl,
  createWechatPaymentRelaySession,
  isTrustedWechatLaunchUrl,
} = await import('../src/wechat-payment.ts');
const {
  normalizeAppTheme,
  normalizeAccentColor,
  normalizeAppearanceColorMode,
  observeSystemColorScheme,
  resolveColorScheme,
} = await import('../src/appearance.ts');
const { missingImportedCredentialUsers } = await import('../src/config-backup.ts');

const cases = [
  ['1.0.0-alpha.1', '1.0.0-alpha.beta', true],
  ['1.0.0-alpha.beta', '1.0.0-alpha.1', false],
  ['1.0.0-alpha', '1.0.0-alpha.1', true],
  ['1.0.0-1', '1.0.0-beta', true],
  ['1.0.0', '1.0.0-beta', false],
  ['1.0.0-beta', '1.0.0', true],
  ['1.0.0+build.1', '1.0.0+build.2', false],
  ['1.0.0-01', '1.0.0-2', false],
  ['999999999999999999999.0.0', '1000000000000000000000.0.0', true],
];

for (const [current, latest, expected] of cases) {
  assert.equal(
    compareVersions(current, latest) === -1,
    expected,
    `${current} -> ${latest}`,
  );
}

console.log(`SemVer regression cases passed: ${cases.length}`);

assert.deepEqual(
  missingImportedCredentialUsers(
    [
      { user: 'saved', pass: '', hasPassword: true },
      { user: 'missing', pass: '', hasPassword: true },
      { user: 'embedded', pass: 'secret', hasPassword: true },
      { user: 'intentionally-empty', pass: '', hasPassword: false },
    ],
    [{ user: 'saved', hasPassword: true }],
  ),
  ['missing'],
);
console.log('Legacy configuration credential guard regression case passed');

const releaseFixture = {
  tag_name: 'v0.1.6',
  name: 'BJUT-Auto-Login v0.1.6',
  body: 'notes',
  html_url: 'https://github.com/key-zhzr/BJUT-Auto-Login/releases/tag/v0.1.6',
  prerelease: false,
  draft: false,
  assets: [],
};
const storageValues = new Map();
const storage = {
  getItem(key) { return storageValues.get(key) ?? null; },
  setItem(key, value) { storageValues.set(key, value); },
};
let apiCalls = 0;
const apiResult = await loadGitHubReleases(10, {
  storage,
  now: 1_000,
  async fetchImpl() {
    apiCalls += 1;
    return new Response(JSON.stringify([releaseFixture]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  },
});
assert.equal(apiResult.source, 'api');
assert.equal(apiResult.releases[0].tag_name, 'v0.1.6');
const cachedResult = await loadGitHubReleases(10, {
  storage,
  now: 2_000,
  async fetchImpl() {
    throw new Error('fresh cache should avoid a network request');
  },
});
assert.equal(cachedResult.source, 'cache');
assert.equal(apiCalls, 1);
const staleResult = await loadGitHubReleases(10, {
  storage,
  now: 31 * 60 * 1_000,
  async fetchImpl() {
    return new Response('rate limited', {
      status: 403,
      headers: {
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset': '9999999999',
      },
    });
  },
});
assert.equal(staleResult.source, 'stale-cache');
assert.match(staleResult.warning, /已使用上次成功读取的发布信息/);

const syntheticRelease = releaseFromOfficialManifest({
  version: '0.1.6',
  notes: 'manifest notes',
  platforms: {},
}, {
  platform: 'android',
  arch: 'arm64',
  format: 'apk',
  currentVersion: '0.1.5',
});
assert.equal(syntheticRelease.tag_name, 'v0.1.6');
assert.equal(syntheticRelease.assets[0].name, 'BJUT-Auto-Login_0.1.6_Android_arm64.apk');
assert.equal(syntheticRelease.assets[1].name, 'latest.json');
assert.equal(syntheticRelease.assets[1].browser_download_url, 'https://github.com/key-zhzr/BJUT-Auto-Login/releases/download/v0.1.6/latest.json');
assert.equal(syntheticRelease.assets[0].size, 0); // Legacy manifests need a header lookup.
const manifestAsset = syntheticRelease.assets[0];
const fromSizedManifest = (asset) => releaseFromOfficialManifest({
  version: '0.1.6', platforms: {}, assets: [asset],
}, { platform: 'android', arch: 'arm64', format: 'apk', currentVersion: '0.1.5' }).assets.find(item => item.name.endsWith('.apk'))?.size ?? 0;
assert.equal(fromSizedManifest({ ...manifestAsset, size: 12_345_678 }), 12_345_678);
assert.equal(fromSizedManifest({ ...manifestAsset, size: -1 }), 0);
assert.equal(fromSizedManifest({ ...manifestAsset, size: '12345678' }), 0);
assert.equal(fromSizedManifest({ ...manifestAsset, size: 12_345_678, name: 'different.apk' }), 0);
assert.equal(fromSizedManifest({ ...manifestAsset, size: 12_345_678, browser_download_url: 'https://example.com/package.apk' }), 0);
console.log('GitHub release fallback regression cases passed');

const installed = {
  platform: 'android', arch: 'arm64', format: 'apk', currentVersion: '0.1.6',
  currentBuildTimestamp: 1_794_931_200,
};
const fixtures = { ...releaseFixture, assets: syntheticRelease.assets };
const older = () => { throw new Error('Older releases should not fetch a manifest'); };
assert.equal(await getReleaseUpdate({ ...fixtures, tag_name: 'v0.1.5' }, installed, older), null);
assert.equal(await getReleaseUpdate({ ...fixtures, tag_name: 'invalid' }, installed, older), null);
const officialManifest = build_timestamp => ({ version: '0.1.6', build_timestamp, platforms: {} });
assert.deepEqual(await getReleaseUpdate({ ...fixtures, tag_name: 'v0.1.7' }, installed, older, {
  ...officialManifest(installed.currentBuildTimestamp - 1), version: '0.1.7',
}), { sameVersion: false, buildTimestamp: installed.currentBuildTimestamp - 1 });
assert.deepEqual(await getReleaseUpdate({ ...fixtures, tag_name: 'v0.1.7' }, installed, older), {
  sameVersion: false, buildTimestamp: undefined,
});
assert.equal(await getReleaseUpdate(fixtures, { ...installed, currentBuildTimestamp: undefined }, older), null);
assert.equal(await getReleaseUpdate(releaseFixture, installed, older), null);
assert.equal(await getReleaseUpdate(fixtures, installed, older, {
  ...officialManifest(undefined), pub_date: '2026-11-20T00:00:00Z',
}), null);
for (const stamp of [installed.currentBuildTimestamp - 1, installed.currentBuildTimestamp, '1794931260', 0, 1e13]) {
  assert.equal(await getReleaseUpdate(fixtures, installed, older, officialManifest(stamp)), null);
}
assert.deepEqual(await getReleaseUpdate(fixtures, installed, async url => {
  assert.equal(url, syntheticRelease.assets[1].browser_download_url);
  return officialManifest(installed.currentBuildTimestamp + 1);
}), { sameVersion: true, buildTimestamp: installed.currentBuildTimestamp + 1 });
await assert.rejects(getReleaseUpdate(fixtures, installed, older, {
  ...officialManifest(installed.currentBuildTimestamp + 1), version: '0.1.5',
}), /清单的版本与发布标签不一致/);
console.log('Build timestamp regression cases passed');

const previewTag = 'v0.1.6-pre.41.1';
const latestAndroid = {
  name: 'BJUT-Auto-Login_0.1.6-pre.41.1_Android_arm64.apk',
  browser_download_url: `https://github.com/key-zhzr/BJUT-Auto-Login/releases/download/${previewTag}/BJUT-Auto-Login_0.1.6-pre.41.1_Android_arm64.apk`,
  size: 1000,
};
const androidPreview = {
  ...officialManifest(installed.currentBuildTimestamp + 1),
  release_tag: previewTag,
  prerelease: true,
  assets: [latestAndroid],
};
const previewMac = { platform: 'macos', arch: 'arm64', format: 'dmg', currentVersion: '0.1.6' };
const stableTag = 'v0.1.7';
const stableMacAsset = {
  name: 'BJUT-Auto-Login_0.1.7_macOS_arm64.dmg',
  browser_download_url: `https://github.com/key-zhzr/BJUT-Auto-Login/releases/download/${stableTag}/BJUT-Auto-Login_0.1.7_macOS_arm64.dmg`,
  size: 2000,
};
const stable = { version: '0.1.7', release_tag: stableTag, prerelease: false, assets: [stableMacAsset] };
const readCandidate = async url => url === officialReleaseManifestUrl(previewTag) ? androidPreview : stable;
const previewRelease = releaseFromOfficialManifest(androidPreview, installed);
const stableRelease = releaseFromOfficialManifest(stable, previewMac);
assert.equal(releaseFromOfficialManifest(androidPreview, previewMac).assets.length, 1, 'partial manifests cannot invent a matching install asset');
assert.equal((await selectCompatibleUpdate([previewRelease, stableRelease], installed, true, readCandidate)).update.sameVersion, true);
assert.equal(await selectCompatibleUpdate([previewRelease, stableRelease], installed, false, readCandidate), null);
assert.equal((await selectCompatibleUpdate([previewRelease, stableRelease], previewMac, true, readCandidate)).release.tag_name, stableTag);
assert.equal((await selectOfficialUpdate([previewTag], previewMac, true, readCandidate)).release.tag_name, stableTag);
assert.equal(await getReleaseUpdate(previewRelease, { ...installed, currentBuildTimestamp: androidPreview.build_timestamp }, readCandidate), null);
assert.throws(() => releaseFromOfficialManifest({ ...androidPreview, release_tag: 'v0.1.8-pre.41.1' }, installed));
console.log('Partial pre-release and stable fallback regression cases passed');

const installedPreview = { ...installed, currentBuildTimestamp: androidPreview.build_timestamp };
const missingPreview = 'v0.1.6-pre.42.1';
const webManifests = async url => {
  if (url === officialReleaseManifestUrl(missingPreview)) throw new Error('GitHub 更新清单 HTTP 404');
  if (url === officialReleaseManifestUrl(previewTag)) return androidPreview;
  throw new Error('Unexpected release ' + url);
};
const publicTags = async () => [missingPreview, previewTag, 'v0.1.5'];
const restored = await findReinstallPackage(installedPreview, publicTags, webManifests);
assert.equal(restored.release.tag_name, previewTag);
assert.equal(restored.asset.browser_download_url, latestAndroid.browser_download_url);
const pinned = await findReinstallPackage(
  { ...installedPreview, currentReleaseTag: previewTag },
  async () => { throw new Error('tag lookup should be unnecessary'); },
  webManifests,
);
assert.equal(pinned.asset.name, latestAndroid.name);
assert.equal((await findReinstallPackage(
  { ...installedPreview, currentReleaseTag: missingPreview }, publicTags, webManifests,
)).release.tag_name, previewTag);
await assert.rejects(findReinstallPackage(previewMac, async () => [previewTag], webManifests), /完整包/);
await assert.rejects(findReinstallPackage(installed, async () => [previewTag], async () => stable), /不符/);
const cancelled = new AbortController();
cancelled.abort();
await assert.rejects(findReinstallPackage(installed, publicTags, webManifests, cancelled.signal), /已取消/);
const stableOnlyReads = [];
await selectOfficialUpdate([previewTag, stableTag], previewMac, false, async url => {
  stableOnlyReads.push(url);
  return stable;
});
assert.deepEqual(stableOnlyReads, [officialReleaseManifestUrl(stableTag)]);
console.log('Release-page matching, reinstall, cancellation and 404 fallback passed');

const { AccountDiscovery } = await import('../src/account-discovery.ts');
const discovery = new AccountDiscovery();
const physical = { state: 'Online', interfaceName: 'wlan0', ip: '10.0.1.2', ssid: 'campus', bssid: 'ap1' };
assert.ok(discovery.observeNetwork(physical));
assert.ok(discovery.observeAccount('student1'));
assert.ok(discovery.begin(0));
discovery.complete('student1');
for (let minute = 1; minute <= 180; minute++) {
  assert.ok(!discovery.observeNetwork({ ...physical, ssid: '', bssid: '', timestamp: String(minute) }));
  assert.ok(!discovery.observeAccount('student1@campus'));
  assert.ok(!discovery.begin(minute * 60000));
}
assert.ok(discovery.observeAccount('student2'));
assert.ok(discovery.begin(0));
assert.ok(!discovery.begin(59999));
assert.ok(discovery.begin(60000));
assert.ok(!discovery.begin(120000));
assert.ok(discovery.observeNetwork({ ...physical, bssid: 'ap2' }));
assert.ok(discovery.begin(0));
assert.ok(!discovery.observeNetwork({ state: 'Checking' }));
assert.ok(discovery.observeNetwork({ ...physical, interfaceName: 'eth0' }));
assert.ok(discovery.observeNetwork({ ...physical, physicalNetworkHandle: '42' }));
assert.ok(discovery.observeNetwork({ ...physical, physicalNetworkHandle: '43' }));
assert.ok(discovery.begin(0));
discovery.complete();
assert.ok(!discovery.begin(3600000), 'a rejected dashboard must not open another session');
assert.ok(discovery.observeNetwork({ ...physical, ip: '', ipv6: ['2001:db8::1', '2001:db8::2'] }));
assert.ok(!discovery.observeNetwork({ ...physical, ip: '', ipv6: ['2001:db8::2', '2001:db8::1'] }));
assert.ok(discovery.observeNetwork({ ...physical, adapterId: 'adapter-one' }));
assert.ok(discovery.observeNetwork({ ...physical, adapterId: 'adapter-two' }));
console.log('Dashboard discovery survives routine refreshes, re-arms on real changes and bounds failed retries');

const paymentUrl = 'weixin://wap/pay?prepayid%3Dwx1234567890&package=123&noncestr=abc123&timestamp=1784697242&sign=BgAAyf6IiX7aEIMn';
assert.equal(isTrustedWechatLaunchUrl(paymentUrl), true);
assert.equal(
  isTrustedWechatLaunchUrl('weixin://wap/pay?prepayid%3Dwx1234567890%26package%3DWAP%26noncestr%3Dabc123%26sign%3DBgAAyf6IiX7aEIMn'),
  true,
);
assert.equal(
  isTrustedWechatLaunchUrl('weixin://wap/pay?prepayid=wx1234567890&package=Sign%3DWXPay&noncestr=abc123&sign=BgAAyf6IiX7aEIMn%2B%2F%3D'),
  true,
);
assert.equal(isTrustedWechatLaunchUrl('weixin://evil/pay?prepayid=wx1'), false);
assert.equal(isTrustedWechatLaunchUrl('weixin://wap/pay?prepayid=wx123&package=WAP'), false);
assert.equal(isTrustedWechatLaunchUrl('weixin://wap/pay?prepayid=wx123&package=WAP&sign=abc%22def'), false);
const relay = new URL(buildWechatPaymentRelayUrl(paymentUrl));
assert.equal(relay.origin, 'https://red.bjutdown.work');
assert.equal(relay.search, '');
assert.equal(decodeURIComponent(relay.hash.slice(1)), paymentUrl);
console.log('WeChat relay regression cases passed');

const relaySession = await createWechatPaymentRelaySession(paymentUrl, async (_url, init) => {
  const submitted = JSON.parse(String(init.body));
  assert.equal(submitted.launchUrl, paymentUrl);
  return new Response(JSON.stringify({
    token: 'abcdefghijklmnopqrstuvwxyzABCDEFG_1234567890',
    expiresIn: 300,
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
});
const relaySessionUrl = new URL(relaySession.url);
assert.equal(relaySessionUrl.origin, 'https://red.bjutdown.work');
assert.match(relaySessionUrl.pathname, /^\/p\/[0-9A-Za-z_-]+$/);
assert.equal(relaySessionUrl.search, '');
assert.equal(relaySessionUrl.hash, '');

assert.equal(normalizeAppTheme('Apple OS 26'), 'basic');
assert.equal(normalizeAppTheme('apple27'), 'basic');
assert.equal(normalizeAppTheme('windows'), 'winui');
assert.equal(normalizeAppTheme('unsupported-theme'), 'basic');
assert.equal(normalizeAccentColor('orange'), 'orange');
assert.equal(normalizeAccentColor('unsupported-accent'), 'blue');
assert.equal(normalizeAppearanceColorMode('auto'), 'system');
assert.equal(normalizeAppearanceColorMode('unsupported-mode'), 'system');
assert.equal(resolveColorScheme('system', true), 'dark');
assert.equal(resolveColorScheme('system', false), 'light');
assert.equal(resolveColorScheme('light', true), 'light');

let legacyColorSchemeListener;
let legacyColorSchemeResult = '';
let legacyListenerRemoved = false;
const stopLegacyColorSchemeObserver = observeSystemColorScheme(
  scheme => {
    legacyColorSchemeResult = scheme;
  },
  () => ({
    matches: true,
    addListener(listener) {
      legacyColorSchemeListener = listener;
    },
    removeListener(listener) {
      legacyListenerRemoved = listener === legacyColorSchemeListener;
    },
  }),
);
assert.equal(typeof legacyColorSchemeListener, 'function');
legacyColorSchemeListener();
assert.equal(legacyColorSchemeResult, 'dark');
stopLegacyColorSchemeObserver();
assert.equal(legacyListenerRemoved, true);

let partialWebViewListener;
let partialWebViewResult = '';
observeSystemColorScheme(
  scheme => {
    partialWebViewResult = scheme;
  },
  () => ({
    matches: false,
    addEventListener() {
      throw new Error('MediaQueryList EventTarget is unavailable');
    },
    addListener(listener) {
      partialWebViewListener = listener;
    },
  }),
);
assert.equal(typeof partialWebViewListener, 'function');
partialWebViewListener();
assert.equal(partialWebViewResult, 'light');
console.log('Appearance normalization regression cases passed');

const themeBootstrap = readFileSync(new URL('../public/theme-bootstrap.js', import.meta.url), 'utf8');
function runThemeBootstrap(preferences, systemDark = false) {
  const root = {
    dataset: {},
    style: {
      colorScheme: '',
      values: {},
      setProperty(name, value) { this.values[name] = value; },
    },
  };
  const meta = { content: '' };
  vm.runInNewContext(themeBootstrap, {
    localStorage: { getItem: key => preferences[key] ?? null },
    window: { matchMedia: () => ({ matches: systemDark }) },
    document: { documentElement: root, querySelector: () => meta },
  });
  return { dataset: root.dataset, style: root.style, meta: meta.content };
}

const lightBootstrap = runThemeBootstrap({
  bjut_theme: 'basic',
  bjut_color_mode: 'light',
  bjut_accent_color: 'orange',
});
assert.equal(lightBootstrap.dataset.theme, 'basic');
assert.equal(lightBootstrap.dataset.colorScheme, 'light');
assert.equal(lightBootstrap.dataset.accent, 'orange');
assert.equal(lightBootstrap.style.values['--accent-color'], '#f59e0b');
assert.equal(lightBootstrap.meta, '#eef2f7');

const darkAppleBootstrap = runThemeBootstrap({
  bjut_theme: 'apple27',
  bjut_color_mode: 'system',
  bjut_accent_color: 'violet',
}, true);
assert.equal(darkAppleBootstrap.dataset.theme, 'basic');
assert.equal(darkAppleBootstrap.dataset.colorScheme, 'dark');
assert.equal(darkAppleBootstrap.dataset.accent, 'violet');
assert.equal(darkAppleBootstrap.style.values['--accent-color'], '#8b7cf6');
assert.equal(darkAppleBootstrap.meta, '#0f172a');

const darkWinuiBootstrap = runThemeBootstrap({
  bjut_theme: 'winui',
  bjut_color_mode: 'system',
  bjut_accent_color: 'blue',
}, true);
assert.equal(darkWinuiBootstrap.dataset.theme, 'winui');
assert.equal(darkWinuiBootstrap.dataset.colorScheme, 'dark');
assert.equal(darkWinuiBootstrap.dataset.accent, 'blue');
assert.equal(darkWinuiBootstrap.meta, '#202020');

const fallbackBootstrap = runThemeBootstrap({
  bjut_theme: 'removed-theme',
  bjut_color_mode: 'unsupported',
  bjut_accent_color: 'unsupported',
});
assert.equal(fallbackBootstrap.dataset.theme, 'basic');
assert.equal(fallbackBootstrap.dataset.colorScheme, 'light');
assert.equal(fallbackBootstrap.dataset.accent, 'blue');
console.log('Pre-paint theme bootstrap regression cases passed');

const { compactFamilyLabel } = await import('../src/network-experience.ts');
for (const [status, label] of [['not_configured', '未配置'], ['dns_error', 'DNS 失败'], ['tls_error', 'TLS 失败'], ['timeout', '超时']]) {
  assert.equal(compactFamilyLabel({ status, durationMs: 0, addresses: [], detail: '' }), label);
}
assert.equal(compactFamilyLabel({ status: 'reachable', durationMs: 38.4, addresses: [], detail: '' }), '38 ms');
console.log('Network diagnostic label regression cases passed');

const { encodeConfigQr, ConfigQrCollector } = await import('../src/config-qr.ts');
const payload = JSON.stringify({version:3,ciphertext:'encrypted-fixture'.repeat(600)});
const frames = await encodeConfigQr(payload);
const collector = new ConfigQrCollector();
await collector.add(frames[0]);
assert.equal((await collector.add(frames[0])).received, 1);
let assembled;
for (const frame of frames.slice(1).reverse()) assembled = await collector.add(frame);
assert.equal(assembled.payload, payload);
const other = await encodeConfigQr(JSON.stringify({version:3,ciphertext:'different'}));
await assert.rejects(()=>collector.add(other[0]), /同一份/);
await assert.rejects(()=>new ConfigQrCollector().add('https:\/\/example.com'), /不是配置二维码/);
await assert.rejects(()=>encodeConfigQr('x'.repeat(128001)), /太大/);
const damaged = [...other]; damaged[0] = damaged[0].slice(0,-1)+'x';
await assert.rejects(()=>new ConfigQrCollector().add(damaged[0]), /校验失败/);
let time = 1000; const expired = new ConfigQrCollector(()=>time); await expired.add(frames[0]); time += 600001;
await assert.rejects(()=>expired.add(frames[1]), /超时/);
const compactPayload = 'BJUT4:' + 'A'.repeat(900);
const compactCollector = new ConfigQrCollector();
let compactResult;
for (const frame of await encodeConfigQr(compactPayload)) compactResult = await compactCollector.add(frame);
assert.equal(compactResult.payload, compactPayload, 'compact encrypted backups must survive QR framing');
console.log('Encrypted QR framing, duplicate, mixed and expiry cases passed');
const { rechargeServiceIsOpen } = await import('../src/recharge-hours.ts');
for (const [hour, minute, open] of [[5,59,false],[6,0,true],[22,59,true],[23,0,false],[0,0,false]]) {
  assert.equal(rechargeServiceIsOpen(Date.UTC(2026,8,21,hour-8,minute)),open);
}
console.log('Beijing recharge-hours boundaries passed');

const {
  formatDashboardTimestamp,
} = await import('../src/ui-text.ts');

{
  const today = new Date(2026, 10, 26, 14, 0, 0);
  assert.equal(formatDashboardTimestamp('2026-11-26 09:05:03', today), '09:05:03');
  assert.equal(formatDashboardTimestamp('2026-11-25 23:59:58', today), '2026-11-25 23:59:58');
  assert.equal(formatDashboardTimestamp('--', today), '--');
  assert.equal(formatDashboardTimestamp('测试', today), '测试');
  console.log('Dashboard timestamp formatting cases passed');
}

const {default:QR} = await import('qrcode');
const {default:jsQR} = await import('jsqr');
for (const text of frames) {
  const code=QR.create(text,{errorCorrectionLevel:'L'});
  const n=code.modules.size,scale=4,margin=4,size=(n+margin*2)*scale;
  const pixels=new Uint8ClampedArray(size*size*4).fill(255);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(code.modules.get(y,x))for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++) {
    const at=(((y+margin)*scale+dy)*size+(x+margin)*scale+dx)*4;
    pixels[at]=pixels[at+1]=pixels[at+2]=0;
  }
  assert.equal(jsQR(pixels,size,size)?.data,text);
}
console.log('Every generated QR frame decodes back to its encrypted content');
