import { spawnInkSparkle } from './press-sparkle';

const SPARKLE_SELECTOR = [
  'body:not(.is-desktop) #settings-about .settings-about-actions > .btn',
  '.settings-nav-item',
  '.custom-option',
  '.header-overflow-item',
  '.desktop-context-menu-item',
  'body.is-desktop #nav .nav-item',
  'body.is-desktop #nav .nav-tree-link',
  'body.is-desktop .billing-section-nav-button',
  '.billing-package-option',
  '.billing-payment-method',
  '.network-adapter-row',
  '.diagnostic-step',
  '.switch-account-option',
  'details > summary',
  '.setting-item.is-row-interactive',
  '#dashboard-flow-card',
  '.dashboard-addable-item',
].join(',');

const ELASTIC_PRESS_SELECTOR = [
  '.btn',
  '.page-circle-btn',
  '.basic-sheet-icon-btn',
  '.dashboard-widget-remove-btn',
  '.header-overflow-trigger',
  '.logs-pill-btn',
  '.btn-icon',
  '.diagnostic-info-icon-btn',
  '.billing-back-button',
  '.account-avatar',
  '.logs-source-switcher.is-switchable',
  '.custom-select:not(.open):not(.closing):not(.is-morphing) > .custom-select-trigger',
  '#btn-scroll-logs.logs-scroll-fab.is-visible',
].join(',');

const INNER_CONTROL_SELECTOR = 'button,a,input,select,textarea,.switch,.custom-select,[role="button"]';
const MAX_PRESS_GROWTH = 16;
const PULL_STRETCH = 0.5;
const QUICK_TAP_MS = 110;
const QUICK_TAP_HOLD_MS = 95;
const PRESS_SPRING_OMEGA = 17.635; // sqrt(311), matching prism_ui _pressSpring
const PRESS_SPRING_ZETA = 0.593;
const TRACK_SPRING_OMEGA = 38;
const TRACK_SPRING_ZETA = 1.0;

interface ElasticState {
  pointerId: number;
  downX: number;
  downY: number;
  curX: number;
  curY: number;
  startedAt: number;
  releasedAt: number | null;
  held: boolean;
  lift: number;
  liftVel: number;
  pullX: number;
  pullY: number;
  pullVx: number;
  pullVy: number;
  peakApplied: boolean;
  width: number;
  height: number;
  growth: number;
  pullLimit: number;
  rafId: number | null;
  lastTs: number;
  cleanupListeners: () => void;
}

const activeElasticByHost = new WeakMap<HTMLElement, ElasticState>();
const activeElasticHosts = new Set<HTMLElement>();

let installed = false;

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function rubberBand(delta: number, limit: number): number {
  if (delta === 0 || limit <= 0) return 0;
  return limit * (1 - 1 / ((Math.abs(delta) * 0.55) / limit + 1)) * Math.sign(delta);
}

function stepSpring(
  value: number,
  velocity: number,
  target: number,
  omega: number,
  zeta: number,
  dt: number,
): [number, number] {
  const force = (target - value) * omega * omega;
  const damping = 2 * zeta * omega * velocity;
  const nextVel = velocity + (force - damping) * dt;
  const nextVal = value + nextVel * dt;
  return [nextVal, nextVel];
}

function shouldYieldToMorph(host: HTMLElement): boolean {
  if (!host.isConnected || prefersReducedMotion()) return true;
  if (host.matches(':disabled,[aria-disabled="true"]') || host.closest('.is-disabled')) return true;
  if (host.classList.contains('logs-scroll-fab') && !host.classList.contains('is-visible')) return true;
  if (host.matches('.header-overflow-trigger') && host.getAttribute('aria-expanded') === 'true') return true;
  return Boolean(
    host.closest(
      '.custom-select.open, .custom-select.closing, .custom-select.is-morphing, .header-overflow-menu.is-open, .header-overflow-menu.is-morphing',
    ),
  );
}

function stopElasticPress(host: HTMLElement, resetTransform = true): void {
  const state = activeElasticByHost.get(host);
  if (!state) return;
  if (state.rafId !== null) {
    cancelAnimationFrame(state.rafId);
    state.rafId = null;
  }
  state.cleanupListeners();
  activeElasticByHost.delete(host);
  activeElasticHosts.delete(host);
  host.classList.remove('is-elastic-pressing');
  delete host.dataset.pressEffect;
  if (resetTransform) {
    host.style.transform = '';
  }
}

function startElasticPress(
  host: HTMLElement,
  clientX: number,
  clientY: number,
  pointerId: number,
): void {
  if (shouldYieldToMorph(host)) return;

  const prev = activeElasticByHost.get(host);
  const rect = host.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;

  const width = Math.max(1, rect.width);
  const height = Math.max(1, rect.height);
  const longestSide = Math.max(width, height);
  const shortestSide = Math.min(width, height);
  const growth = clamp(Math.min(0.25, MAX_PRESS_GROWTH / longestSide), 0.04, 0.14);
  const pullLimit = clamp(shortestSide * (7 / 32), 5, 14);
  const downX = clientX === 0 && clientY === 0 ? rect.left + width * 0.5 : clientX;
  const downY = clientX === 0 && clientY === 0 ? rect.top + height * 0.5 : clientY;

  const carryLift = prev ? prev.lift : 0;
  const carryLiftVel = prev ? prev.liftVel : 0;
  const carryPullX = prev ? prev.pullX : 0;
  const carryPullY = prev ? prev.pullY : 0;
  const carryPullVx = prev ? prev.pullVx : 0;
  const carryPullVy = prev ? prev.pullVy : 0;
  if (prev) stopElasticPress(host, false);

  const now = performance.now();
  const state: ElasticState = {
    pointerId,
    downX,
    downY,
    curX: downX,
    curY: downY,
    startedAt: now,
    releasedAt: null,
    held: true,
    lift: carryLift,
    liftVel: carryLiftVel,
    pullX: carryPullX,
    pullY: carryPullY,
    pullVx: carryPullVx,
    pullVy: carryPullVy,
    peakApplied: false,
    width,
    height,
    growth,
    pullLimit,
    rafId: null,
    lastTs: now,
    cleanupListeners: () => {},
  };

  host.classList.add('is-elastic-pressing');
  host.dataset.pressEffect = 'elastic';
  activeElasticByHost.set(host, state);
  activeElasticHosts.add(host);

  const onMove = (event: PointerEvent) => {
    if (event.pointerId !== state.pointerId || !state.held) return;
    state.curX = event.clientX;
    state.curY = event.clientY;
  };

  const release = () => {
    if (!state.held) return;
    state.held = false;
    state.releasedAt = performance.now();
    if (state.releasedAt - state.startedAt < QUICK_TAP_MS && state.lift < 0.92) {
      state.lift = Math.max(state.lift, 0.92);
      state.peakApplied = true;
    }
    state.cleanupListeners();
  };

  const onUp = (event: PointerEvent) => {
    if (event.pointerId === state.pointerId) release();
  };

  const onLeave = (event: PointerEvent) => {
    if (event.pointerId === state.pointerId && event.pointerType === 'mouse') {
      release();
    }
  };

  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  host.addEventListener('pointerleave', onLeave);
  state.cleanupListeners = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    host.removeEventListener('pointerleave', onLeave);
  };

  const tick = (ts: number) => {
    if (activeElasticByHost.get(host) !== state) return;
    if (shouldYieldToMorph(host)) {
      stopElasticPress(host, true);
      return;
    }

    const rawDt = Math.max(0.001, (ts - state.lastTs) / 1000);
    state.lastTs = ts;
    const steps = rawDt > 0.014 ? 2 : 1;
    const dt = clamp(rawDt / steps, 0.001, 0.016);

    const holdActive = state.held
      || (state.peakApplied && state.releasedAt !== null && ts - state.releasedAt < QUICK_TAP_HOLD_MS);
    const targetLift = holdActive ? 1 : 0;
    const targetPullX = state.held ? rubberBand(state.curX - state.downX, state.pullLimit) : 0;
    const targetPullY = state.held ? rubberBand(state.curY - state.downY, state.pullLimit) : 0;

    for (let i = 0; i < steps; i += 1) {
      [state.lift, state.liftVel] = stepSpring(
        state.lift,
        state.liftVel,
        targetLift,
        PRESS_SPRING_OMEGA,
        PRESS_SPRING_ZETA,
        dt,
      );
      [state.pullX, state.pullVx] = stepSpring(
        state.pullX,
        state.pullVx,
        targetPullX,
        TRACK_SPRING_OMEGA,
        TRACK_SPRING_ZETA,
        dt,
      );
      [state.pullY, state.pullVy] = stepSpring(
        state.pullY,
        state.pullVy,
        targetPullY,
        TRACK_SPRING_OMEGA,
        TRACK_SPRING_ZETA,
        dt,
      );
    }

    const swell = Math.max(0.96, 1 + state.lift * state.growth);
    const sx = swell * (1 + (Math.abs(state.pullX) / state.width) * PULL_STRETCH);
    const sy = swell * (1 + (Math.abs(state.pullY) / state.height) * PULL_STRETCH);
    host.style.transform = `translate3d(${state.pullX.toFixed(2)}px, ${state.pullY.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;

    const settled = !holdActive
      && Math.abs(state.lift) < 0.002
      && Math.abs(state.liftVel) < 0.01
      && Math.hypot(state.pullX, state.pullY) < 0.08
      && Math.hypot(state.pullVx, state.pullVy) < 0.5;
    if (settled) {
      stopElasticPress(host, true);
      return;
    }

    state.rafId = requestAnimationFrame(tick);
  };

  state.rafId = requestAnimationFrame(tick);
}

/**
 * Installs FlClash-style InkSparkle shader waves on rows/cards/surfaces and
 * spring ElasticPress (scale-up + pointer-follow displacement) on buttons.
 */
function stopAllActiveElasticPresses(): void {
  for (const host of Array.from(activeElasticHosts)) {
    stopElasticPress(host);
  }
}

export function setupPressFeedback(): void {
  if (installed || typeof document === 'undefined') return;
  installed = true;

  const reducedMotionQuery = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : undefined;
  reducedMotionQuery?.addEventListener('change', (event) => {
    if (event.matches) {
      stopAllActiveElasticPresses();
    }
  });

  document.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (prefersReducedMotion()) {
      stopAllActiveElasticPresses();
      return;
    }

    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.closest('.switch, .drag-handle, .titlebar-button')) return;
    if (!document.body.classList.contains('is-desktop') && target.closest('#nav, .billing-mobile-nav')) return;

    const sparkleHost = target.closest<HTMLElement>(SPARKLE_SELECTOR);
    const elasticHost = target.closest<HTMLElement>(ELASTIC_PRESS_SELECTOR);
    const host = sparkleHost && (!elasticHost || !elasticHost.contains(sparkleHost) || sparkleHost === elasticHost)
      ? sparkleHost
      : elasticHost;
    if (!host) return;
    if (host.matches(':disabled, [aria-disabled="true"]') || host.closest('.is-disabled')) return;
    if (host.id === 'dashboard-flow-card' && host.closest('#dashboard.is-editing')) return;

    const innerControl = target.closest<HTMLElement>(INNER_CONTROL_SELECTOR);
    if (innerControl && innerControl !== host && host.contains(innerControl)) return;

    if (host.matches(SPARKLE_SELECTOR)) {
      spawnInkSparkle(host, event.clientX, event.clientY, event.pointerId);
      return;
    }

    if (host.matches(ELASTIC_PRESS_SELECTOR)) {
      startElasticPress(host, event.clientX, event.clientY, event.pointerId);
    }
  });
}
