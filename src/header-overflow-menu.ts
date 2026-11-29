import {
  clamp,
  evalSpring,
  lerp,
  prefersReducedMotion,
  readTransformTranslate,
  readUntransformedRect,
  riseAndFall,
  rubberBand,
} from './flclash-morph';
import { LOG_LEVELS, logLevelFilter, logLevelLabel, type LogLevelFilter } from './log-level';

export interface HeaderOverflowMenusOptions {
  renderIcons?: (root: ParentNode) => void;
  onLogSearchToggle?: (open: boolean) => void;
  onLogSessionChange?: (session: 'all' | 'current') => void;
  onLogLevelChange?: (level: LogLevelFilter) => void;
}

export interface HeaderOverflowMenusController {
  closeAll: (immediate?: boolean) => void;
  openMenu: (menuId: string, keyboard?: boolean) => void;
  closeMenu: (menuId: string, immediate?: boolean) => void;
  setTriggerDot: (triggerOrId: string | HTMLElement, active: boolean) => void;
  setLogSearchOpen: (open: boolean, focusInput?: boolean) => void;
  isLogSearchOpen: () => boolean;
  setLogFiltersOpen: (open: boolean) => void;
  isLogFiltersOpen: () => boolean;
  syncLogHeaderState: (state?: {
    query?: string;
    session?: string;
    level?: string;
    activeModule?: string;
  }) => void;
  setLogFilterValues: (values: { session?: string; level?: string; activeModule?: string }) => void;
  setLogSourceMode: (source: 'local' | 'router', routerConnected: boolean) => void;
  destroy: () => void;
}

interface MenuLayoutMetrics {
  cardLeft: number;
  cardTop: number;
  cardWidth: number;
  cardHeight: number;
  maxHeight: number;
  targetRadius: number;
  triggerLeft: number;
  triggerTop: number;
  triggerRight: number;
  triggerWidth: number;
  triggerHeight: number;
  triggerRadius: number;
  boundTop: number;
  boundBottom: number;
  usePopover: boolean;
  opensUp: boolean;
}

interface MenuMorphSnapshot {
  top: number;
  width: number;
  height: number;
  radius: number;
  opacity: number;
  reveal: number;
  offsetX: number;
  offsetY: number;
}

const SESSION_LABELS: Record<string, string> = {
  all: '全部启动',
  current: '本次启动',
};

const FALLBACK_ICON_PATHS: Readonly<Record<string, string>> = {
  'more-vertical':
    '<circle cx="12" cy="12" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="12" cy="19" r="1"/>',
  filter:
    '<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>',
  search:
    '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  x:
    '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  'chevron-down':
    '<path d="m6 9 6 6 6-6"/>',
  'chevron-left':
    '<path d="m15 18-6-6 6-6"/>',
  check:
    '<path d="M20 6 9 17l-5-5"/>',
};

function ensureFallbackSvgIcons(root: ParentNode, renderIcons?: (root: ParentNode) => void): void {
  renderIcons?.(root);
  for (const placeholder of Array.from(root.querySelectorAll<HTMLElement>('i[data-lucide]'))) {
    const name = placeholder.getAttribute('data-lucide')?.trim() || '';
    const inner = FALLBACK_ICON_PATHS[name];
    if (!inner) continue;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('data-lucide', name);
    svg.setAttribute('data-icon-name', name);
    svg.setAttribute('data-icon-engine', 'lucide');
    svg.setAttribute('class', `lucide lucide-${name}${placeholder.className ? ` ${placeholder.className}` : ''}`);
    svg.innerHTML = inner;
    placeholder.replaceWith(svg);
  }
}

export function setOverflowTriggerActiveDot(triggerOrId: string | HTMLElement, active: boolean): void {
  const trigger = typeof triggerOrId === 'string'
    ? document.getElementById(triggerOrId)
    : triggerOrId;
  if (!trigger) return;
  trigger.classList.toggle('has-active-dot', active);
  const dot = trigger.querySelector<HTMLElement>('.header-action-dot');
  if (dot) dot.hidden = !active;
}

function supportsPopover(element: HTMLElement): boolean {
  return typeof (element as HTMLElement & { showPopover?: () => void }).showPopover === 'function';
}

class OverflowMenuInstance {
  readonly anchor: HTMLElement;
  readonly trigger: HTMLElement;
  readonly menu: HTMLElement;
  readonly innerWrap: HTMLElement;
  readonly id: string;
  private readonly usePopover: boolean;
  private isOpenState = false;
  private morphFrame: number | null = null;
  private morphMode: 'open' | 'close' | null = null;
  private morphState: MenuMorphSnapshot | null = null;
  private layoutMetrics: MenuLayoutMetrics | null = null;
  private elasticFrame: number | null = null;
  private elastic = { x: 0, y: 0, sx: 1, sy: 1 };
  private wheelPullY = 0;
  private wheelBounceTimer: number | null = null;
  private scrollAncestors: Element[] = [];
  private scrollPositions = new WeakMap<Element, { top: number; left: number }>();

  constructor(
    anchor: HTMLElement,
    trigger: HTMLElement,
    menu: HTMLElement,
    private readonly onWillOpen: (instance: OverflowMenuInstance) => void,
    private readonly onDidClose?: (instance: OverflowMenuInstance) => void,
  ) {
    this.anchor = anchor;
    this.trigger = trigger;
    this.menu = menu;
    this.id = menu.id;
    this.usePopover = supportsPopover(menu);
    if (this.usePopover && !menu.hasAttribute('popover')) {
      menu.setAttribute('popover', 'manual');
    }

    let inner = menu.querySelector<HTMLElement>(':scope > .header-overflow-menu-content');
    if (!inner) {
      inner = document.createElement('div');
      inner.className = 'header-overflow-menu-content';
      while (menu.firstChild) {
        inner.appendChild(menu.firstChild);
      }
      menu.appendChild(inner);
    }
    this.innerWrap = inner;

    menu.hidden = true;
    menu.inert = true;
    trigger.setAttribute('aria-expanded', 'false');
  }

  isOpen(): boolean {
    return this.isOpenState;
  }

  hasScrolledAncestor(target: Element): boolean {
    const before = this.scrollPositions.get(target);
    return !before
      || Math.abs(before.top - target.scrollTop) > 0.5
      || Math.abs(before.left - target.scrollLeft) > 0.5;
  }

  private getItems(): HTMLButtonElement[] {
    return Array.from(this.menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"], [role="menuitemradio"], [data-submenu-toggle]'))
      .filter(item => {
        if (item.hidden || item.disabled || item.getAttribute('aria-disabled') === 'true') return false;
        const hiddenAncestor = item.closest<HTMLElement>('[hidden]');
        return !hiddenAncestor || !this.menu.contains(hiddenAncestor);
      });
  }

  private clearTriggerInlineStyles(): void {
    this.trigger.style.opacity = '';
    this.trigger.style.filter = '';
    this.trigger.style.transform = '';
    this.trigger.style.pointerEvents = '';
  }

  private clearMorphContainerStyles(): void {
    if (this.morphFrame !== null) {
      cancelAnimationFrame(this.morphFrame);
      this.morphFrame = null;
    }
    this.morphMode = null;
    this.morphState = null;
    this.anchor.classList.remove('is-morphing');
    this.menu.classList.remove('is-morphing');
    const style = this.menu.style;
    style.width = '';
    style.height = '';
    style.borderRadius = '';
    style.transform = '';
    style.opacity = '';
    style.removeProperty('--opt-opacity');
    style.removeProperty('--opt-shift-y');
    style.removeProperty('--opt-filter');
    this.innerWrap.style.width = '';
  }

  private clearElasticState(): void {
    if (this.elasticFrame !== null) {
      cancelAnimationFrame(this.elasticFrame);
      this.elasticFrame = null;
    }
    if (this.wheelBounceTimer !== null) {
      window.clearTimeout(this.wheelBounceTimer);
      this.wheelBounceTimer = null;
    }
    this.wheelPullY = 0;
    this.elastic = { x: 0, y: 0, sx: 1, sy: 1 };
    if (this.morphMode === null) this.menu.style.transform = '';
  }

  private applyElasticTransform(x: number, y: number, sx: number, sy: number): void {
    this.elastic = { x, y, sx, sy };
    if (this.morphMode !== null) return;
    this.menu.style.transform =
      Math.abs(x) < 0.05 && Math.abs(y) < 0.05 && Math.abs(sx - 1) < 0.0005 && Math.abs(sy - 1) < 0.0005
        ? ''
        : `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
  }

  private springElasticBack(): void {
    if (this.elasticFrame !== null) cancelAnimationFrame(this.elasticFrame);
    const from = { ...this.elastic };
    if (Math.abs(from.x) < 0.2 && Math.abs(from.y) < 0.2 && Math.abs(from.sx - 1) < 0.002 && Math.abs(from.sy - 1) < 0.002) {
      this.clearElasticState();
      return;
    }
    const started = performance.now();
    const step = (now: number) => {
      if (this.morphMode !== null || !this.isOpenState) {
        this.elasticFrame = null;
        return;
      }
      const elapsedSec = (now - started) / 1000;
      const t = elapsedSec >= 0.28 ? 1 : evalSpring(elapsedSec, 380, 0.72);
      this.applyElasticTransform(lerp(from.x, 0, t), lerp(from.y, 0, t), lerp(from.sx, 1, t), lerp(from.sy, 1, t));
      if (elapsedSec >= 0.28) {
        this.elasticFrame = null;
        this.applyElasticTransform(0, 0, 1, 1);
        return;
      }
      this.elasticFrame = requestAnimationFrame(step);
    };
    this.elasticFrame = requestAnimationFrame(step);
  }

  handleWheel(event: WheelEvent): void {
    if (!this.isOpenState || !event.deltaY) return;
    event.preventDefault();
    event.stopPropagation();
    const unit = event.deltaMode === 1 ? 20 : event.deltaMode === 2 ? this.menu.clientHeight : 1;
    const delta = event.deltaY * unit;
    const prevTop = this.menu.scrollTop;
    const maxScroll = Math.max(0, this.menu.scrollHeight - this.menu.clientHeight);
    if (maxScroll > 1) {
      this.menu.scrollTop += delta;
    }
    if (this.morphMode === null) {
      const atTop = prevTop <= 0.5 && delta < 0;
      const atBottom = prevTop >= maxScroll - 0.5 && delta > 0;
      if (atTop || atBottom || maxScroll <= 1) {
        this.wheelPullY = clamp(this.wheelPullY - delta * 0.45, -72, 72);
        const pullY = rubberBand(this.wheelPullY, 12);
        const stretchY = 1 + Math.min(0.022, Math.abs(pullY) / 420);
        this.applyElasticTransform(0, pullY, 1 / Math.sqrt(stretchY), stretchY);
        if (this.wheelBounceTimer !== null) window.clearTimeout(this.wheelBounceTimer);
        this.wheelBounceTimer = window.setTimeout(() => {
          this.wheelBounceTimer = null;
          this.wheelPullY = 0;
          this.springElasticBack();
        }, 90);
      }
    }
  }

  private hideNow(): void {
    this.clearMorphContainerStyles();
    this.clearElasticState();
    this.clearTriggerInlineStyles();
    this.anchor.classList.remove('is-trigger-hidden', 'covers-anchor', 'closing');
    this.trigger.classList.remove('is-open');
    this.menu.classList.remove('is-open', 'is-closing', 'opens-up', 'covers-anchor');
    if (this.usePopover && this.menu.matches(':popover-open')) {
      try {
        (this.menu as HTMLElement & { hidePopover: () => void }).hidePopover();
      } catch {
        // Ignore if already dismissed.
      }
    }
    this.menu.hidden = true;
    this.menu.inert = true;
    this.menu.style.left = '';
    this.menu.style.top = '';
    this.menu.style.right = '';
    this.menu.style.bottom = '';
    this.menu.style.maxHeight = '';
    this.layoutMetrics = null;
    this.onDidClose?.(this);
  }

  measureAndPosition(): MenuLayoutMetrics | null {
    const triggerRect = readUntransformedRect(this.trigger);
    if (!triggerRect.width || !triggerRect.height) return null;

    const vv = window.visualViewport;
    const vpLeft = vv?.offsetLeft ?? 0;
    const vpTop = vv?.offsetTop ?? 0;
    const vpWidth = vv?.width ?? document.documentElement.clientWidth;
    const vpHeight = vv?.height ?? window.innerHeight;
    const vpRight = vpLeft + vpWidth;
    const vpBottom = vpTop + vpHeight;

    const pad = 8;
    const availableHeight = Math.max(84, vpHeight - pad * 2);
    const prevWidth = this.menu.style.width;
    const prevHeight = this.menu.style.height;
    const prevMaxHeight = this.menu.style.maxHeight;
    const prevInnerWidth = this.innerWrap.style.width;

    this.menu.style.width = '';
    this.menu.style.height = '';
    this.menu.style.maxHeight = `${availableHeight}px`;
    this.innerWrap.style.width = '';

    const measuredRect = this.menu.getBoundingClientRect();
    const cs = getComputedStyle(this.menu);
    const borderY = (Number.parseFloat(cs.borderTopWidth) || 0) + (Number.parseFloat(cs.borderBottomWidth) || 0);
    const naturalHeight = Math.ceil(Math.max(measuredRect.height, this.menu.scrollHeight + borderY));
    const cardWidth = Math.round(clamp(measuredRect.width || 212, 200, Math.min(286, vpWidth - pad * 2)));
    const cardHeight = Math.round(clamp(naturalHeight, Math.max(44, triggerRect.height), availableHeight));

    const maxLeft = Math.max(vpLeft + pad, vpRight - pad - cardWidth);
    const cardLeft = Math.round(clamp(triggerRect.right - cardWidth, vpLeft + pad, maxLeft));

    const spaceBelowFromTop = vpBottom - pad - triggerRect.top;
    const spaceAboveFromBottom = triggerRect.bottom - (vpTop + pad);
    const opensUp = spaceBelowFromTop < cardHeight && spaceAboveFromBottom > spaceBelowFromTop;

    const rawTop = opensUp
      ? triggerRect.bottom - cardHeight
      : triggerRect.top;
    const maxTop = Math.max(vpTop + pad, vpBottom - pad - cardHeight);
    const cardTop = Math.round(clamp(rawTop, vpTop + pad, maxTop));

    const triggerStyle = getComputedStyle(this.trigger);
    const triggerRadiusRaw = Number.parseFloat(triggerStyle.borderTopLeftRadius);
    const triggerRadius = Number.isFinite(triggerRadiusRaw)
      ? Math.min(Math.min(triggerRect.width, triggerRect.height) / 2, triggerRadiusRaw)
      : Math.min(triggerRect.width, triggerRect.height) / 2;
    const targetRadiusRaw = Number.parseFloat(cs.borderTopLeftRadius);
    const targetRadius = Number.isFinite(targetRadiusRaw) && targetRadiusRaw > 0 ? targetRadiusRaw : 16;

    this.menu.classList.toggle('opens-up', opensUp);
    this.menu.classList.add('covers-anchor');
    this.anchor.classList.add('covers-anchor');
    this.menu.style.left = `${cardLeft}px`;
    this.menu.style.top = `${cardTop}px`;
    this.menu.style.right = 'auto';
    this.menu.style.bottom = 'auto';

    if (this.morphMode !== null) {
      this.menu.style.width = prevWidth;
      this.menu.style.height = prevHeight;
      this.innerWrap.style.width = prevInnerWidth;
    } else {
      this.menu.style.width = `${cardWidth}px`;
      this.menu.style.maxHeight = prevMaxHeight || `${availableHeight}px`;
    }

    const metrics: MenuLayoutMetrics = {
      cardLeft,
      cardTop,
      cardWidth,
      cardHeight,
      maxHeight: availableHeight,
      targetRadius,
      triggerLeft: triggerRect.left,
      triggerTop: triggerRect.top,
      triggerRight: triggerRect.right,
      triggerWidth: triggerRect.width,
      triggerHeight: triggerRect.height,
      triggerRadius,
      boundTop: vpTop + pad,
      boundBottom: vpBottom - pad,
      usePopover: this.usePopover,
      opensUp,
    };
    this.layoutMetrics = metrics;
    return metrics;
  }

  repositionStatic(): void {
    if (!this.isOpenState || this.morphMode !== null) return;
    this.measureAndPosition();
  }

  private startOpenMorph(fromState: MenuMorphSnapshot | null): void {
    const m = this.layoutMetrics;
    if (!m || prefersReducedMotion()) {
      this.anchor.classList.add('is-trigger-hidden');
      this.menu.classList.add('is-open');
      return;
    }

    this.clearMorphContainerStyles();
    this.clearElasticState();
    this.morphMode = 'open';
    this.anchor.classList.add('is-morphing');
    this.menu.classList.add('is-morphing', 'is-open');
    this.anchor.classList.remove('is-trigger-hidden');
    this.innerWrap.style.width = `${m.cardWidth}px`;

    const isAndroid = document.body.classList.contains('is-android');
    const startW = fromState ? fromState.width : m.triggerWidth;
    const startH = fromState ? fromState.height : m.triggerHeight;
    const startTop = fromState ? fromState.top : m.triggerTop;
    const startRightOffset = fromState
      ? fromState.offsetX + fromState.width - m.cardWidth
      : m.triggerRight - (m.cardLeft + m.cardWidth);
    const startCenterY = startTop + startH / 2;
    const startReveal = fromState ? fromState.reveal : 0;
    const startOpacity = fromState ? Math.max(0.28, fromState.opacity) : 0.25;
    const started = performance.now();

    let lastOptOp = '';
    let lastOptShift = '';
    let lastOptFilter = '';
    let triggerHiddenApplied = false;

    const applyFrame = (elapsedSec: number): boolean => {
      if (!this.isOpenState || this.morphMode !== 'open') {
        this.clearMorphContainerStyles();
        if (!this.isOpenState) this.hideNow();
        return false;
      }
      const metrics = this.layoutMetrics || m;
      const targetCenterY = metrics.cardTop + metrics.cardHeight / 2;
      const progress = evalSpring(elapsedSec, 400, 0.754);
      const settled = clamp(progress, 0, 1);
      const toCard = targetCenterY - startCenterY;
      const dip = (toCard === 0 ? 1 : Math.sign(toCard))
        * (Math.min(1, Math.abs(toCard) / 30) * 14 + 0.08 * Math.abs(toCard))
        * riseAndFall(elapsedSec, 0.098, 3.3);

      const curW = clamp(
        lerp(startW, metrics.cardWidth, progress),
        Math.min(metrics.triggerWidth, metrics.cardWidth),
        metrics.cardWidth * 1.03,
      );
      const curH = Math.max(Math.min(startH, metrics.cardHeight), lerp(startH, metrics.cardHeight, progress));
      const curCenterY = lerp(startCenterY, targetCenterY, progress) + dip;
      const curTop = curCenterY - curH / 2;

      const rightShift = lerp(startRightOffset, 0, settled);
      const dx = metrics.cardWidth - curW + rightShift;
      const dy = curTop - metrics.cardTop;

      const cornersVal = 1 - evalSpring(Math.max(0, elapsedSec - 0.07), 324, 0.75);
      const curRadius = clamp(
        metrics.targetRadius + (metrics.triggerRadius - metrics.targetRadius) * Math.max(0, cornersVal),
        Math.min(metrics.triggerRadius, metrics.targetRadius),
        Math.min(curW, curH) / 2,
      );

      const under = clamp(settled / 0.25, 0, 1);
      if (under < 1) {
        this.trigger.style.opacity = (1 - under).toFixed(3);
        if (!isAndroid) this.trigger.style.filter = `blur(${(3.2 * under).toFixed(2)}px)`;
        this.trigger.style.pointerEvents = 'none';
      } else if (!triggerHiddenApplied) {
        triggerHiddenApplied = true;
        this.clearTriggerInlineStyles();
        this.anchor.classList.add('is-trigger-hidden');
      }

      const optOpacity = clamp(lerp(startReveal, 1, clamp((settled - 0.05) / 0.62, 0, 1)), 0, 1);
      const optOpStr = optOpacity.toFixed(3);
      const shiftY = -Math.max(0, metrics.cardHeight - curH) * 0.28;
      const shiftStr = `${shiftY.toFixed(1)}px`;
      const glassOpacity = clamp(lerp(startOpacity, 1, elapsedSec / 0.05), 0.25, 1);

      const s = this.menu.style;
      s.width = `${curW.toFixed(1)}px`;
      s.height = `${curH.toFixed(1)}px`;
      s.borderRadius = `${curRadius.toFixed(1)}px`;
      s.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`;
      s.opacity = glassOpacity.toFixed(3);

      if (optOpStr !== lastOptOp) {
        lastOptOp = optOpStr;
        s.setProperty('--opt-opacity', optOpStr);
      }
      if (shiftStr !== lastOptShift) {
        lastOptShift = shiftStr;
        s.setProperty('--opt-shift-y', shiftStr);
      }
      if (!isAndroid) {
        const blurPx = Math.hypot(4.2 * (1 - settled), 1.6 * riseAndFall(elapsedSec, 0.069, 2.1));
        const filterStr = blurPx > 0.2 ? `blur(${blurPx.toFixed(2)}px)` : 'none';
        if (filterStr !== lastOptFilter) {
          lastOptFilter = filterStr;
          s.setProperty('--opt-filter', filterStr);
        }
      }

      this.morphState = {
        top: curTop,
        width: curW,
        height: curH,
        radius: curRadius,
        opacity: glassOpacity,
        reveal: optOpacity,
        offsetX: dx,
        offsetY: dy,
      };
      return elapsedSec < 0.45;
    };

    applyFrame(0);
    const tick = (now: number) => {
      if (this.morphMode !== 'open') return;
      const elapsedSec = (now - started) / 1000;
      if (applyFrame(elapsedSec)) {
        this.morphFrame = requestAnimationFrame(tick);
      } else {
        this.clearMorphContainerStyles();
        if (this.isOpenState) {
          this.clearTriggerInlineStyles();
          this.anchor.classList.add('is-trigger-hidden');
          this.menu.style.width = `${(this.layoutMetrics || m).cardWidth}px`;
        }
      }
    };
    this.morphFrame = requestAnimationFrame(tick);
  }

  private startCloseMorph(): void {
    const m = this.measureAndPosition() || this.layoutMetrics;
    if (!m || prefersReducedMotion()) {
      this.hideNow();
      return;
    }

    const interrupted = this.morphMode === 'open' ? this.morphState : null;
    const elasticOffsetX = this.morphMode === null ? this.elastic.x : 0;
    const elasticOffsetY = this.morphMode === null ? this.elastic.y : 0;
    this.clearElasticState();
    this.clearMorphContainerStyles();
    this.morphMode = 'close';
    this.anchor.classList.add('closing', 'is-morphing');
    this.menu.classList.remove('is-open');
    this.menu.classList.add('is-closing', 'is-morphing');
    this.anchor.classList.remove('is-trigger-hidden');
    this.innerWrap.style.width = `${m.cardWidth}px`;

    this.trigger.style.opacity = '0';
    this.trigger.style.pointerEvents = 'none';

    const isAndroid = document.body.classList.contains('is-android');
    const triggerPage = this.anchor.closest<HTMLElement>('.page');
    const closeScrollBase = this.scrollAncestors.map(el => ({
      el,
      top: el.scrollTop,
      left: el.scrollLeft,
    }));
    const initTrigRect = readUntransformedRect(this.trigger);
    const preCloseDx = m.usePopover && Math.abs(initTrigRect.right - m.triggerRight) < 600
      ? initTrigRect.right - m.triggerRight : 0;
    const preCloseDy = m.usePopover && Math.abs(initTrigRect.top - m.triggerTop) < 1200
      ? initTrigRect.top - m.triggerTop : 0;
    const initPageTx = m.usePopover && triggerPage ? readTransformTranslate(triggerPage).x : 0;

    const startW = interrupted ? interrupted.width : m.cardWidth;
    const startH = interrupted ? interrupted.height : m.cardHeight;
    const startTop = interrupted ? interrupted.top : m.cardTop + elasticOffsetY;
    const startR = interrupted ? interrupted.radius : m.targetRadius;
    const startReveal = interrupted ? interrupted.reveal : 1;
    const startRightShift = interrupted
      ? interrupted.offsetX + interrupted.width - m.cardWidth
      : elasticOffsetX;
    const startCenterY = startTop + startH / 2;
    const triggerCenterY = m.triggerTop + m.triggerHeight / 2;
    const started = performance.now();

    let lastOptOp = '';
    let lastOptShift = '';
    let lastOptFilter = '';

    const applyFrame = (elapsedSec: number): boolean => {
      if (this.isOpenState || this.morphMode !== 'close') {
        this.morphFrame = null;
        if (!this.isOpenState) this.hideNow();
        return false;
      }

      let sinceCloseDx = 0;
      let sinceCloseDy = 0;
      if (m.usePopover) {
        for (const entry of closeScrollBase) {
          sinceCloseDx += entry.left - entry.el.scrollLeft;
          sinceCloseDy += entry.top - entry.el.scrollTop;
        }
        if (triggerPage && !triggerPage.classList.contains('active')) {
          sinceCloseDx += readTransformTranslate(triggerPage).x - initPageTx;
        }
      }

      const ringing = 1 - Math.pow(clamp((elapsedSec - 0.34) / 0.08, 0, 1), 2);
      const progress = 1 + (evalSpring(elapsedSec, 300, 0.82) - 1) * ringing;
      const clamped = clamp(progress, 0, 1);
      const toCard = startCenterY - triggerCenterY;
      const away = toCard === 0 ? 1 : Math.sign(toCard);
      const dip = Math.min(0.21 * Math.abs(toCard), 20) * riseAndFall(elapsedSec, 0.072, 2.4) * ringing;

      const curW = Math.max(m.triggerWidth, lerp(startW, m.triggerWidth, clamped));
      const curH = Math.max(m.triggerHeight, lerp(startH, m.triggerHeight, clamped));
      const curCenterY = lerp(startCenterY, triggerCenterY, clamped) + away * dip;
      const curTop = curCenterY - curH / 2;

      const endRightShift = m.triggerRight - (m.cardLeft + m.cardWidth) + preCloseDx;
      const rightShift = sinceCloseDx + lerp(startRightShift, endRightShift, clamped);
      const dx = m.cardWidth - curW + rightShift;
      const followDy = sinceCloseDy + lerp(0, preCloseDy, clamped);
      const dy = curTop - m.cardTop + followDy;

      const curRadius = clamp(
        lerp(startR, m.triggerRadius, clamped),
        Math.min(m.triggerRadius, startR),
        Math.min(curW, curH) / 2,
      );

      const outT = clamp(elapsedSec / 0.1, 0, 1);
      const reveal = outT >= 1 ? 0 : startReveal * (1 - Math.pow(outT, 0.75));
      const revealStr = reveal.toFixed(3);
      const shiftY = -Math.max(0, m.cardHeight - curH) * 0.28;
      const shiftStr = `${shiftY.toFixed(1)}px`;

      const glyphT = clamp((elapsedSec - 0.11) / 0.21, 0, 1);
      const lift = Math.min(0.2 * Math.abs(toCard), 10) * riseAndFall(elapsedSec, 0.176, 4.9) * ringing;
      this.trigger.style.opacity = glyphT.toFixed(3);
      if (!isAndroid) {
        this.trigger.style.filter = glyphT > 0.01 && glyphT < 0.98
          ? `blur(${(3.2 * (1 - glyphT)).toFixed(2)}px)` : '';
      }
      this.trigger.style.transform = lift > 0.1 ? `translate3d(0, ${(-away * lift).toFixed(2)}px, 0)` : '';
      this.trigger.style.pointerEvents = '';

      const absorbedT = clamp((elapsedSec - 0.22) / 0.16, 0, 1);
      const glassOpacity = 1 - absorbedT * absorbedT * (3 - 2 * absorbedT);

      const s = this.menu.style;
      s.width = `${curW.toFixed(1)}px`;
      s.height = `${curH.toFixed(1)}px`;
      s.borderRadius = `${curRadius.toFixed(1)}px`;
      s.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`;
      s.opacity = glassOpacity.toFixed(3);

      if (revealStr !== lastOptOp) {
        lastOptOp = revealStr;
        s.setProperty('--opt-opacity', revealStr);
      }
      if (reveal > 0.005 || !lastOptShift) {
        if (shiftStr !== lastOptShift) {
          lastOptShift = shiftStr;
          s.setProperty('--opt-shift-y', shiftStr);
        }
      }
      if (!isAndroid) {
        const blurPx = 7 * (1 - clamp(reveal, 0, 1));
        const filterStr = reveal > 0.01 && blurPx > 0.2 ? `blur(${blurPx.toFixed(2)}px)` : 'none';
        if (filterStr !== lastOptFilter) {
          lastOptFilter = filterStr;
          s.setProperty('--opt-filter', filterStr);
        }
      }

      this.morphState = {
        top: curTop + followDy,
        width: curW,
        height: curH,
        radius: curRadius,
        opacity: glassOpacity,
        reveal,
        offsetX: dx,
        offsetY: dy,
      };
      return elapsedSec < 0.4;
    };

    applyFrame(0);
    const tick = (now: number) => {
      if (this.morphMode !== 'close') return;
      const elapsedSec = (now - started) / 1000;
      if (applyFrame(elapsedSec)) {
        this.morphFrame = requestAnimationFrame(tick);
      } else {
        this.hideNow();
      }
    };
    this.morphFrame = requestAnimationFrame(tick);
  }

  open(focusMode: 'first' | 'last' | 'none' = 'none'): void {
    if (this.trigger.hasAttribute('disabled') || this.trigger.getAttribute('aria-disabled') === 'true') {
      return;
    }
    this.onWillOpen(this);
    const interruptedWasClose = this.morphMode === 'close';
    const interrupted = interruptedWasClose ? this.morphState : null;
    if (this.morphMode !== null) {
      this.clearMorphContainerStyles();
    }
    this.clearElasticState();
    this.clearTriggerInlineStyles();

    this.isOpenState = true;
    this.anchor.classList.remove('closing');
    this.menu.classList.remove('is-closing');
    this.menu.hidden = false;
    this.menu.inert = false;

    if (this.usePopover && !this.menu.matches(':popover-open')) {
      try {
        (this.menu as HTMLElement & { showPopover: () => void }).showPopover();
      } catch {
        // Fallback to fixed positioning when Top Layer popover cannot open.
      }
    }

    if (!this.measureAndPosition()) {
      this.isOpenState = false;
      this.hideNow();
      return;
    }

    this.trigger.classList.add('is-open');
    this.trigger.setAttribute('aria-expanded', 'true');

    this.scrollPositions = new WeakMap();
    this.scrollAncestors = [];
    for (let parent = this.anchor.parentElement; parent; parent = parent.parentElement) {
      this.scrollPositions.set(parent, { top: parent.scrollTop, left: parent.scrollLeft });
      if (parent.id === 'main-content' || parent.scrollHeight > parent.clientHeight || parent.scrollWidth > parent.clientWidth) {
        this.scrollAncestors.push(parent);
      }
    }

    this.startOpenMorph(interruptedWasClose ? interrupted : null);

    if (focusMode !== 'none') {
      const items = this.getItems();
      const target = focusMode === 'last' ? items[items.length - 1] : items[0];
      target?.focus({ preventScroll: true });
    }
  }

  close(options: { immediate?: boolean; restoreFocus?: boolean } = {}): void {
    if (!this.isOpenState && this.menu.hidden) return;
    this.isOpenState = false;
    this.trigger.classList.remove('is-open');
    this.trigger.setAttribute('aria-expanded', 'false');
    this.menu.inert = true;

    if (options.restoreFocus && this.trigger.isConnected) {
      this.trigger.focus({ preventScroll: true });
    }

    if (options.immediate || prefersReducedMotion()) {
      this.hideNow();
      return;
    }

    this.startCloseMorph();
  }

  handleMenuKeydown(event: KeyboardEvent): void {
    const items = this.getItems();
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close({ restoreFocus: true });
      return;
    }
    if (event.key === 'Tab') {
      this.close({ immediate: true });
      return;
    }
    if (!items.length) return;
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      items[(currentIndex + 1 + items.length) % items.length].focus({ preventScroll: true });
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      items[(currentIndex - 1 + items.length) % items.length].focus({ preventScroll: true });
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0].focus({ preventScroll: true });
    } else if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1].focus({ preventScroll: true });
    }
  }
}

let activeController: HeaderOverflowMenusController | null = null;

export function setupHeaderOverflowMenus(options: HeaderOverflowMenusOptions = {}): HeaderOverflowMenusController {
  if (activeController) {
    activeController.syncLogHeaderState();
    return activeController;
  }

  const abortController = new AbortController();
  const { signal } = abortController;

  const instances = new Map<string, OverflowMenuInstance>();
  const closeAll = (immediate = false) => {
    for (const instance of instances.values()) {
      if (instance.isOpen()) instance.close({ immediate });
    }
  };

  // Submenu accordion animation state
  const submenuAnims = new WeakMap<HTMLElement, { anim: Animation; fade: Animation; cleanup: () => void }>();

  const stopSubmenuAnim = (submenu: HTMLElement) => {
    const active = submenuAnims.get(submenu);
    if (!active) return;
    active.anim.onfinish = null;
    active.anim.cancel();
    active.fade.cancel();
    active.cleanup();
    submenuAnims.delete(submenu);
  };

  const setSubmenuExpanded = (submenuId: string, expand: boolean, immediate = false) => {
    const toggleBtn = document.querySelector<HTMLButtonElement>(`[data-submenu-toggle][aria-controls="${submenuId}"]`);
    const submenu = document.getElementById(submenuId);
    if (!submenu || !toggleBtn) return;

    const currentlyExpanded = toggleBtn.getAttribute('aria-expanded') === 'true';
    if (currentlyExpanded === expand) return;

    toggleBtn.setAttribute('aria-expanded', String(expand));
    toggleBtn.classList.toggle('is-submenu-open', expand);

    stopSubmenuAnim(submenu);
    if (immediate || prefersReducedMotion() || !submenu.animate) {
      submenu.hidden = !expand;
      return;
    }

    const logsInstance = instances.get('logs-overflow-menu');
    let fromH = submenu.hidden ? 0 : submenu.getBoundingClientRect().height;
    if (expand) {
      submenu.hidden = false;
      submenu.style.height = 'auto';
    }
    const toH = expand ? submenu.scrollHeight : 0;
    if (!expand && fromH <= 0) {
      submenu.hidden = true;
      return;
    }
    if (Math.abs(toH - fromH) < 1) {
      submenu.hidden = !expand;
      return;
    }

    const prevOverflow = submenu.style.overflow;
    const prevHeight = submenu.style.height;
    submenu.style.overflow = 'clip';
    const timing: KeyframeAnimationOptions = {
      duration: expand ? 210 : 175,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'both',
    };

    const anim = submenu.animate(
      [{ height: `${fromH}px` }, { height: `${toH}px` }],
      timing,
    );
    const fade = submenu.animate(
      expand
        ? [{ opacity: 0.15 }, { opacity: 1 }]
        : [{ opacity: 1 }, { opacity: 0.92, offset: 0.48 }, { opacity: 0, offset: 1 }],
      timing,
    );

    const cleanup = () => {
      submenu.style.overflow = prevOverflow;
      submenu.style.height = prevHeight;
    };

    submenuAnims.set(submenu, { anim, fade, cleanup });
    anim.onfinish = () => {
      if (submenuAnims.get(submenu)?.anim !== anim) return;
      submenu.hidden = !expand;
      anim.cancel();
      fade.cancel();
      cleanup();
      submenuAnims.delete(submenu);
      logsInstance?.repositionStatic();
    };
    requestAnimationFrame(() => logsInstance?.repositionStatic());
  };

  const collapseAllSubmenus = (immediate = true) => {
    for (const toggle of Array.from(document.querySelectorAll<HTMLElement>('[data-submenu-toggle]'))) {
      const targetId = toggle.getAttribute('aria-controls');
      if (targetId) setSubmenuExpanded(targetId, false, immediate);
    }
  };

  const anchors = Array.from(document.querySelectorAll<HTMLElement>('.header-overflow-anchor'));
  for (const anchor of anchors) {
    const trigger = anchor.querySelector<HTMLElement>('.header-overflow-trigger');
    const menu = anchor.querySelector<HTMLElement>('.header-overflow-menu');
    if (!trigger || !menu || !menu.id) continue;

    ensureFallbackSvgIcons(anchor, options.renderIcons);

    const instance = new OverflowMenuInstance(
      anchor,
      trigger,
      menu,
      opening => {
        for (const other of instances.values()) {
          if (other !== opening && other.isOpen()) other.close({ immediate: true });
        }
      },
      closed => {
        if (closed.id === 'logs-overflow-menu') {
          collapseAllSubmenus(true);
        }
      },
    );
    instances.set(menu.id, instance);

    trigger.addEventListener('click', event => {
      event.stopPropagation();
      if (instance.isOpen()) {
        instance.close();
      } else {
        instance.open('none');
      }
    }, { signal });

    trigger.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        instance.open('first');
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        event.stopPropagation();
        instance.open('last');
      } else if (event.key === 'Escape' && instance.isOpen()) {
        event.preventDefault();
        event.stopPropagation();
        instance.close({ restoreFocus: true });
      }
    }, { signal });

    menu.addEventListener('keydown', event => {
      instance.handleMenuKeydown(event);
    }, { signal });

    menu.addEventListener('wheel', event => {
      instance.handleWheel(event);
    }, { passive: false, signal });

    menu.addEventListener('click', event => {
      const target = event.target instanceof Element ? event.target : null;

      // 1. Submenu accordion toggles stay open & collapse siblings cleanly.
      const submenuToggle = target?.closest<HTMLButtonElement>('[data-submenu-toggle]');
      if (submenuToggle && menu.contains(submenuToggle)) {
        event.stopPropagation();
        const targetId = submenuToggle.getAttribute('aria-controls') || '';
        const nextOpen = submenuToggle.getAttribute('aria-expanded') !== 'true';
        for (const sibling of Array.from(menu.querySelectorAll<HTMLButtonElement>('[data-submenu-toggle]'))) {
          if (sibling === submenuToggle) continue;
          const siblingId = sibling.getAttribute('aria-controls');
          if (siblingId && sibling.getAttribute('aria-expanded') === 'true') {
            setSubmenuExpanded(siblingId, false, false);
          }
        }
        setSubmenuExpanded(targetId, nextOpen, false);
        return;
      }

      // 2. Radio filter items inside submenus apply immediately & keep menu open.
      const radioItem = target?.closest<HTMLButtonElement>('[role="menuitemradio"]');
      if (radioItem && menu.contains(radioItem)) {
        event.stopPropagation();
        if (radioItem.disabled || radioItem.getAttribute('aria-disabled') === 'true') return;
        const sessionVal = radioItem.dataset.logSession as 'all' | 'current' | undefined;
        const levelVal = radioItem.dataset.logLevel;
        if (sessionVal) {
          setLogFilterValues({ session: sessionVal });
          options.onLogSessionChange?.(sessionVal);
        } else if (levelVal) {
          setLogFilterValues({ level: levelVal });
          options.onLogLevelChange?.(logLevelFilter(levelVal));
        }
        return;
      }

      // 3. Standard action items execute & dismiss the menu with return morph.
      const item = target?.closest<HTMLButtonElement>('[role="menuitem"]');
      if (!item || item.disabled || item.getAttribute('aria-disabled') === 'true') return;
      instance.close();
    }, { signal });
  }

  document.addEventListener('pointerdown', event => {
    const target = event.target instanceof Node ? event.target : null;
    for (const instance of instances.values()) {
      if (!instance.isOpen()) continue;
      if (target && (instance.menu.contains(target) || instance.trigger.contains(target))) continue;
      instance.close();
    }
  }, { capture: true, signal });

  window.addEventListener('resize', () => {
    for (const instance of instances.values()) {
      if (instance.isOpen()) instance.repositionStatic();
    }
  }, { passive: true, signal });

  window.visualViewport?.addEventListener('resize', () => {
    for (const instance of instances.values()) {
      if (instance.isOpen()) instance.repositionStatic();
    }
  }, { passive: true, signal });

  window.addEventListener('blur', () => closeAll(true), { signal });
  document.addEventListener('scroll', event => {
    if (!(event.target instanceof Element)) return;
    for (const instance of instances.values()) {
      if (!instance.isOpen()) continue;
      if (instance.menu.contains(event.target) || !event.target.contains(instance.anchor)) continue;
      if (instance.hasScrolledAncestor(event.target)) {
        instance.close();
      }
    }
  }, { capture: true, passive: true, signal });

  // Logs Header: merged pill, leftward search bar, submenu filter state, and source toggle
  const logsHeader = document.querySelector<HTMLElement>('#logs .logs-header');
  const logsActionPill = document.getElementById('logs-action-pill');
  const searchInline = document.getElementById('log-search-inline');
  const btnToggleSearch = document.getElementById('btn-toggle-log-search');
  const btnLogsMore = document.getElementById('btn-logs-more');
  const logSearchInput = document.getElementById('log-search') as HTMLInputElement | null;
  const btnClearSearch = document.getElementById('btn-clear-log-search');
  const sessionLabelEl = document.getElementById('log-session-current-label');
  const levelLabelEl = document.getElementById('log-level-current-label');
  const clearModuleBtn = document.getElementById('btn-clear-log-module');
  const sourceToggleBtn = document.getElementById('btn-logs-source-toggle') as HTMLButtonElement | null;
  const sourceBadgeEl = document.getElementById('logs-source-badge');
  const sourceChevronEl = document.querySelector<HTMLElement>('#btn-logs-source-toggle .logs-source-chevron');
  const routerRefreshBtn = document.getElementById('btn-router-logs-refresh') as HTMLButtonElement | null;
  const clearLogsBtn = document.getElementById('btn-clear-logs') as HTMLButtonElement | null;
  const diagnosticBundleBtn = document.getElementById('btn-diagnostic-bundle') as HTMLButtonElement | null;
  const sessionSubmenuToggleBtn = document.getElementById('btn-log-submenu-session') as HTMLButtonElement | null;

  const allLevels = document.querySelector<HTMLButtonElement>('#log-submenu-level [data-log-level="all"]');
  if (allLevels?.parentElement && allLevels.parentElement.childElementCount === 1) {
    for (const level of LOG_LEVELS) {
      const radio = allLevels.cloneNode(true) as HTMLButtonElement;
      radio.dataset.logLevel = level.value;
      radio.classList.remove('is-selected');
      radio.setAttribute('aria-checked', 'false');
      radio.querySelector('span')!.textContent = level.text;
      allLevels.parentElement.appendChild(radio);
    }
  }
  if (logsHeader) ensureFallbackSvgIcons(logsHeader, options.renderIcons);

  let searchOpen = Boolean(logsHeader?.classList.contains('is-search-expanded'));
  let currentSession = 'all';
  let currentLevel = 'all';
  let currentActiveModule = '';
  let routerSourceMode: 'local' | 'router' = 'local';

  const syncLogHeaderState = (override?: {
    query?: string;
    session?: string;
    level?: string;
    activeModule?: string;
  }) => {
    const query = (override?.query ?? logSearchInput?.value ?? '').trim();
    const session = override?.session ?? currentSession;
    const level = override?.level ?? currentLevel;
    const activeModule = (override?.activeModule ?? currentActiveModule).trim();
    const hasFilter = session !== 'all' || level !== 'all' || activeModule.length > 0;

    if (logsHeader) {
      logsHeader.classList.toggle('is-search-expanded', searchOpen);
    }
    if (logsActionPill) {
      logsActionPill.classList.toggle('is-expanded', searchOpen);
    }
    if (searchInline) {
      searchInline.setAttribute('aria-hidden', String(!searchOpen));
    }
    if (btnToggleSearch) {
      btnToggleSearch.setAttribute('aria-expanded', String(searchOpen));
      btnToggleSearch.classList.toggle('is-active', searchOpen || query.length > 0);
      setOverflowTriggerActiveDot(btnToggleSearch, !searchOpen && query.length > 0);
    }
    if (btnClearSearch) {
      btnClearSearch.hidden = !searchOpen && query.length === 0;
      btnClearSearch.setAttribute('aria-label', query.length > 0 ? '清空搜索' : '收起搜索框');
    }
    if (btnLogsMore) {
      setOverflowTriggerActiveDot(btnLogsMore, hasFilter);
    }
    if (sessionLabelEl) {
      sessionLabelEl.textContent = SESSION_LABELS[session] || '全部启动';
    }
    if (levelLabelEl) {
      levelLabelEl.textContent = logLevelLabel(level);
    }
    if (clearModuleBtn) {
      clearModuleBtn.hidden = activeModule.length === 0;
      const label = clearModuleBtn.querySelector<HTMLElement>('.header-overflow-item-label');
      if (label) {
        label.textContent = activeModule ? `清除模块筛选：${activeModule}` : '清除模块筛选';
      }
    }
  };

  const setLogFilterValues = (values: { session?: string; level?: string; activeModule?: string }) => {
    if (values.session !== undefined) {
      currentSession = values.session;
      for (const radio of Array.from(document.querySelectorAll<HTMLButtonElement>('[data-log-session]'))) {
        const checked = radio.dataset.logSession === currentSession;
        radio.setAttribute('aria-checked', String(checked));
        radio.classList.toggle('is-selected', checked);
      }
    }
    if (values.level !== undefined) {
      currentLevel = values.level;
      for (const radio of Array.from(document.querySelectorAll<HTMLButtonElement>('[data-log-level]'))) {
        const checked = radio.dataset.logLevel === currentLevel;
        radio.setAttribute('aria-checked', String(checked));
        radio.classList.toggle('is-selected', checked);
      }
    }
    if (values.activeModule !== undefined) {
      currentActiveModule = values.activeModule;
    }
    syncLogHeaderState();
  };

  const setLogSourceMode = (source: 'local' | 'router', routerConnected: boolean) => {
    routerSourceMode = routerConnected ? source : 'local';
    if (sourceToggleBtn) {
      sourceToggleBtn.disabled = !routerConnected;
      sourceToggleBtn.classList.toggle('is-switchable', routerConnected);
      sourceToggleBtn.classList.toggle('is-router-source', routerSourceMode === 'router');
      sourceToggleBtn.setAttribute(
        'aria-label',
        routerConnected
          ? `当前显示${routerSourceMode === 'router' ? '路由器' : '本机'}日志，点击切换日志来源`
          : '运行日志',
      );
      sourceToggleBtn.title = routerConnected ? '点击切换 本机 / 路由器 日志' : '';
    }
    if (sourceBadgeEl) {
      sourceBadgeEl.hidden = !routerConnected;
      sourceBadgeEl.textContent = routerSourceMode === 'router' ? '路由器' : '本机';
    }
    if (sourceChevronEl) {
      sourceChevronEl.hidden = !routerConnected;
    }
    if (routerRefreshBtn) {
      routerRefreshBtn.hidden = !(routerConnected && routerSourceMode === 'router');
    }
    if (clearLogsBtn) {
      clearLogsBtn.hidden = routerSourceMode === 'router';
    }
    if (diagnosticBundleBtn) {
      diagnosticBundleBtn.hidden = routerSourceMode === 'router';
    }
    if (sessionSubmenuToggleBtn) {
      sessionSubmenuToggleBtn.hidden = routerSourceMode === 'router';
      if (routerSourceMode === 'router') {
        setSubmenuExpanded('log-submenu-session', false, true);
      }
    }
  };

  const setLogSearchOpen = (open: boolean, focusInput = false) => {
    searchOpen = open;
    syncLogHeaderState();
    options.onLogSearchToggle?.(open);
    if (open && focusInput && logSearchInput) {
      requestAnimationFrame(() => logSearchInput.focus({ preventScroll: true }));
    }
  };

  btnToggleSearch?.addEventListener('click', event => {
    event.stopPropagation();
    setLogSearchOpen(!searchOpen, !searchOpen);
  }, { signal });

  btnClearSearch?.addEventListener('click', event => {
    event.stopPropagation();
    if (!logSearchInput) {
      setLogSearchOpen(false);
      return;
    }
    if (logSearchInput.value.length > 0) {
      logSearchInput.value = '';
      logSearchInput.dispatchEvent(new Event('input', { bubbles: true }));
      syncLogHeaderState();
      logSearchInput.focus({ preventScroll: true });
    } else {
      setLogSearchOpen(false);
    }
  }, { signal });

  logSearchInput?.addEventListener('input', () => syncLogHeaderState(), { signal });
  logSearchInput?.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (logSearchInput.value.length > 0) {
        logSearchInput.value = '';
        logSearchInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      setLogSearchOpen(false);
      btnToggleSearch?.focus({ preventScroll: true });
    }
  }, { signal });

  setLogFilterValues({ session: 'all', level: 'all', activeModule: '' });
  setLogSourceMode('local', false);

  const controller: HeaderOverflowMenusController = {
    closeAll,
    openMenu: (menuId, keyboard = false) => {
      instances.get(menuId)?.open(keyboard ? 'first' : 'none');
    },
    closeMenu: (menuId, immediate = false) => {
      instances.get(menuId)?.close({ immediate });
    },
    setTriggerDot: setOverflowTriggerActiveDot,
    setLogSearchOpen,
    isLogSearchOpen: () => searchOpen,
    setLogFiltersOpen: open => {
      if (open) {
        instances.get('logs-overflow-menu')?.open('none');
        setSubmenuExpanded('log-submenu-level', true, false);
      } else {
        closeAll(false);
      }
    },
    isLogFiltersOpen: () => Boolean(instances.get('logs-overflow-menu')?.isOpen()),
    syncLogHeaderState,
    setLogFilterValues,
    setLogSourceMode,
    destroy: () => {
      closeAll(true);
      abortController.abort();
      if (activeController === controller) activeController = null;
    },
  };

  activeController = controller;
  return controller;
}
