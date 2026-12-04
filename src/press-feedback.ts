const RIPPLE_SELECTOR = [
  '.btn:not(.page-circle-btn):not(.btn-icon):not(.basic-sheet-icon-btn):not(#btn-scroll-logs):not(.billing-back-button)',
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
  '.switch-account-option',
  'details > summary',
].join(',');

const INNER_CONTROL_SELECTOR = 'button,a,input,select,textarea,.switch,.custom-select,[role="button"]';
const MIN_HOLD_MS = 135;
const FADE_OUT_MS = 220;

let installed = false;

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function spawnRipple(host: HTMLElement, clientX: number, clientY: number, pointerId: number): void {
  const rect = host.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;

  const isOriginUnset = clientX === 0 && clientY === 0;
  const x = isOriginUnset ? rect.width / 2 : clamp(clientX - rect.left, 0, rect.width);
  const y = isOriginUnset ? rect.height / 2 : clamp(clientY - rect.top, 0, rect.height);
  const radius = Math.hypot(Math.max(x, rect.width - x), Math.max(y, rect.height - y));
  const diameter = Math.max(8, Math.ceil(radius * 2));

  if (getComputedStyle(host).position === 'static') {
    host.classList.add('is-ripple-rel');
  }

  let rippleLayer = host.querySelector<HTMLElement>(':scope > .press-ripple-host');
  if (!rippleLayer) {
    rippleLayer = document.createElement('span');
    rippleLayer.className = 'press-ripple-host';
    rippleLayer.setAttribute('aria-hidden', 'true');
    host.append(rippleLayer);
  }

  const wave = document.createElement('span');
  wave.className = 'press-ripple-wave';
  if (host.matches('.btn-primary, .btn-danger-solid, .page-circle-btn-primary')) {
    wave.classList.add('is-solid-fill');
  }
  wave.style.width = `${diameter}px`;
  wave.style.height = `${diameter}px`;
  wave.style.left = `${(x - radius).toFixed(1)}px`;
  wave.style.top = `${(y - radius).toFixed(1)}px`;
  rippleLayer.append(wave);

  // Commit initial scale(0) before transitioning to scale(1).
  void wave.offsetWidth;
  wave.classList.add('is-active');

  const startedAt = performance.now();
  let released = false;
  let cleaned = false;
  let releaseTimer: number | null = null;
  let removeTimer: number | null = null;

  const cleanupWave = () => {
    if (cleaned) return;
    cleaned = true;
    if (releaseTimer !== null) window.clearTimeout(releaseTimer);
    if (removeTimer !== null) window.clearTimeout(removeTimer);
    wave.remove();
    if (rippleLayer && rippleLayer.childElementCount === 0) {
      rippleLayer.remove();
    }
  };

  const beginRelease = () => {
    if (released || cleaned) return;
    released = true;
    window.removeEventListener('pointerup', onRelease);
    window.removeEventListener('pointercancel', onRelease);
    host.removeEventListener('pointerleave', onLeave);

    const remainingHold = Math.max(0, MIN_HOLD_MS - (performance.now() - startedAt));
    releaseTimer = window.setTimeout(() => {
      releaseTimer = null;
      if (!wave.isConnected) {
        cleanupWave();
        return;
      }
      wave.classList.add('is-releasing');
      wave.addEventListener('transitionend', cleanupWave, { once: true });
      removeTimer = window.setTimeout(cleanupWave, FADE_OUT_MS + 90);
    }, remainingHold);
  };

  const onRelease = (event: PointerEvent) => {
    if (event.pointerId === pointerId) beginRelease();
  };

  const onLeave = (event: PointerEvent) => {
    if (event.pointerId === pointerId && event.pointerType === 'mouse') {
      beginRelease();
    }
  };

  window.addEventListener('pointerup', onRelease);
  window.addEventListener('pointercancel', onRelease);
  host.addEventListener('pointerleave', onLeave);
}

/**
 * Installs FlClash-style pointer-origin ripple expansion on list rows, menus,
 * and standard buttons, working alongside tactile CSS scale-up rules.
 */
export function setupPressFeedback(): void {
  if (installed || typeof document === 'undefined') return;
  installed = true;

  document.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (prefersReducedMotion()) return;

    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const host = target.closest<HTMLElement>(RIPPLE_SELECTOR);
    if (!host) return;
    if (host.matches(':disabled, [aria-disabled="true"]') || host.closest('.is-disabled')) return;
    if (target.closest('.switch, .drag-handle, .titlebar-button')) return;
    if (host.closest('body:not(.is-desktop) #nav, body:not(.is-desktop) .billing-mobile-nav')) return;

    const innerControl = target.closest<HTMLElement>(INNER_CONTROL_SELECTOR);
    if (innerControl && innerControl !== host && host.contains(innerControl)) return;

    spawnRipple(host, event.clientX, event.clientY, event.pointerId);
  });
}
