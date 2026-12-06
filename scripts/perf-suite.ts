import { hideRegressionPanel } from './liquid-glass-perf-shared';

export interface ScenarioMetrics {
  name: string;
  frames: number;
  fps: number;
  avgMs: number;
  p95Ms: number;
  maxMs: number;
  workMs: number;
  jank90: number;
  jank60: number;
  durationMs: number;
}

declare global {
  interface Window {
    __PERF_SUITE_READY__?: boolean;
    __runPerfSuite?: (subset?: string[]) => Promise<ScenarioMetrics[]>;
  }
}

const url = new URL(location.href);
if (!url.searchParams.has('platform')) {
  url.searchParams.set('platform', 'android');
  history.replaceState(null, '', url.toString());
}

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

async function waitAppReady() {
  const deadline = performance.now() + 12_000;
  while (performance.now() < deadline) {
    const mask = document.getElementById('app-loading-mask');
    const nav = document.querySelector('#nav .nav-item[data-target="dashboard"]');
    if (nav && (!mask || !mask.classList.contains('is-visible'))) return;
    await sleep(50);
  }
}

async function sampleWindow(
  name: string,
  durationMs: number,
  onFrame?: (elapsedMs: number) => void,
): Promise<ScenarioMetrics> {
  const deltas: number[] = [];
  const works: number[] = [];
  const chan = new MessageChannel();
  let pendingStart = 0;
  let recording = false;
  chan.port1.onmessage = () => {
    if (!recording || !pendingStart) return;
    const w = performance.now() - pendingStart;
    pendingStart = 0;
    if (w >= 0 && w < 250) works.push(w);
  };

  await new Promise<void>(resolve => {
    const start = performance.now();
    let prev = start;
    const step = (now: number) => {
      const tickStart = performance.now();
      const dt = now - prev;
      prev = now;
      const elapsed = now - start;
      if (elapsed > 32) {
        deltas.push(dt);
      }
      onFrame?.(elapsed);
      recording = elapsed > 32 && elapsed < durationMs;
      if (recording) {
        pendingStart = tickStart;
        chan.port2.postMessage(null);
      }
      if (elapsed < durationMs) {
        requestAnimationFrame(step);
      } else {
        resolve();
      }
    };
    requestAnimationFrame(step);
  });

  chan.port1.close();
  chan.port2.close();

  if (deltas.length === 0) {
    return { name, frames: 0, fps: 0, avgMs: 0, p95Ms: 0, maxMs: 0, workMs: 0, jank90: 0, jank60: 0, durationMs: 0 };
  }
  const total = deltas.reduce((s, d) => s + d, 0);
  const avgMs = total / deltas.length;
  const sorted = [...deltas].sort((a, b) => a - b);
  const p95Ms = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
  const maxMs = sorted[sorted.length - 1];
  const workMs = works.length ? +(works.reduce((s, w) => s + w, 0) / works.length).toFixed(2) : 0;
  return {
    name,
    frames: deltas.length,
    fps: +(1000 / Math.max(0.1, avgMs)).toFixed(1),
    avgMs: +avgMs.toFixed(2),
    p95Ms: +p95Ms.toFixed(2),
    maxMs: +maxMs.toFixed(1),
    workMs,
    jank90: deltas.filter(d => d > 12.8).length,
    jank60: deltas.filter(d => d > 18.5).length,
    durationMs: Math.round(total),
  };
}

function clickEl(selector: string) {
  document.querySelector<HTMLElement>(selector)?.click();
}

const SCENARIOS: Array<{ name: string; run: () => Promise<ScenarioMetrics> }> = [
  {
    name: '1-nav-droplet-switch',
    run: async () => {
      clickEl('#nav .nav-item[data-target="dashboard"]');
      await sleep(160);
      let step = 0;
      const targets = ['accounts', 'diagnostics', 'logs', 'settings', 'dashboard'];
      return sampleWindow('1-nav-droplet-switch', 1400, elapsed => {
        const idx = Math.floor(elapsed / 250);
        if (idx > step && idx < targets.length + 1) {
          step = idx;
          clickEl(`#nav .nav-item[data-target="${targets[(idx - 1) % targets.length]}"]`);
        }
      });
    },
  },
  {
    name: '2-billing-source-switch',
    run: async () => {
      clickEl('#btn-open-billing');
      await sleep(320);
      const sourceButtons = Array.from(document.querySelectorAll<HTMLElement>('#btn-billing-source-router, #btn-billing-source-local'));
      let toggled = false;
      const metrics = await sampleWindow('2-billing-source-switch', 900, elapsed => {
        if (!toggled && elapsed > 180) {
          toggled = true;
          sourceButtons.find(b => b.getAttribute('aria-pressed') !== 'true')?.click();
        }
      });
      clickEl('.billing-back-button');
      await sleep(200);
      return metrics;
    },
  },
  {
    name: '3-bottom-sheet-open-close',
    run: async () => {
      clickEl('#nav .nav-item[data-target="accounts"]');
      await sleep(220);
      let phase = 0;
      const metrics = await sampleWindow('3-bottom-sheet-open-close', 950, elapsed => {
        if (phase === 0 && elapsed > 40) {
          phase = 1;
          clickEl('#btn-show-add');
        } else if (phase === 1 && elapsed > 460) {
          phase = 2;
          clickEl('#add-modal .basic-sheet-icon-btn.is-close, #btn-cancel-add');
        }
      });
      await sleep(220);
      return metrics;
    },
  },
  {
    name: '4-bottom-sheet-drag',
    run: async () => {
      clickEl('#nav .nav-item[data-target="accounts"]');
      await sleep(200);
      clickEl('#btn-show-add');
      await sleep(340);
      const handle = document.querySelector<HTMLElement>('#add-modal .basic-sheet-grabber');
      const rect = handle?.getBoundingClientRect();
      const sx = rect ? rect.left + rect.width / 2 : 180;
      const sy = rect ? rect.top + rect.height / 2 : 300;
      handle?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 91, pointerType: 'touch', isPrimary: true, clientX: sx, clientY: sy }));
      const metrics = await sampleWindow('4-bottom-sheet-drag', 700, elapsed => {
        const dy = Math.sin(Math.min(1, elapsed / 600) * Math.PI) * 90;
        handle?.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 91, pointerType: 'touch', isPrimary: true, clientX: sx, clientY: sy + dy }));
      });
      handle?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 91, pointerType: 'touch', isPrimary: true, clientX: sx, clientY: sy }));
      await sleep(220);
      clickEl('#add-modal .basic-sheet-icon-btn.is-close, #btn-cancel-add');
      await sleep(200);
      return metrics;
    },
  },
  {
    name: '5-centered-dialog-open-close',
    run: async () => {
      clickEl('#nav .nav-item[data-target="dashboard"]');
      await sleep(160);
      const alertBtn = document.getElementById('btn-about-open-update');
      void alertBtn;
      const overlay = document.getElementById('alert-modal');
      const ok = document.getElementById('btn-alert-ok');
      const msg = document.getElementById('alert-message');
      if (msg) msg.textContent = '性能测试弹窗';
      let phase = 0;
      const metrics = await sampleWindow('5-centered-dialog-open-close', 720, elapsed => {
        if (phase === 0 && elapsed > 40) {
          phase = 1;
          overlay?.classList.remove('hidden');
        } else if (phase === 1 && elapsed > 360) {
          phase = 2;
          ok?.click();
          overlay?.classList.add('hidden');
        }
      });
      await sleep(220);
      return metrics;
    },
  },
  {
    name: '6-custom-select-morph',
    run: async () => {
      clickEl('#nav .nav-item[data-target="settings"]');
      await sleep(220);
      document.querySelector<HTMLElement>('[data-settings-target="security"]')?.click();
      await sleep(260);
      let phase = 0;
      const metrics = await sampleWindow('6-custom-select-morph', 900, elapsed => {
        if (phase === 0 && elapsed > 40) {
          phase = 1;
          clickEl('#setting-vpn-compatibility .custom-select-trigger');
        } else if (phase === 1 && elapsed > 460) {
          phase = 2;
          clickEl('#setting-vpn-compatibility .custom-option.selected');
        }
      });
      clickEl('#btn-settings-back');
      await sleep(220);
      return metrics;
    },
  },
  {
    name: '7-header-overflow-menu',
    run: async () => {
      clickEl('#nav .nav-item[data-target="logs"]');
      await sleep(220);
      let phase = 0;
      const metrics = await sampleWindow('7-header-overflow-menu', 900, elapsed => {
        if (phase === 0 && elapsed > 40) {
          phase = 1;
          clickEl('#btn-logs-more');
        } else if (phase === 1 && elapsed > 450) {
          phase = 2;
          window.__handleAndroidBack?.();
        }
      });
      await sleep(220);
      return metrics;
    },
  },
  {
    name: '8-settings-subpage-transition',
    run: async () => {
      clickEl('#nav .nav-item[data-target="settings"]');
      await sleep(220);
      let phase = 0;
      const metrics = await sampleWindow('8-settings-subpage-transition', 820, elapsed => {
        if (phase === 0 && elapsed > 40) {
          phase = 1;
          document.querySelector<HTMLElement>('[data-settings-target="appearance"]')?.click();
        } else if (phase === 1 && elapsed > 400) {
          phase = 2;
          clickEl('#btn-settings-back');
        }
      });
      await sleep(200);
      return metrics;
    },
  },
  {
    name: '9-predictive-back-scrub',
    run: async () => {
      clickEl('#nav .nav-item[data-target="accounts"]');
      await sleep(240);
      window.__predictiveBackStart?.(0);
      const metrics = await sampleWindow('9-predictive-back-scrub', 700, elapsed => {
        const p = Math.sin(Math.min(1, elapsed / 600) * Math.PI) * 0.72;
        window.__predictiveBackProgress?.(p, 0);
      });
      window.__predictiveBackCommit?.();
      await sleep(220);
      return metrics;
    },
  },
  {
    name: '10-overscroll-bounce',
    run: async () => {
      clickEl('#nav .nav-item[data-target="settings"]');
      await sleep(220);
      document.querySelector<HTMLElement>('[data-settings-target="about"]')?.click();
      await sleep(240);
      const main = document.getElementById('main-content');
      main?.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true }));
      main?.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -120 }));
      const metrics = await sampleWindow('10-overscroll-bounce', 650, elapsed => {
        if (elapsed < 220) {
          main?.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -45 }));
        }
      });
      clickEl('#btn-settings-back');
      await sleep(200);
      return metrics;
    },
  },
  {
    name: '11-account-password-toggle',
    run: async () => {
      clickEl('#nav .nav-item[data-target="accounts"]');
      await sleep(220);
      let toggles = 0;
      return sampleWindow('11-account-password-toggle', 650, elapsed => {
        const step = Math.floor(elapsed / 160);
        if (step > toggles) {
          toggles = step;
          clickEl('.action-toggle-password');
        }
      });
    },
  },
  {
    name: '12-disclosure-and-press-effects',
    run: async () => {
      clickEl('#nav .nav-item[data-target="diagnostics"]');
      await sleep(220);
      clickEl('#btn-run-diagnostics');
      await sleep(200);
      const btn = document.getElementById('btn-run-diagnostics');
      const rect = btn?.getBoundingClientRect();
      btn?.dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true, pointerId: 99, pointerType: 'touch', isPrimary: true,
        clientX: rect ? rect.left + rect.width / 2 : 120, clientY: rect ? rect.top + rect.height / 2 : 120,
      }));
      let toggled = false;
      const metrics = await sampleWindow('12-disclosure-and-press-effects', 680, elapsed => {
        if (!toggled && elapsed > 180) {
          toggled = true;
          btn?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 99, pointerType: 'touch', isPrimary: true }));
          document.querySelector<HTMLElement>('.settings-nav-item')?.dispatchEvent(
            new PointerEvent('pointerdown', { bubbles: true, pointerId: 100, pointerType: 'touch', isPrimary: true }),
          );
        }
      });
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 100, pointerType: 'touch', isPrimary: true }));
      return metrics;
    },
  },
];

async function runPerfSuite(subset?: string[]): Promise<ScenarioMetrics[]> {
  await waitAppReady();
  const list = subset?.length ? SCENARIOS.filter(s => subset.includes(s.name)) : SCENARIOS;
  const results: ScenarioMetrics[] = [];
  for (const scenario of list) {
    results.push(await scenario.run());
  }
  return results;
}

(async () => {
  await import('./app-regression.ts');
  hideRegressionPanel();
  await waitAppReady();
  window.__runPerfSuite = runPerfSuite;
  window.__PERF_SUITE_READY__ = true;

  const badge = document.createElement('button');
  badge.type = 'button';
  badge.id = 'btn-run-perf-suite';
  badge.textContent = '运行 12 项性能基准';
  badge.style.cssText = [
    'position:fixed', 'top:8px', 'right:8px', 'z-index:99999',
    'padding:6px 10px', 'border-radius:999px', 'border:1px solid rgba(255,255,255,.2)',
    'background:rgba(15,23,42,.86)', 'color:#fff', 'font:600 12px/1.2 system-ui,sans-serif',
  ].join(';');
  badge.addEventListener('click', async () => {
    badge.disabled = true;
    badge.textContent = '运行中…';
    const results = await runPerfSuite();
    console.table(results);
    const minFps = Math.min(...results.map(r => r.fps));
    badge.textContent = `12项完成 · 最低 ${minFps.toFixed(1)} FPS`;
    badge.disabled = false;
  });
  document.body.appendChild(badge);
})();
