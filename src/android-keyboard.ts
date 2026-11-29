/** Keep the Android scroll area edge-to-edge with native system-bar insets and
 * stay above the keyboard, without a floating nav bar. */
export function setupAndroidKeyboard() {
  if (!document.body.classList.contains('is-android')) return;
  let lastInsetsKey = '';
  const applySafeAreaInsets = (top: number, right: number, bottom: number, left: number) => {
    const clean = (v: unknown) => {
      const n = Number(v);
      return Number.isFinite(n) && n > 0 ? +n.toFixed(2) : 0;
    };
    const t = clean(top);
    const r = clean(right);
    const b = clean(bottom);
    const l = clean(left);
    const key = `${t},${r},${b},${l}`;
    if (key === lastInsetsKey) return;
    lastInsetsKey = key;
    const style = document.documentElement.style;
    style.setProperty('--android-inset-top', `${t}px`);
    style.setProperty('--android-inset-right', `${r}px`);
    style.setProperty('--android-inset-bottom', `${b}px`);
    style.setProperty('--android-inset-left', `${l}px`);
    window.dispatchEvent(new CustomEvent('bjut-safe-area-change'));
  };

  window.__nativeSafeAreaInsets = applySafeAreaInsets;
  const rawInsets = window.AndroidBridge?.getSafeAreaInsets?.();
  if (rawInsets) {
    try {
      const parsed = JSON.parse(rawInsets) as Partial<Record<'top' | 'right' | 'bottom' | 'left', number>>;
      applySafeAreaInsets(parsed.top ?? 0, parsed.right ?? 0, parsed.bottom ?? 0, parsed.left ?? 0);
    } catch {
      // Ignore malformed native inset payloads.
    }
  }

  let nativeVisible: boolean | null = null;
  let nativeHeight = 0;
  let baseline = window.innerHeight;
  let frame: number | null = null;
  let keyboardVisible = false;
  let touchStartY = 0;

  const lockRootScroll = () => {
    if (!keyboardVisible) return;
    if (window.scrollY !== 0 || window.scrollX !== 0) {
      window.scrollTo(0, 0);
    }
    if (document.documentElement.scrollTop !== 0) {
      document.documentElement.scrollTop = 0;
    }
    if (document.body.scrollTop !== 0) {
      document.body.scrollTop = 0;
    }
    const main = document.getElementById('main-content');
    if (main && main.scrollLeft !== 0) {
      main.scrollLeft = 0;
    }
  };

  const update = () => {
    frame = null;
    const viewport = window.visualViewport;
    const height = Math.min(window.innerHeight, viewport?.height || window.innerHeight);
    const input = document.activeElement;
    const editing = input instanceof HTMLTextAreaElement || input instanceof HTMLInputElement
      && !['checkbox', 'radio', 'button', 'submit', 'file', 'range'].includes(input.type);
    if (nativeVisible !== true && !editing) baseline = window.innerHeight;
    const visible = nativeVisible ?? (editing && baseline - height > 120);
    const wasVisible = keyboardVisible;
    keyboardVisible = visible;
    document.documentElement.classList.toggle('keyboard-open', visible);
    document.body.classList.toggle('keyboard-open', visible);
    if (visible) {
      const available = nativeVisible && nativeHeight > 0 ? Math.min(height, nativeHeight) : height;
      document.documentElement.style.setProperty('--app-viewport-height', `${Math.max(1, available)}px`);
      // Hard-lock the root viewport and background page while IME is open so
      // touch drags cannot pan into blank space.
      lockRootScroll();
      requestAnimationFrame(lockRootScroll);
    } else {
      document.documentElement.style.removeProperty('--app-viewport-height');
      baseline = window.innerHeight;
    }
    if (wasVisible !== visible || visible) {
      window.dispatchEvent(new Event('bjut-page-scroll-sync'));
    }
  };
  const schedule = () => { if (frame === null) frame = requestAnimationFrame(update); };
  window.__nativeKeyboardChanged = (visible, availableHeight) => {
    nativeVisible = visible; nativeHeight = availableHeight; schedule();
  };
  document.addEventListener('touchstart', event => {
    if (!keyboardVisible || event.touches.length === 0) return;
    touchStartY = event.touches[0].clientY;
  }, { capture: true, passive: true });
  document.addEventListener('touchmove', event => {
    if (!keyboardVisible || event.touches.length === 0) return;
    const target = event.target instanceof Element ? event.target : null;
    const scrollContainer = target?.closest<HTMLElement>(
      '.modal-content, .custom-select-options, .logs-container, textarea',
    );
    if (!scrollContainer) {
      event.preventDefault();
      return;
    }
    const scrollable = scrollContainer.scrollHeight > scrollContainer.clientHeight + 1;
    if (!scrollable) {
      event.preventDefault();
      return;
    }
    const currentY = event.touches[0].clientY;
    const dy = currentY - touchStartY;
    const atTop = scrollContainer.scrollTop <= 0;
    const atBottom = scrollContainer.scrollTop + scrollContainer.clientHeight >= scrollContainer.scrollHeight - 1;
    if ((atTop && dy > 0) || (atBottom && dy < 0)) {
      event.preventDefault();
    }
  }, { capture: true, passive: false });
  window.visualViewport?.addEventListener('resize', schedule);
  window.visualViewport?.addEventListener('scroll', () => {
    lockRootScroll();
    schedule();
  });
  window.addEventListener('scroll', lockRootScroll, { passive: true });
  window.addEventListener('resize', schedule);
  document.addEventListener('focusin', () => {
    lockRootScroll();
    schedule();
  });
  document.addEventListener('focusout', schedule);
  schedule();
}
