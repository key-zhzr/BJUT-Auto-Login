export interface PerfMetrics {
  variant: 'before' | 'after';
  mode: 'bench' | 'live';
  frames: number;
  fps: number;
  avgMs: number;
  p95Ms: number;
  maxMs: number;
  workMs: number;
  jank120: number;
  jank60: number;
  durationMs: number;
  dropletActive: boolean;
}

interface CompareCommand {
  type?: string;
  action?: 'ping' | 'run-bench';
  runId?: number;
  colorScheme?: 'light' | 'dark';
  theme?: 'basic' | 'apple27' | 'winui';
  scrollTop?: number;
}

function summarizeDeltas(
  variant: 'before' | 'after',
  mode: 'bench' | 'live',
  deltas: number[],
  dropletActive: boolean,
  workSamples: number[] = [],
  peakOverrideMs = 0,
): PerfMetrics {
  if (!deltas.length) {
    return {
      variant,
      mode,
      frames: 0,
      fps: 0,
      avgMs: 0,
      p95Ms: 0,
      maxMs: 0,
      workMs: 0,
      jank120: 0,
      jank60: 0,
      durationMs: 0,
      dropletActive,
    };
  }
  const durationMs = deltas.reduce((sum, dt) => sum + dt, 0);
  const avgMs = durationMs / deltas.length;
  const sorted = [...deltas].sort((a, b) => a - b);
  const p95Ms = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
  const maxMs = Math.max(peakOverrideMs, sorted[sorted.length - 1]);
  const workMs = workSamples.length
    ? +(workSamples.reduce((sum, w) => sum + w, 0) / workSamples.length).toFixed(2)
    : 0;
  const jank120 = deltas.filter(dt => dt > 11).length;
  const jank60 = deltas.filter(dt => dt > 19).length;
  return {
    variant,
    mode,
    frames: deltas.length,
    fps: +(1000 / Math.max(0.1, avgMs)).toFixed(1),
    avgMs: +avgMs.toFixed(2),
    p95Ms: +p95Ms.toFixed(2),
    maxMs: +maxMs.toFixed(1),
    workMs,
    jank120,
    jank60,
    durationMs: Math.round(durationMs),
    dropletActive,
  };
}

export function hideRegressionPanel() {
  const aside = document.getElementById('qa-run')?.closest('aside');
  if (aside) aside.hidden = true;
}

export function setColorScheme(scheme: 'light' | 'dark') {
  document.documentElement.dataset.colorScheme = scheme;
  document.documentElement.style.colorScheme = scheme;
}

export function setTheme(theme: 'basic' | 'apple27' | 'winui') {
  document.documentElement.dataset.theme = theme;
}

export function setMainScrollTop(scrollTop: number) {
  const main = document.getElementById('main-content');
  if (main) main.scrollTop = scrollTop;
}

export function attachPerfHarness(variant: 'before' | 'after') {
  const url = new URL(location.href);
  const isEmbed = url.searchParams.has('embed');
  let benchmarking = false;

  const badgeEl = isEmbed ? null : mountStandaloneHud(variant);

  const postToParent = (payload: Record<string, unknown>) => {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(payload, '*');
    }
  };

  const renderHud = (m: PerfMetrics) => {
    if (!badgeEl) return;
    if (!m.frames) return;
    const workPart = m.workMs > 0 ? ` · work ${m.workMs.toFixed(2)}ms` : '';
    badgeEl.textContent = `${m.fps.toFixed(0)} FPS · ${m.avgMs.toFixed(1)}ms (P95 ${m.p95Ms.toFixed(1)}ms${workPart})`;
  };

  async function waitReady() {
    const deadline = performance.now() + 10_000;
    while (performance.now() < deadline) {
      const mask = document.getElementById('app-loading-mask');
      const dash = document.querySelector('#nav .nav-item[data-target="dashboard"]');
      if (dash && (!mask || !mask.classList.contains('is-visible'))) return;
      await new Promise(resolve => setTimeout(resolve, 60));
    }
  }

  const readyPromise = waitReady().then(() => {
    (window as Window & { __LIQUID_PERF_READY__?: boolean }).__LIQUID_PERF_READY__ = true;
    postToParent({ type: 'liquid-perf-ready', variant });
  });

  async function runSweepBenchmark(): Promise<PerfMetrics> {
    benchmarking = true;
    try {
      await readyPromise;
      const nav = document.getElementById('nav');
      const first = nav?.querySelector<HTMLElement>('.nav-item[data-target="dashboard"]');
      const last = nav?.querySelector<HTMLElement>('.nav-item[data-target="settings"]');
      if (!nav || !first || !last) {
        return summarizeDeltas(variant, 'bench', [], false);
      }

      const r1 = first.getBoundingClientRect();
      const r2 = last.getBoundingClientRect();
      const x1 = r1.left + r1.width / 2;
      const x2 = r2.left + r2.width / 2;
      const y = r1.top + r1.height / 2;

      first.dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true,
        pointerId: 77,
        pointerType: 'touch',
        isPrimary: true,
        button: 0,
        buttons: 1,
        clientX: x1,
        clientY: y,
      }));

      const deltas: number[] = [];
      const workSamples: number[] = [];
      let peakFrameMs = 0;
      let dropletSeen = false;
      const warmupMs = 180;
      const sweepMs = 2000;
      const totalMs = warmupMs + sweepMs;

      // Measure main-thread JS + Style Recalc + Layout + Paint per rAF via post-frame macrotask.
      const workChan = new MessageChannel();
      let pendingWorkStart = 0;
      let recordWork = false;
      workChan.port1.onmessage = () => {
        if (!recordWork || !pendingWorkStart) return;
        const w = performance.now() - pendingWorkStart;
        pendingWorkStart = 0;
        if (w >= 0 && w < 200) workSamples.push(w);
      };

      await new Promise<void>(resolve => {
        const start = performance.now();
        let prev = start;
        const tick = (now: number) => {
          const tickStart = performance.now();
          const dt = now - prev;
          prev = now;
          const elapsed = now - start;
          peakFrameMs = Math.max(peakFrameMs, dt);
          if (elapsed > warmupMs && elapsed <= totalMs) {
            deltas.push(dt);
          }
          if (elapsed >= warmupMs) {
            const progress = Math.min(1, (elapsed - warmupMs) / sweepMs);
            // Two full back-and-forth cosine sweeps across all 5 tabs.
            const p = 0.5 - 0.5 * Math.cos(progress * Math.PI * 4);
            const cx = x1 + (x2 - x1) * p;
            window.dispatchEvent(new PointerEvent('pointermove', {
              bubbles: true,
              pointerId: 77,
              pointerType: 'touch',
              isPrimary: true,
              button: 0,
              buttons: 1,
              clientX: cx,
              clientY: y,
            }));
          }
          if (nav.classList.contains('is-droplet-active')) dropletSeen = true;
          recordWork = elapsed > warmupMs && elapsed <= totalMs;
          if (recordWork) {
            pendingWorkStart = tickStart;
            workChan.port2.postMessage(null);
          }
          if (elapsed < totalMs) {
            requestAnimationFrame(tick);
          } else {
            resolve();
          }
        };
        requestAnimationFrame(tick);
      });
      workChan.port1.close();
      workChan.port2.close();

      window.dispatchEvent(new PointerEvent('pointerup', {
        bubbles: true,
        pointerId: 77,
        pointerType: 'touch',
        isPrimary: true,
        button: 0,
        buttons: 0,
        clientX: x1,
        clientY: y,
      }));

      await new Promise(resolve => setTimeout(resolve, 180));
      const metrics = summarizeDeltas(variant, 'bench', deltas, dropletSeen, workSamples, peakFrameMs);
      renderHud(metrics);
      return metrics;
    } finally {
      benchmarking = false;
    }
  }

  // Live passive telemetry while the user drags with finger/mouse.
  let liveDeltas: number[] = [];
  let liveLast = 0;
  let liveLastPost = 0;
  let liveRaf = 0;
  const pollLive = (now: number) => {
    liveRaf = 0;
    const nav = document.getElementById('nav');
    const billing = document.querySelector<HTMLElement>('.billing-mobile-nav');
    const active = Boolean(
      nav?.classList.contains('is-droplet-active') || billing?.classList.contains('is-droplet-active'),
    );
    if (active && !benchmarking) {
      if (liveLast > 0) {
        liveDeltas.push(now - liveLast);
        if (liveDeltas.length > 90) liveDeltas.shift();
      }
      liveLast = now;
      if (liveDeltas.length >= 6 && now - liveLastPost >= 140) {
        liveLastPost = now;
        const metrics = summarizeDeltas(variant, 'live', liveDeltas, true);
        renderHud(metrics);
        postToParent({ type: 'liquid-perf-live', variant, metrics });
      }
      liveRaf = requestAnimationFrame(pollLive);
    } else {
      if (liveDeltas.length >= 6 && !benchmarking) {
        const metrics = summarizeDeltas(variant, 'live', liveDeltas, true);
        renderHud(metrics);
        postToParent({ type: 'liquid-perf-live', variant, metrics });
      }
      liveLast = 0;
      liveDeltas = [];
    }
  };

  const triggerLiveWatch = () => {
    if (!liveRaf && !benchmarking) {
      liveLast = 0;
      liveRaf = requestAnimationFrame(pollLive);
    }
  };
  document.addEventListener('pointerdown', triggerLiveWatch, true);

  function mountStandaloneHud(modeVariant: 'before' | 'after'): HTMLElement {
    const bar = document.createElement('div');
    bar.id = 'liquid-perf-banner';
    bar.style.cssText = [
      'position:fixed',
      'top:max(6px,env(safe-area-inset-top))',
      'left:0',
      'right:0',
      'z-index:25000',
      'display:flex',
      'justify-content:center',
      'padding:0 8px',
      'pointer-events:none',
    ].join(';');

    const pill = document.createElement('div');
    pill.style.cssText = [
      'pointer-events:auto',
      'display:flex',
      'flex-wrap:wrap',
      'align-items:center',
      'gap:5px',
      'max-width:100%',
      'padding:4px 9px',
      'border-radius:999px',
      'border:1px solid rgba(15,23,42,0.14)',
      'background:rgba(255,255,255,0.9)',
      'backdrop-filter:blur(12px)',
      '-webkit-backdrop-filter:blur(12px)',
      'box-shadow:0 4px 14px rgba(15,23,42,0.10)',
      'color:#0f172a',
      'font:11px/1.25 system-ui,-apple-system,sans-serif',
      'white-space:nowrap',
    ].join(';');

    const tag = document.createElement('strong');
    tag.textContent = modeVariant === 'before' ? '优化前 (Before)' : '优化后 (After)';
    tag.style.cssText = modeVariant === 'before'
      ? 'color:#b45309;font-weight:700;'
      : 'color:#047857;font-weight:700;';
    pill.append(tag);

    const metricsReadout = document.createElement('span');
    metricsReadout.textContent = '长按拖动底栏或点压测';
    metricsReadout.style.cssText = 'color:#334155;font-variant-numeric:tabular-nums;';
    pill.append(metricsReadout);

    const benchBtn = document.createElement('button');
    benchBtn.type = 'button';
    benchBtn.textContent = '拖动压测';
    benchBtn.style.cssText = 'border:0;border-radius:999px;padding:3px 8px;cursor:pointer;font:inherit;font-weight:700;background:#2563eb;color:#fff;';
    benchBtn.addEventListener('click', () => {
      if (benchmarking) return;
      benchBtn.disabled = true;
      benchBtn.textContent = '压测中…';
      void runSweepBenchmark().finally(() => {
        benchBtn.disabled = false;
        benchBtn.textContent = '拖动压测';
      });
    });
    pill.append(benchBtn);

    const themeBtn = document.createElement('button');
    themeBtn.type = 'button';
    themeBtn.textContent = '明暗';
    themeBtn.style.cssText = 'border:0;border-radius:999px;padding:3px 7px;cursor:pointer;font:inherit;font-weight:600;background:rgba(15,23,42,0.08);color:#1e293b;';
    themeBtn.addEventListener('click', () => {
      setColorScheme(document.documentElement.dataset.colorScheme === 'dark' ? 'light' : 'dark');
    });
    pill.append(themeBtn);

    const otherLink = document.createElement('a');
    otherLink.href = modeVariant === 'before'
      ? '/scripts/liquid-glass-perf-after.html'
      : '/scripts/liquid-glass-perf-before.html';
    otherLink.textContent = modeVariant === 'before' ? '看优化后' : '看优化前';
    otherLink.style.cssText = 'padding:3px 7px;border-radius:999px;text-decoration:none;background:rgba(15,23,42,0.07);color:#334155;font-weight:600;';
    pill.append(otherLink);

    const compareLink = document.createElement('a');
    compareLink.href = '/scripts/liquid-glass-perf-compare.html';
    compareLink.textContent = '同屏对比';
    compareLink.style.cssText = 'padding:3px 7px;border-radius:999px;text-decoration:none;background:rgba(37,99,235,0.12);color:#1d4ed8;font-weight:600;';
    pill.append(compareLink);

    bar.append(pill);
    document.body.append(bar);
    return metricsReadout;
  }

  window.addEventListener('message', event => {
    const data = event.data as CompareCommand | null;
    if (!data || data.type !== 'liquid-perf-compare') return;
    if (data.colorScheme === 'light' || data.colorScheme === 'dark') {
      setColorScheme(data.colorScheme);
    }
    if (data.theme === 'basic' || data.theme === 'apple27' || data.theme === 'winui') {
      setTheme(data.theme);
    }
    if (typeof data.scrollTop === 'number') {
      setMainScrollTop(data.scrollTop);
    }
    if (data.action === 'ping') {
      void readyPromise.then(() => {
        postToParent({ type: 'liquid-perf-ready', variant });
      });
    } else if (data.action === 'run-bench') {
      void runSweepBenchmark().then(metrics => {
        postToParent({ type: 'liquid-perf-result', variant, runId: data.runId ?? 0, metrics });
      });
    }
  });

  (window as Window & { __LIQUID_PERF_BENCH__?: () => Promise<PerfMetrics> }).__LIQUID_PERF_BENCH__ = runSweepBenchmark;
}
