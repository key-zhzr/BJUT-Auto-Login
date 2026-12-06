export interface PredictiveBackDeps {
  handleBack: () => boolean;
  getActiveSettingsSubpage: () => string | null;
  isLogSearchOpen: () => boolean;
  isDashboardEditMode?: () => boolean;
}

type PreviewTarget =
  | { kind: 'select'; el: HTMLElement }
  | { kind: 'menu'; el: HTMLElement }
  | { kind: 'onboarding'; el: HTMLElement; backdrop: HTMLElement }
  | { kind: 'sheet'; backdrop: HTMLElement; el: HTMLElement }
  | { kind: 'dialog'; backdrop: HTMLElement; el: HTMLElement }
  | { kind: 'log-search'; el: HTMLElement }
  | { kind: 'settings-subpage'; subpage: HTMLElement; home: HTMLElement | null }
  | { kind: 'page'; page: HTMLElement; underlay: HTMLElement | null }
  | { kind: 'reduced' };

interface PredictiveSession {
  target: PreviewTarget;
  edgeSign: number;
  progress: number;
  cancelTimer: number | null;
}

export function findTopmostVisibleOverlay(): HTMLElement | null {
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>(
      '.image-captcha-overlay:not(.hidden), .config-qr-overlay:not(.hidden), .modal-overlay:not(.hidden)',
    ),
  ).filter(el => {
    if (!el.isConnected || el.hidden) return false;
    return getComputedStyle(el).display !== 'none';
  });
  if (candidates.length === 0) return null;

  let best = candidates[0];
  let bestZ = Number.parseFloat(getComputedStyle(best).zIndex) || 0;
  for (let i = 1; i < candidates.length; i += 1) {
    const candidate = candidates[i];
    const z = Number.parseFloat(getComputedStyle(candidate).zIndex) || 0;
    if (z >= bestZ) {
      best = candidate;
      bestZ = z;
    }
  }
  return best;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function edgeDirection(edge?: number): number {
  return edge === 1 ? -1 : 1;
}

function clearStyles(el: HTMLElement | null, props: Array<keyof CSSStyleDeclaration | string>): void {
  if (!el) return;
  for (const prop of props) {
    el.style.removeProperty(String(prop));
  }
}

export function setupPredictiveBack(deps: PredictiveBackDeps) {
  let activeSession: PredictiveSession | null = null;

  const isReducedMotion = () =>
    typeof window !== 'undefined'
    && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

  const cleanupImmediate = () => {
    if (!activeSession) return;
    if (activeSession.cancelTimer !== null) {
      window.clearTimeout(activeSession.cancelTimer);
      activeSession.cancelTimer = null;
    }
    const { target } = activeSession;
    activeSession = null;

    if (target.kind === 'select' || target.kind === 'menu' || target.kind === 'log-search') {
      clearStyles(target.el, ['transform', 'opacity', 'transition', 'will-change']);
      return;
    }
    if (target.kind === 'onboarding' || target.kind === 'sheet' || target.kind === 'dialog') {
      clearStyles(target.el, ['transform', 'opacity', 'transition', 'will-change', 'border-radius']);
      clearStyles(target.backdrop, ['opacity', 'transition']);
      return;
    }
    if (target.kind === 'settings-subpage') {
      target.subpage.classList.remove('is-predictive-foreground');
      target.home?.classList.remove('is-predictive-underlay');
      clearStyles(target.subpage, ['transform', 'border-radius', 'transition', 'will-change']);
      clearStyles(target.home, ['transform', 'opacity', 'transition', 'will-change']);
      return;
    }
    if (target.kind === 'page') {
      target.page.classList.remove('is-predictive-foreground');
      target.underlay?.classList.remove('is-predictive-underlay');
      clearStyles(target.page, ['transform', 'border-radius', 'transition', 'will-change']);
      clearStyles(target.underlay, ['transform', 'opacity', 'transition', 'will-change']);
    }
  };

  const resolvePreviewTarget = (): PreviewTarget | null => {
    const openSelectMenu = document.querySelector<HTMLElement>('.custom-select.open .custom-select-options');
    if (openSelectMenu) {
      return isReducedMotion() ? { kind: 'reduced' } : { kind: 'select', el: openSelectMenu };
    }
    const openSubcard = document.querySelector<HTMLElement>('.header-overflow-menu.header-overflow-subcard.is-open');
    const openMenu = openSubcard || document.querySelector<HTMLElement>('.header-overflow-menu.is-open');
    if (openMenu) {
      return isReducedMotion() ? { kind: 'reduced' } : { kind: 'menu', el: openMenu };
    }
    const onboardingOverlay = document.querySelector<HTMLElement>('#onboarding-dialog:not(.hidden)');
    if (onboardingOverlay && !onboardingOverlay.hidden && onboardingOverlay.querySelector('form')) {
      const content = onboardingOverlay.querySelector<HTMLElement>('.modal-content') || onboardingOverlay;
      return isReducedMotion()
        ? { kind: 'reduced' }
        : { kind: 'onboarding', el: content, backdrop: onboardingOverlay };
    }
    const topmostOverlay = findTopmostVisibleOverlay();
    if (topmostOverlay) {
      if (topmostOverlay.id === 'tos-modal') {
        return null;
      }
      const content = topmostOverlay.querySelector<HTMLElement>(
        '.modal-content, .image-captcha-dialog, .config-qr-card',
      );
      if (!content || isReducedMotion()) {
        return { kind: 'reduced' };
      }
      if (topmostOverlay.dataset.basicModalKind === 'sheet') {
        return { kind: 'sheet', backdrop: topmostOverlay, el: content };
      }
      return { kind: 'dialog', backdrop: topmostOverlay, el: content };
    }
    if (deps.isLogSearchOpen()) {
      const searchEl = document.getElementById('log-search-inline');
      if (searchEl && !isReducedMotion()) {
        return { kind: 'log-search', el: searchEl };
      }
      return { kind: 'reduced' };
    }
    const activePage = document.querySelector<HTMLElement>('#main-content > .page.active');
    if (!activePage) return null;

    if (activePage.id === 'settings' && deps.getActiveSettingsSubpage()) {
      const subpage = activePage.querySelector<HTMLElement>('.settings-subpage:not([hidden])');
      const home = document.getElementById('settings-home');
      if (!subpage || isReducedMotion()) return { kind: 'reduced' };
      return { kind: 'settings-subpage', subpage, home };
    }

    if (activePage.id !== 'dashboard') {
      const dashboard = document.getElementById('dashboard');
      return isReducedMotion()
        ? { kind: 'reduced' }
        : { kind: 'page', page: activePage, underlay: dashboard };
    }

    if (deps.isDashboardEditMode?.()) {
      return { kind: 'reduced' };
    }

    // Never show predictive back preview on root #dashboard (back-to-home excluded).
    return null;
  };

  const applyProgress = (session: PredictiveSession, p: number, edgeSign: number) => {
    const progress = clamp(p, 0, 1);
    session.progress = progress;
    session.edgeSign = edgeSign;
    const { target } = session;

    if (target.kind === 'reduced') return;

    if (target.kind === 'select' || target.kind === 'menu') {
      target.el.style.transition = 'none';
      target.el.style.willChange = 'transform, opacity';
      const scale = 1 - progress * 0.08;
      target.el.style.transform = `translate3d(${(edgeSign * progress * 12).toFixed(2)}px, ${(progress * 6).toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
      target.el.style.opacity = `${(1 - progress * 0.35).toFixed(3)}`;
      return;
    }

    if (target.kind === 'sheet') {
      target.el.style.transition = 'none';
      target.el.style.willChange = 'transform';
      target.el.style.transform = `translate3d(0, ${(progress * 116).toFixed(2)}px, 0)`;
      target.backdrop.style.transition = 'none';
      target.backdrop.style.opacity = `${(1 - progress * 0.45).toFixed(3)}`;
      return;
    }

    if (target.kind === 'dialog' || target.kind === 'onboarding') {
      target.el.style.transition = 'none';
      target.el.style.willChange = 'transform, opacity';
      const scale = 1 - progress * 0.08;
      target.el.style.transform = `translate3d(${(edgeSign * progress * 18).toFixed(2)}px, 0, 0) scale(${scale.toFixed(4)})`;
      target.backdrop.style.transition = 'none';
      target.backdrop.style.opacity = `${(1 - progress * 0.4).toFixed(3)}`;
      return;
    }

    if (target.kind === 'log-search') {
      target.el.style.transition = 'none';
      target.el.style.transform = `translate3d(${(edgeSign * progress * 18).toFixed(2)}px, 0, 0)`;
      target.el.style.opacity = `${(1 - progress * 0.4).toFixed(3)}`;
      return;
    }

    if (target.kind === 'settings-subpage') {
      target.subpage.classList.add('is-predictive-foreground');
      target.home?.classList.add('is-predictive-underlay');
      target.subpage.style.transition = 'none';
      target.subpage.style.willChange = 'transform, border-radius';
      const scale = 1 - progress * 0.045;
      target.subpage.style.transform = `translate3d(${(edgeSign * progress * 48).toFixed(2)}px, 0, 0) scale(${scale.toFixed(4)})`;
      target.subpage.style.borderRadius = `${(progress * 24).toFixed(1)}px`;
      if (target.home) {
        target.home.style.transition = 'none';
        target.home.style.willChange = 'transform, opacity';
        target.home.style.transform = `scale(${(0.95 + progress * 0.05).toFixed(4)})`;
        target.home.style.opacity = `${(0.62 + progress * 0.38).toFixed(3)}`;
      }
      return;
    }

    if (target.kind === 'page') {
      target.page.classList.add('is-predictive-foreground');
      target.underlay?.classList.add('is-predictive-underlay');
      target.page.style.transition = 'none';
      target.page.style.willChange = 'transform, border-radius';
      const scale = 1 - progress * 0.05;
      target.page.style.transform = `translate3d(${(edgeSign * progress * 56).toFixed(2)}px, 0, 0) scale(${scale.toFixed(4)})`;
      target.page.style.borderRadius = `${(progress * 28).toFixed(1)}px`;
      if (target.underlay) {
        target.underlay.style.transition = 'none';
        target.underlay.style.willChange = 'transform, opacity';
        target.underlay.style.transform = `scale(${(0.95 + progress * 0.05).toFixed(4)})`;
        target.underlay.style.opacity = `${(0.58 + progress * 0.42).toFixed(3)}`;
      }
    }
  };

  const start = (edge?: number): boolean => {
    cleanupImmediate();
    const target = resolvePreviewTarget();
    if (!target) return false;
    activeSession = {
      target,
      edgeSign: edgeDirection(edge),
      progress: 0,
      cancelTimer: null,
    };
    return true;
  };

  const progress = (p: number, edge?: number): void => {
    if (!activeSession) {
      if (!start(edge)) return;
    }
    if (!activeSession) return;
    const edgeSign = edge === undefined ? activeSession.edgeSign : edgeDirection(edge);
    applyProgress(activeSession, p, edgeSign);
  };

  const cancel = (): void => {
    const session = activeSession;
    if (!session) return;
    if (session.cancelTimer !== null) {
      window.clearTimeout(session.cancelTimer);
      session.cancelTimer = null;
    }
    const { target } = session;
    if (target.kind === 'reduced' || session.progress <= 0.01) {
      cleanupImmediate();
      return;
    }

    const springTiming = 'transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 180ms ease, border-radius 180ms ease';
    if (target.kind === 'select' || target.kind === 'menu' || target.kind === 'log-search') {
      target.el.style.transition = springTiming;
      target.el.style.transform = 'translate3d(0, 0, 0) scale(1)';
      target.el.style.opacity = '1';
    } else if (target.kind === 'sheet' || target.kind === 'dialog' || target.kind === 'onboarding') {
      target.el.style.transition = springTiming;
      target.el.style.transform = 'translate3d(0, 0, 0) scale(1)';
      target.backdrop.style.transition = 'opacity 180ms ease';
      target.backdrop.style.opacity = '1';
    } else if (target.kind === 'settings-subpage') {
      target.subpage.style.transition = springTiming;
      target.subpage.style.transform = 'translate3d(0, 0, 0) scale(1)';
      target.subpage.style.borderRadius = '0px';
      if (target.home) {
        target.home.style.transition = springTiming;
        target.home.style.transform = 'scale(0.95)';
        target.home.style.opacity = '0.62';
      }
    } else if (target.kind === 'page') {
      target.page.style.transition = springTiming;
      target.page.style.transform = 'translate3d(0, 0, 0) scale(1)';
      target.page.style.borderRadius = '0px';
      if (target.underlay) {
        target.underlay.style.transition = springTiming;
        target.underlay.style.transform = 'scale(0.95)';
        target.underlay.style.opacity = '0.58';
      }
    }

    session.cancelTimer = window.setTimeout(() => {
      if (activeSession === session) cleanupImmediate();
    }, 190);
  };

  const commit = (): boolean => {
    cleanupImmediate();
    return deps.handleBack();
  };

  return { start, progress, cancel, commit };
}
