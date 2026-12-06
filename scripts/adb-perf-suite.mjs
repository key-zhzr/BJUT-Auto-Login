#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const pkg = process.argv[2] || process.env.BJUT_ADB_PKG || 'cn.edu.bjut.al.perf';
const cdpPort = Number(process.env.BJUT_CDP_PORT || '9222');

function adb(...args) {
  return execFileSync('adb', args, { encoding: 'utf8' });
}

function tryPidof(packageName) {
  try {
    return adb('shell', 'pidof', packageName).trim().split(/\s+/)[0] || '';
  } catch {
    return '';
  }
}

const sleepMs = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const waitAsync = ms => new Promise(resolve => setTimeout(resolve, ms));

function getScreenSize() {
  const out = adb('shell', 'wm', 'size').trim();
  const match = out.match(/(\d+)x(\d+)/);
  if (!match) return { width: 1440, height: 3200 };
  return { width: Number(match[1]), height: Number(match[2]) };
}

async function connectWebView(packageName, forceColdLaunch = false) {
  if (forceColdLaunch) {
    adb('shell', 'am', 'force-stop', packageName);
    await waitAsync(350);
  }
  let pid = tryPidof(packageName);
  if (!pid) {
    adb('shell', 'monkey', '-p', packageName, '-c', 'android.intent.category.LAUNCHER', '1');
    for (let attempt = 0; attempt < 25; attempt++) {
      await waitAsync(200);
      pid = tryPidof(packageName);
      if (pid) break;
    }
  }
  assert.ok(pid, `Process ${packageName} is not running`);
  let pageTarget = null;
  for (let attempt = 0; attempt < 25; attempt++) {
    adb('forward', `tcp:${cdpPort}`, `localabstract:webview_devtools_remote_${pid}`);
    try {
      const targets = await fetch(`http://127.0.0.1:${cdpPort}/json`).then(r => r.json());
      pageTarget = targets.find(t => t.type === 'page' && t.webSocketDebuggerUrl) || targets[0] || null;
      if (pageTarget?.webSocketDebuggerUrl) break;
    } catch {
      // WebView DevTools socket may not be ready immediately on cold launch.
    }
    await waitAsync(200);
  }
  assert.ok(pageTarget?.webSocketDebuggerUrl, 'WebView CDP page target not found');

  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  ws.addEventListener('message', event => {
    const msg = JSON.parse(String(event.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    }
  });

  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

  await send('Runtime.enable');

  const evalJs = async expr => {
    const res = await send('Runtime.evaluate', {
      expression: `(async () => { ${expr} })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || JSON.stringify(res.exceptionDetails));
    }
    return res.result?.value;
  };

  const close = () => {
    try { ws.close(); } catch {}
  };
  return { evalJs, close, pid };
}

function parseGfxInfo(info) {
  const total = Number(info.match(/Total frames rendered:\s*(\d+)/)?.[1] ?? '0');
  const jankyMatch = info.match(/Janky frames:\s*(\d+)\s*\(([^)]+)\)/);
  const jankyCount = Number(jankyMatch?.[1] ?? '0');
  const jankyPct = jankyMatch?.[2] ?? '0%';
  const p50 = info.match(/50th percentile:\s*([\d.]+ms)/)?.[1] ?? '-';
  const p90 = info.match(/90th percentile:\s*([\d.]+ms)/)?.[1] ?? '-';
  const p95 = info.match(/95th percentile:\s*([\d.]+ms)/)?.[1] ?? '-';
  const p99 = info.match(/99th percentile:\s*([\d.]+ms)/)?.[1] ?? '-';
  return { total, jankyCount, jankyPct, p50, p90, p95, p99 };
}

async function runScenario(label, cdp, screen, fn) {
  await cdp.evalJs(`
    window.__adbRafSamples = [];
    window.__adbRafRunning = true;
    let prev = performance.now();
    const tick = (now) => {
      window.__adbRafSamples.push(now - prev);
      prev = now;
      if (window.__adbRafRunning) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  `);
  adb('shell', 'dumpsys', 'gfxinfo', pkg, 'reset');
  const detail = await fn();
  await waitAsync(120);
  const info = adb('shell', 'dumpsys', 'gfxinfo', pkg);
  const webPerf = await cdp.evalJs(`
    window.__adbRafRunning = false;
    const raw = (window.__adbRafSamples || []).slice(1);
    if (!raw.length) return { frames: 0, fps: 0, p95Ms: 0, maxMs: 0, jank: 0 };
    const totalMs = raw.reduce((a, b) => a + b, 0);
    const sorted = [...raw].sort((a, b) => a - b);
    const p95Ms = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
    const maxMs = sorted[sorted.length - 1];
    const jank = raw.filter(dt => dt > 14.5).length;
    return {
      frames: raw.length,
      fps: Number((raw.length / (totalMs / 1000)).toFixed(1)),
      p95Ms: Number(p95Ms.toFixed(1)),
      maxMs: Number(maxMs.toFixed(1)),
      jank,
    };
  `);
  const gfx = parseGfxInfo(info);
  const fpsStr = `${webPerf.fps}fps(n=${webPerf.frames},p95=${webPerf.p95Ms}ms,max=${webPerf.maxMs}ms,jank=${webPerf.jank})`;
  const gfxStr = `hwFrames=${String(gfx.total).padStart(3)} hwJank=${gfx.jankyCount}(${gfx.jankyPct}) p50=${gfx.p50} p90=${gfx.p90} p95=${gfx.p95} p99=${gfx.p99}`;
  console.log(`${label.padEnd(32)} | ${fpsStr.padEnd(46)} | ${gfxStr}${detail ? ` | ${detail}` : ''}`);
  return { label, webPerf, gfx, detail };
}

async function runSplitDockPageScenario(label, cdp, screen, fn) {
  await cdp.evalJs(`
    window.__adbSplitSamples = [];
    window.__adbSplitRunning = true;
    const navEl = document.getElementById('nav');
    const droplet = navEl?.querySelector('.nav-liquid-droplet');
    const pill = navEl?.querySelector('.nav-liquid-pill');
    const barSurface = navEl?.querySelector('.nav-liquid-bar-surface');
    const accent = navEl?.querySelector('.nav-liquid-accent-layer');
    let prevTs = performance.now();
    let prevSig = '';
    const tick = (now) => {
      const dt = now - prevTs;
      prevTs = now;
      const sig = [
        droplet?.style.transform || '',
        pill?.style.transform || '',
        barSurface?.style.transform || '',
        accent?.style.clipPath || '',
      ].join('|');
      const dockChanged = sig !== prevSig && prevSig !== '';
      prevSig = sig;
      const pageSliding = Boolean(
        document.querySelector('#main-content > .page:is(.page-slide-from-right, .page-slide-from-left, .page-slide-leave-left, .page-slide-leave-right)'),
      );
      window.__adbSplitSamples.push({ dt, dockChanged, pageSliding });
      if (window.__adbSplitRunning) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  `);
  adb('shell', 'dumpsys', 'gfxinfo', pkg, 'reset');
  const detail = await fn();
  await waitAsync(120);
  const info = adb('shell', 'dumpsys', 'gfxinfo', pkg);
  const split = await cdp.evalJs(`
    window.__adbSplitRunning = false;
    const raw = (window.__adbSplitSamples || []).slice(1);
    const summarize = (arr) => {
      if (!arr.length) return { n: 0, fps: 0, p50: 0, p95: 0, max: 0, gt16: 0, gt25: 0 };
      const sum = arr.reduce((a, b) => a + b.dt, 0);
      const dts = arr.map(x => x.dt).sort((a, b) => a - b);
      const pick = q => dts[Math.min(dts.length - 1, Math.floor(dts.length * q))];
      return {
        n: arr.length,
        fps: Number((arr.length / (sum / 1000)).toFixed(1)),
        p50: Number(pick(0.5).toFixed(1)),
        p95: Number(pick(0.95).toFixed(1)),
        max: Number(dts[dts.length - 1].toFixed(1)),
        gt16: arr.filter(x => x.dt > 16).length,
        gt25: arr.filter(x => x.dt > 25).length,
      };
    };
    return {
      dock: summarize(raw.filter(x => x.dockChanged)),
      page: summarize(raw.filter(x => x.pageSliding)),
    };
  `);
  const gfx = parseGfxInfo(info);
  const dockStr = `DOCK[${split.dock.fps}fps,n=${split.dock.n},p95=${split.dock.p95}ms,max=${split.dock.max}ms,>16=${split.dock.gt16}]`;
  const pageStr = `PAGE[${split.page.fps}fps,n=${split.page.n},p95=${split.page.p95}ms,max=${split.page.max}ms]`;
  const gfxStr = `hwFrames=${String(gfx.total).padStart(3)} hwJank=${gfx.jankyCount}(${gfx.jankyPct}) p50=${gfx.p50} p90=${gfx.p90} p95=${gfx.p95} p99=${gfx.p99}`;
  console.log(`${label.padEnd(32)} | ${dockStr} | ${pageStr} | ${gfxStr}${detail ? ` | ${detail}` : ''}`);
  return { label, ...split, gfx, gfxP95Ms: Number.parseFloat(gfx.p95) || 0, detail };
}

async function getPoint(cdp, screen, selectorExpr) {
  const pt = await cdp.evalJs(`
    const el = ${selectorExpr};
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      x: (r.left + r.width / 2) * (${screen.width} / window.innerWidth),
      y: (r.top + r.height / 2) * (${screen.height} / window.innerHeight),
      left: r.left, top: r.top, right: r.right, bottom: r.bottom,
      width: r.width, height: r.height,
    };
  `);
  assert.ok(pt && pt.width > 0 && pt.height > 0, `Target missing or hidden: ${selectorExpr}`);
  return { ...pt, px: Math.round(pt.x), py: Math.round(pt.y) };
}

const screen = getScreenSize();
console.log(`ADB Real-Device 90Hz Perf & Functional Suite -> ${pkg} (${screen.width}x${screen.height})`);

const cdp = await connectWebView(pkg, true);
try {
  // Wait for cold-launched WebView DOM and splash mask readiness before tapping
  for (let attempt = 0; attempt < 25; attempt++) {
    const domReady = await cdp.evalJs(`return Boolean(document.getElementById('nav'));`).catch(() => false);
    if (domReady) break;
    await waitAsync(200);
  }
  // Dismiss TOS / onboarding if present on fresh debug install
  await cdp.evalJs(`
    const tos = document.getElementById('tos-modal');
    if (tos && !tos.classList.contains('hidden')) {
      document.getElementById('btn-tos-agree')?.click();
    }
  `);
  await waitAsync(300);
  await cdp.evalJs(`
    const skipBtn = document.querySelector('#onboarding-close, .onboarding-dismiss, [data-onboarding-dismiss]');
    if (skipBtn instanceof HTMLElement) skipBtn.click();
  `);
  for (let attempt = 0; attempt < 25; attempt++) {
    const maskGone = await cdp.evalJs(`
      const nav = document.getElementById('nav');
      const mask = document.getElementById('app-loading-mask');
      const maskHidden = !mask || mask.classList.contains('hidden') || getComputedStyle(mask).display === 'none' || parseFloat(getComputedStyle(mask).opacity || '0') === 0;
      return Boolean(nav && maskHidden);
    `).catch(() => false);
    if (maskGone) break;
    await waitAsync(200);
  }

  const layoutAudit = await cdp.evalJs(`
    const hdr = document.querySelector('#dashboard > .page-header');
    const firstCard = document.querySelector('#dashboard > :not(.page-header):not([hidden])');
    const hr = hdr?.getBoundingClientRect();
    const cr = firstCard?.getBoundingClientRect();
    return {
      innerW: window.innerWidth, innerH: window.innerHeight,
      scrollTop: document.getElementById('main-content')?.scrollTop ?? 0,
      headerRect: hr ? { top: Math.round(hr.top), bottom: Math.round(hr.bottom), pos: getComputedStyle(hdr).position } : null,
      firstCardRect: cr ? { id: firstCard.id || firstCard.className, top: Math.round(cr.top), bottom: Math.round(cr.bottom) } : null,
    };
  `);
  console.log('Layout audit:', JSON.stringify(layoutAudit));

  // Pre-compute bottom dock tab screen coordinates once so tap scenarios do not
  // trigger artificial getBoundingClientRect() reflows or CDP stalls mid-animation.
  const navPts = {};
  for (const target of ['accounts', 'diagnostics', 'logs', 'settings', 'dashboard']) {
    navPts[target] = await getPoint(cdp, screen, `document.querySelector('#nav .nav-item[data-target="${target}"]')`);
  }

  // 1a. Cold-start bottom dock taps (first transitions after cold boot)
  const coldTap = await runSplitDockPageScenario('1a-liquid-dock-cold-tap', cdp, screen, async () => {
    const seq = ['accounts', 'diagnostics', 'logs', 'settings', 'dashboard'];
    for (const target of seq) {
      const pt = navPts[target];
      adb('shell', 'input', 'tap', String(pt.px), String(pt.py));
      await waitAsync(380);
    }
    const finalPage = await cdp.evalJs(`return document.querySelector('#main-content > .page.active')?.id || '';`);
    return `seq=${seq.join('->')} landed=${finalPage}`;
  });
  assert.ok(coldTap.dock.n >= 5, `Expected dock samples during cold tap, got ${coldTap.dock.n}`);

  // 1b. Rapid consecutive bottom dock tab switches (@ 160ms cadence)
  const rapidSwitch = await runSplitDockPageScenario('1b-liquid-dock-rapid-switch', cdp, screen, async () => {
    const seq = ['accounts', 'settings', 'logs', 'diagnostics', 'dashboard', 'settings', 'accounts', 'logs', 'diagnostics', 'dashboard'];
    for (const target of seq) {
      const pt = navPts[target];
      adb('shell', 'input', 'tap', String(pt.px), String(pt.py));
      await waitAsync(160);
    }
    await waitAsync(280);
    const finalPage = await cdp.evalJs(`return document.querySelector('#main-content > .page.active')?.id || '';`);
    return `taps=${seq.length} landed=${finalPage}`;
  });
  assert.ok(rapidSwitch.dock.n >= 10, `Expected dock samples during rapid switch, got ${rapidSwitch.dock.n}`);

  // 1c. Pure bottom liquid-glass dock drag on Dashboard (zero page transitions)
  const pureDrag = await runSplitDockPageScenario('1c-liquid-dock-pure-drag', cdp, screen, async () => {
    const box = await cdp.evalJs(`
      const r = document.getElementById('nav')?.getBoundingClientRect();
      if (!r) return null;
      const sx = ${screen.width} / window.innerWidth;
      const sy = ${screen.height} / window.innerHeight;
      return {
        y: Math.round((r.top + r.height * 0.5) * sy),
        x0: Math.round((r.left + r.width * 0.12) * sx),
        x1: Math.round((r.right - r.width * 0.12) * sx),
      };
    `);
    assert.ok(box && box.y > 0, 'Bottom dock missing for pure drag');
    adb('shell', 'input', 'swipe', String(box.x0), String(box.y), String(box.x1), String(box.y), '1200');
    await waitAsync(250);
    adb('shell', 'input', 'swipe', String(box.x1), String(box.y), String(box.x0), String(box.y), '1200');
    await waitAsync(250);
    return `rangeX=${box.x0}..${box.x1} y=${box.y}`;
  });
  assert.ok(pureDrag.dock.n >= 30, `Expected dock animation samples during drag, got ${pureDrag.dock.n}`);
  assert.ok(pureDrag.dock.p95 <= 20, `Dock drag p95 regressed (${pureDrag.dock.p95}ms > 20ms)`);
  assert.ok(pureDrag.gfxP95Ms <= 38, `Dock drag gfx p95 regressed (${pureDrag.gfxP95Ms}ms > 38ms)`);

  // 2. Bottom sheet open/close (3 cycles for stable 90Hz metrics)
  const accPt = await getPoint(cdp, screen, `document.querySelector('#nav .nav-item[data-target="accounts"]')`);
  adb('shell', 'input', 'tap', String(accPt.px), String(accPt.py));
  await waitAsync(400);
  await runScenario('2-bottom-sheet-open-close', cdp, screen, async () => {
    for (let i = 0; i < 3; i++) {
      const addPt = await getPoint(cdp, screen, `document.getElementById('btn-show-add')`);
      adb('shell', 'input', 'tap', String(addPt.px), String(addPt.py));
      await waitAsync(420);
      const closePt = await getPoint(cdp, screen, `document.querySelector('#add-modal .basic-sheet-icon-btn.is-close') || document.getElementById('btn-cancel-add')`);
      adb('shell', 'input', 'tap', String(closePt.px), String(closePt.py));
      await waitAsync(360);
    }
    const hidden = await cdp.evalJs(`return document.getElementById('add-modal')?.classList.contains('hidden');`);
    return `cycles=3 closed=${hidden}`;
  });

  // 3. Bottom sheet drag snap-back + drag-to-dismiss
  await runScenario('3-bottom-sheet-drag-gesture', cdp, screen, async () => {
    const addPt = await getPoint(cdp, screen, `document.getElementById('btn-show-add')`);
    adb('shell', 'input', 'tap', String(addPt.px), String(addPt.py));
    await waitAsync(420);
    const grabPt = await getPoint(cdp, screen, `document.querySelector('#add-modal .basic-sheet-grabber') || document.querySelector('#add-modal .modal-content')`);
    adb('shell', 'input', 'swipe', String(grabPt.px), String(grabPt.py), String(grabPt.px), String(grabPt.py + 55), '220');
    await waitAsync(400);
    const stayedOpen = await cdp.evalJs(`return !document.getElementById('add-modal')?.classList.contains('hidden');`);
    adb('shell', 'input', 'swipe', String(grabPt.px), String(grabPt.py), String(grabPt.px), String(grabPt.py + 520), '160');
    await waitAsync(420);
    const dismissed = await cdp.evalJs(`return document.getElementById('add-modal')?.classList.contains('hidden');`);
    return `stayedOpen=${stayedOpen} dismissed=${dismissed}`;
  });

  // 4. Dashboard scroll & edge overscroll
  const dashPt = await getPoint(cdp, screen, `document.querySelector('#nav .nav-item[data-target="dashboard"]')`);
  adb('shell', 'input', 'tap', String(dashPt.px), String(dashPt.py));
  await waitAsync(400);
  await runScenario('4-dashboard-scroll-overscroll', cdp, screen, async () => {
    const cx = Math.round(screen.width * 0.5);
    adb('shell', 'input', 'swipe', String(cx), String(Math.round(screen.height * 0.65)), String(cx), String(Math.round(screen.height * 0.32)), '240');
    await waitAsync(300);
    adb('shell', 'input', 'swipe', String(cx), String(Math.round(screen.height * 0.32)), String(cx), String(Math.round(screen.height * 0.78)), '260');
    await waitAsync(450);
    return `scrollTop=${await cdp.evalJs(`return Math.round(document.getElementById('main-content')?.scrollTop || 0);`)}`;
  });

  // 5. Short page ("数据与维护") immediate overscroll with 0 phantom scrollTop
  const setPt = await getPoint(cdp, screen, `document.querySelector('#nav .nav-item[data-target="settings"]')`);
  adb('shell', 'input', 'tap', String(setPt.px), String(setPt.py));
  await waitAsync(400);
  const advPt = await getPoint(cdp, screen, `document.querySelector('[data-settings-target="advanced"]')`);
  adb('shell', 'input', 'tap', String(advPt.px), String(advPt.py));
  await waitAsync(380);
  await runScenario('5-short-page-overscroll', cdp, screen, async () => {
    const cx = Math.round(screen.width * 0.5);
    adb('shell', 'input', 'swipe', String(cx), String(Math.round(screen.height * 0.62)), String(cx), String(Math.round(screen.height * 0.32)), '220');
    await waitAsync(420);
    const st = await cdp.evalJs(`return document.getElementById('main-content')?.scrollTop ?? -1;`);
    return `shortScrollTop=${st}`;
  });
  adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
  await waitAsync(380);

  // 6. Dropdowns: VPN compatibility + Notification mode
  await runScenario('6-dropdown-vpn-and-notif', cdp, screen, async () => {
    const secPt = await getPoint(cdp, screen, `document.querySelector('[data-settings-target="security"]')`);
    adb('shell', 'input', 'tap', String(secPt.px), String(secPt.py));
    await waitAsync(380);
    const vpnTrig = await getPoint(cdp, screen, `document.querySelector('#setting-vpn-compatibility .custom-select-trigger')`);
    adb('shell', 'input', 'tap', String(vpnTrig.px), String(vpnTrig.py));
    await waitAsync(420);
    const vpnStats = await cdp.evalJs(`
      const menu = document.querySelector('#setting-vpn-compatibility .custom-select-options');
      const r = menu?.getBoundingClientRect();
      return {
        open: Boolean(document.querySelector('#setting-vpn-compatibility.open')),
        width: Math.round(r?.width || 0),
        fitsScreen: Boolean(r && r.left >= 0 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1),
      };
    `);
    adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
    await waitAsync(300);
    adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
    await waitAsync(350);

    const notifCard = await getPoint(cdp, screen, `document.querySelector('[data-settings-target="notifications-usage"]')`);
    adb('shell', 'input', 'tap', String(notifCard.px), String(notifCard.py));
    await waitAsync(420);
    const notifTrig = await getPoint(cdp, screen, `document.querySelector('#setting-android-notification-mode .custom-select-trigger')`);
    adb('shell', 'input', 'tap', String(notifTrig.px), String(notifTrig.py));
    await waitAsync(420);
    const notifInfo = await cdp.evalJs(`
      const span = document.querySelector('#setting-android-notification-mode .custom-select-trigger span');
      const menu = document.querySelector('#setting-android-notification-mode .custom-select-options');
      const r = menu?.getBoundingClientRect();
      return span ? {
        text: span.textContent?.trim(),
        truncated: span.scrollWidth > span.clientWidth + 2,
        menuOpen: Boolean(document.querySelector('#setting-android-notification-mode.open')),
        menuWidth: Math.round(r?.width || 0),
        fitsScreen: Boolean(r && r.left >= 0 && r.right <= window.innerWidth + 1),
      } : null;
    `);
    adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
    await waitAsync(300);
    adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
    await waitAsync(380);
    return `vpn=${JSON.stringify(vpnStats)} notif=${JSON.stringify(notifInfo)}`;
  });

  // 7. Logs overflow menu + KEYCODE_BACK dismiss
  const logsPt = await getPoint(cdp, screen, `document.querySelector('#nav .nav-item[data-target="logs"]')`);
  adb('shell', 'input', 'tap', String(logsPt.px), String(logsPt.py));
  await waitAsync(400);
  await runScenario('7-logs-overflow-menu', cdp, screen, async () => {
    const trig = await getPoint(cdp, screen, `document.querySelector('#logs .header-overflow-trigger')`);
    adb('shell', 'input', 'tap', String(trig.px), String(trig.py));
    await waitAsync(360);
    const opened = await cdp.evalJs(`return Boolean(document.querySelector('#logs .header-overflow-menu.is-open'));`);
    adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
    await waitAsync(360);
    const closed = await cdp.evalJs(`return !document.querySelector('#logs .header-overflow-menu.is-open');`);
    return `opened=${opened} backClosed=${closed}`;
  });

  // 8. Account password visibility toggle (flicker check)
  adb('shell', 'input', 'tap', String(accPt.px), String(accPt.py));
  await waitAsync(400);
  await runScenario('8-account-password-toggle', cdp, screen, async () => {
    const hasPwBtn = await cdp.evalJs(`return Boolean(document.querySelector('#accounts .action-toggle-password'));`);
    if (!hasPwBtn) return 'no-saved-account-skip';
    for (let i = 0; i < 3; i++) {
      const pwPt = await getPoint(cdp, screen, `document.querySelector('#accounts .action-toggle-password')`);
      adb('shell', 'input', 'tap', String(pwPt.px), String(pwPt.py));
      await waitAsync(180);
    }
    return 'toggled=3';
  });

  // 9. Diagnostics collapsible disclosure
  const diagPt = await getPoint(cdp, screen, `document.querySelector('#nav .nav-item[data-target="diagnostics"]')`);
  adb('shell', 'input', 'tap', String(diagPt.px), String(diagPt.py));
  await waitAsync(400);
  await runScenario('9-collapsible-disclosure', cdp, screen, async () => {
    const hasToggle = await cdp.evalJs(`return Boolean(document.querySelector('#account-health-panel > summary, #diagnostics details > summary'));`);
    if (!hasToggle) return 'no-toggle';
    for (let i = 0; i < 2; i++) {
      const tPt = await getPoint(cdp, screen, `document.querySelector('#account-health-panel > summary, #diagnostics details > summary')`);
      adb('shell', 'input', 'tap', String(tPt.px), String(tPt.py));
      await waitAsync(360);
    }
    return 'toggled=2';
  });

  // 10. Predictive Back: root #dashboard excluded, real OS edge-back gesture & scrub/commit
  let nativePb = null;
  let nativeLanded = '';
  await runScenario('10-predictive-back', cdp, screen, async () => {
    adb('shell', 'input', 'tap', String(dashPt.px), String(dashPt.py));
    await waitAsync(350);
    const rootAllowed = await cdp.evalJs(`return window.__predictiveBackStart?.(0) ?? null;`);
    adb('shell', 'input', 'tap', String(accPt.px), String(accPt.py));
    await waitAsync(350);
    await cdp.evalJs(`
      const origStart = window.__predictiveBackStart;
      const origProgress = window.__predictiveBackProgress;
      const origCommit = window.__predictiveBackCommit;
      const origCancel = window.__predictiveBackCancel;
      const log = { starts: 0, progresses: 0, maxProgress: 0, commits: 0, cancels: 0, underlaySeen: false };
      window.__pbSpyLog = log;
      window.__pbSpyRestore = () => {
        if (origStart) window.__predictiveBackStart = origStart;
        if (origProgress) window.__predictiveBackProgress = origProgress;
        if (origCommit) window.__predictiveBackCommit = origCommit;
        if (origCancel) window.__predictiveBackCancel = origCancel;
        delete window.__pbSpyLog;
        delete window.__pbSpyRestore;
      };
      if (origStart) {
        window.__predictiveBackStart = (...args) => {
          log.starts += 1;
          return origStart(...args);
        };
      }
      if (origProgress) {
        window.__predictiveBackProgress = (p, ...rest) => {
          log.progresses += 1;
          if (typeof p === 'number' && p > log.maxProgress) log.maxProgress = p;
          const res = origProgress(p, ...rest);
          if (document.getElementById('dashboard')?.classList.contains('is-predictive-underlay')) {
            log.underlaySeen = true;
          }
          return res;
        };
      }
      if (origCommit) {
        window.__predictiveBackCommit = (...args) => {
          log.commits += 1;
          return origCommit(...args);
        };
      }
      if (origCancel) {
        window.__predictiveBackCancel = (...args) => {
          log.cancels += 1;
          return origCancel(...args);
        };
      }
    `);
    const edgeY = Math.round(screen.height * 0.52);
    const edgeX1 = Math.round(screen.width * 0.42);
    adb('shell', 'input', 'swipe', '4', String(edgeY), String(edgeX1), String(edgeY), '380');
    await waitAsync(480);
    nativePb = await cdp.evalJs(`return window.__pbSpyLog || null;`);
    nativeLanded = await cdp.evalJs(`return document.querySelector('#main-content > .page.active')?.id || '';`);
    await cdp.evalJs(`window.__pbSpyRestore?.();`);

    if (nativeLanded !== 'accounts') {
      adb('shell', 'input', 'tap', String(accPt.px), String(accPt.py));
      await waitAsync(350);
    }
    const scrubbed = await cdp.evalJs(`
      const ok = window.__predictiveBackStart?.(0) ?? false;
      window.__predictiveBackProgress?.(0.5, 0);
      const underlay = document.getElementById('dashboard')?.classList.contains('is-predictive-underlay') ?? false;
      window.__predictiveBackCommit?.();
      return { ok, underlay };
    `);
    await waitAsync(350);
    const backPage = await cdp.evalJs(`return document.querySelector('#main-content > .page.active')?.id;`);
    return `rootBack=${rootAllowed} nativeSwipe=${JSON.stringify(nativePb)} nativeLanded=${nativeLanded} scrub=${JSON.stringify(scrubbed)} landed=${backPage}`;
  });
  assert.strictEqual(nativeLanded, 'dashboard', `Real OS edge-back swipe should return to dashboard, got ${nativeLanded} (${JSON.stringify(nativePb)})`);
  assert.ok(nativePb && nativePb.starts >= 1 && nativePb.progresses >= 1 && nativePb.underlaySeen && nativePb.commits >= 1, `Real OS predictive-back callbacks incomplete: ${JSON.stringify(nativePb)}`);

  // 11. About update relocation + macOS gating
  await runScenario('11-about-updates-mac-gating', cdp, screen, async () => {
    adb('shell', 'input', 'tap', String(setPt.px), String(setPt.py));
    await waitAsync(380);
    const gating = await cdp.evalJs(`
      const macRow = document.getElementById('setting-macos-dock')?.closest('.setting-item');
      const macHidden = !macRow || macRow.hidden || getComputedStyle(macRow).display === 'none';
      const advHasChan = Boolean(document.querySelector('[data-settings-subpage="advanced"] #setting-update-channel'));
      const aboutHas = {
        channel: Boolean(document.querySelector('[data-settings-subpage="about"] #setting-update-channel')),
        autoCheck: Boolean(document.querySelector('[data-settings-subpage="about"] #setting-auto-check-updates')),
        interval: Boolean(document.querySelector('[data-settings-subpage="about"] #setting-update-check-interval')),
      };
      return { macHidden, advHasChan, aboutHas };
    `);
    const aboutPt = await getPoint(cdp, screen, `document.querySelector('[data-settings-target="about"]')`);
    adb('shell', 'input', 'tap', String(aboutPt.px), String(aboutPt.py));
    await waitAsync(360);
    return JSON.stringify(gating);
  });
} finally {
  cdp.close();
  try { adb('forward', '--remove-all'); } catch {}
}
