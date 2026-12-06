import {
  clamp,
  evalSpring,
  lerp,
  prefersReducedMotion,
  readTransformTranslate,
  readUntransformedRect,
  riseAndFall,
  rubberBand,
  stepSpring,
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
  hasOpenMenu: () => boolean;
  handleBack: () => boolean;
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
  contentWidth: number;
  maxHeight: number;
  isScrollable: boolean;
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

interface SubcardLayoutMetrics {
  parentLeft: number;
  parentTop: number;
  parentWidth: number;
  parentHeight: number;
  parentRight: number;
  ownerLeft: number;
  ownerTop: number;
  ownerWidth: number;
  ownerHeight: number;
  ownerRight: number;
  pivotY: number;
  targetLeft: number;
  targetTop: number;
  targetWidth: number;
  targetHeight: number;
  targetRight: number;
  borderX: number;
  isScrollable: boolean;
  cardInset: number;
  itemRadius: number;
  cardRadius: number;
  usePopover: boolean;
}

interface ActiveSubcardState {
  subcard: HTMLElement;
  inner: HTMLElement;
  headerBtn: HTMLButtonElement | null;
  chevronEl: HTMLElement | null;
  bodyEl: HTMLElement | null;
  ownerTrigger: HTMLButtonElement;
  unfold: number;
  velocity: number;
  folding: boolean;
  frame: number | null;
  lastTimestamp: number;
  metrics: SubcardLayoutMetrics;
}

const SESSION_LABELS: Record<string, string> = {
  all: '全部启动',
  current: '本次启动',
};

const UNFOLD_OMEGA = (2 * Math.PI) / 0.42;
const UNFOLD_ZETA = 0.85;
const FOLD_OMEGA = (2 * Math.PI) / 0.34;
const FOLD_ZETA = 0.999;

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
  'chevron-right':
    '<path d="m9 18 6-6-6-6"/>',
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

function getItemsInContainer(container: HTMLElement): HTMLButtonElement[] {
  return Array.from(
    container.querySelectorAll<HTMLButtonElement>(
      '[role="menuitem"], [role="menuitemradio"], [data-submenu-toggle], [data-submenu-close]',
    ),
  ).filter(item => {
    if (item.hidden || item.disabled || item.getAttribute('aria-disabled') === 'true') return false;
    const hiddenAncestor = item.closest<HTMLElement>('[hidden]');
    return !hiddenAncestor || !container.contains(hiddenAncestor);
  });
}

function getRelativeOffsetTop(el: HTMLElement, ancestor: HTMLElement): number {
  let top = 0;
  let cur: HTMLElement | null = el;
  while (cur && cur !== ancestor) {
    top += cur.offsetTop;
    const next = cur.offsetParent as HTMLElement | null;
    if (!next || (!ancestor.contains(next) && next !== ancestor)) break;
    cur = next;
  }
  return top;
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
  private subcardElasticFrame: number | null = null;
  private subcardElastic = { x: 0, y: 0, sx: 1, sy: 1 };
  private wheelPullY = 0;
  private wheelBounceTimer: number | null = null;
  private subcardWheelPullY = 0;
  private subcardWheelBounceTimer: number | null = null;
  private touchSurface: 'menu' | 'subcard' | null = null;
  private touchId: number | null = null;
  private touchStartX = 0;
  private touchStartY = 0;
  private touchLastY = 0;
  private touchMoved = false;
  private touchPreventedNativeScroll = false;
  private touchElasticActive = false;
  private touchAnchorY: number | null = null;
  private touchBoundaryMode: 'top' | 'bottom' | 'edge' | null = null;
  private touchSurfaceRect: { left: number; top: number; width: number; height: number } | null = null;
  private ignoreClickUntil = 0;
  private scrollAncestors: Element[] = [];
  private scrollPositions = new WeakMap<Element, { top: number; left: number }>();

  private activeSubcard: ActiveSubcardState | null = null;
  private readonly subcardWraps = new WeakMap<HTMLElement, HTMLElement>();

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

  hasSubcardOpen(): boolean {
    return this.activeSubcard !== null;
  }

  getActiveSubcardElement(): HTMLElement | null {
    return this.activeSubcard?.subcard ?? null;
  }

  containsEventTarget(target: Node | null): boolean {
    if (!target) return false;
    if (this.menu.contains(target) || this.trigger.contains(target)) return true;
    if (this.activeSubcard?.subcard.contains(target)) return true;
    return false;
  }

  hasScrolledAncestor(target: Element): boolean {
    const before = this.scrollPositions.get(target);
    return !before
      || Math.abs(before.top - target.scrollTop) > 0.5
      || Math.abs(before.left - target.scrollLeft) > 0.5;
  }

  private getItems(): HTMLButtonElement[] {
    if (this.activeSubcard && !this.activeSubcard.folding) {
      return getItemsInContainer(this.activeSubcard.subcard);
    }
    return getItemsInContainer(this.menu);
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

  private clearTouchState(): void {
    this.touchSurface = null;
    this.touchId = null;
    this.touchMoved = false;
    this.touchPreventedNativeScroll = false;
    this.touchElasticActive = false;
    this.touchAnchorY = null;
    this.touchBoundaryMode = null;
    this.touchSurfaceRect = null;
  }

  private clearSubcardElasticState(resetTransform = true): void {
    if (this.subcardElasticFrame !== null) {
      cancelAnimationFrame(this.subcardElasticFrame);
      this.subcardElasticFrame = null;
    }
    if (this.subcardWheelBounceTimer !== null) {
      window.clearTimeout(this.subcardWheelBounceTimer);
      this.subcardWheelBounceTimer = null;
    }
    this.subcardWheelPullY = 0;
    this.subcardElastic = { x: 0, y: 0, sx: 1, sy: 1 };
    if (resetTransform && this.activeSubcard && !this.activeSubcard.folding && !this.activeSubcard.subcard.classList.contains('is-morphing')) {
      this.activeSubcard.subcard.style.transform = 'translate3d(0.00px, 0.00px, 0)';
    }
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
    if (this.morphMode === null && !this.activeSubcard) {
      this.menu.style.transform = '';
    }
    this.clearSubcardElasticState(true);
    this.clearTouchState();
  }

  private applyElasticTransform(x: number, y: number, sx: number, sy: number): void {
    this.elastic = { x, y, sx, sy };
    if (this.morphMode !== null || this.activeSubcard) return;
    this.menu.style.transform =
      Math.abs(x) < 0.05 && Math.abs(y) < 0.05 && Math.abs(sx - 1) < 0.0005 && Math.abs(sy - 1) < 0.0005
        ? ''
        : `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
  }

  private applySubcardElasticTransform(x: number, y: number, sx: number, sy: number): void {
    this.subcardElastic = { x, y, sx, sy };
    const active = this.activeSubcard;
    if (!active || active.folding || active.subcard.classList.contains('is-morphing')) return;
    active.subcard.style.transform =
      Math.abs(x) < 0.05 && Math.abs(y) < 0.05 && Math.abs(sx - 1) < 0.0005 && Math.abs(sy - 1) < 0.0005
        ? 'translate3d(0.00px, 0.00px, 0)'
        : `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
  }

  private applySurfaceElasticTransform(surface: 'menu' | 'subcard', x: number, y: number, sx: number, sy: number): void {
    if (surface === 'subcard') {
      this.applySubcardElasticTransform(x, y, sx, sy);
    } else {
      this.applyElasticTransform(x, y, sx, sy);
    }
  }

  private springElasticBack(surface: 'menu' | 'subcard' = 'menu'): void {
    if (surface === 'subcard') {
      if (this.subcardElasticFrame !== null) cancelAnimationFrame(this.subcardElasticFrame);
      const from = { ...this.subcardElastic };
      if (Math.abs(from.x) < 0.2 && Math.abs(from.y) < 0.2 && Math.abs(from.sx - 1) < 0.002 && Math.abs(from.sy - 1) < 0.002) {
        this.clearSubcardElasticState(true);
        return;
      }
      const started = performance.now();
      const step = (now: number) => {
        const active = this.activeSubcard;
        if (!active || active.folding || active.subcard.classList.contains('is-morphing') || !this.isOpenState) {
          this.subcardElasticFrame = null;
          return;
        }
        const elapsedSec = (now - started) / 1000;
        const t = elapsedSec >= 0.28 ? 1 : evalSpring(elapsedSec, 380, 0.72);
        this.applySubcardElasticTransform(lerp(from.x, 0, t), lerp(from.y, 0, t), lerp(from.sx, 1, t), lerp(from.sy, 1, t));
        if (elapsedSec >= 0.28) {
          this.subcardElasticFrame = null;
          this.applySubcardElasticTransform(0, 0, 1, 1);
          return;
        }
        this.subcardElasticFrame = requestAnimationFrame(step);
      };
      this.subcardElasticFrame = requestAnimationFrame(step);
      return;
    }
    if (this.elasticFrame !== null) cancelAnimationFrame(this.elasticFrame);
    const from = { ...this.elastic };
    if (Math.abs(from.x) < 0.2 && Math.abs(from.y) < 0.2 && Math.abs(from.sx - 1) < 0.002 && Math.abs(from.sy - 1) < 0.002) {
      this.clearElasticState();
      return;
    }
    const started = performance.now();
    const step = (now: number) => {
      if (this.morphMode !== null || this.activeSubcard || !this.isOpenState) {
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

  shouldIgnoreClick(): boolean {
    return performance.now() < this.ignoreClickUntil;
  }

  private findTouchById(list: TouchList, id: number): Touch | null {
    for (let i = 0; i < list.length; i += 1) {
      if (list[i].identifier === id) return list[i];
    }
    return null;
  }

  handleTouchStart(event: TouchEvent, surface: 'menu' | 'subcard'): void {
    event.stopPropagation();
    if (!this.isOpenState || event.touches.length !== 1) return;
    if (surface === 'menu' && (this.morphMode !== null || this.hasSubcardOpen())) return;
    if (
      surface === 'subcard'
      && (!this.activeSubcard || this.activeSubcard.folding || this.activeSubcard.subcard.classList.contains('is-morphing'))
    ) {
      return;
    }
    if (surface === 'menu') {
      if (this.elasticFrame !== null) {
        cancelAnimationFrame(this.elasticFrame);
        this.elasticFrame = null;
      }
    } else if (this.subcardElasticFrame !== null) {
      cancelAnimationFrame(this.subcardElasticFrame);
      this.subcardElasticFrame = null;
    }
    const touch = event.touches[0];
    this.touchSurface = surface;
    this.touchId = touch.identifier;
    this.touchStartX = touch.clientX;
    this.touchStartY = touch.clientY;
    this.touchLastY = touch.clientY;
    this.touchMoved = false;
    this.touchPreventedNativeScroll = false;
    this.touchElasticActive = false;
    this.touchAnchorY = null;
    this.touchBoundaryMode = null;
    if (surface === 'menu') {
      const m = this.layoutMetrics;
      this.touchSurfaceRect = m
        ? { left: m.cardLeft, top: m.cardTop, width: m.cardWidth, height: m.cardHeight }
        : this.menu.getBoundingClientRect();
    } else {
      const sm = this.activeSubcard!.metrics;
      this.touchSurfaceRect = {
        left: sm.targetLeft,
        top: sm.targetTop,
        width: sm.targetWidth,
        height: sm.targetHeight,
      };
    }
  }

  handleTouchMove(event: TouchEvent, surface: 'menu' | 'subcard'): void {
    event.stopPropagation();
    if (surface === 'menu' && this.hasSubcardOpen()) {
      if (event.cancelable) event.preventDefault();
      return;
    }
    if (this.touchId === null || this.touchSurface !== surface || !this.isOpenState) return;
    if (surface === 'menu' && this.morphMode !== null) return;
    if (
      surface === 'subcard'
      && (!this.activeSubcard || this.activeSubcard.folding || this.activeSubcard.subcard.classList.contains('is-morphing'))
    ) {
      return;
    }
    const touch = this.findTouchById(event.touches, this.touchId);
    if (!touch) return;
    const dist = Math.hypot(touch.clientX - this.touchStartX, touch.clientY - this.touchStartY);
    const stepDy = touch.clientY - this.touchLastY;
    this.touchLastY = touch.clientY;
    if (!this.touchMoved) {
      if (dist <= 6) return;
      this.touchMoved = true;
    }
    if (event.cancelable) {
      event.preventDefault();
      this.touchPreventedNativeScroll = true;
    }

    const el = surface === 'subcard' ? this.activeSubcard!.subcard : this.menu;
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    const rect = this.touchSurfaceRect ?? el.getBoundingClientRect();
    const cardLeft = rect.left;
    const cardTop = rect.top;
    const cardRight = cardLeft + rect.width;
    const cardBottom = cardTop + rect.height;
    const outsideX = touch.clientX < cardLeft || touch.clientX > cardRight;
    const outsideY = touch.clientY < cardTop || touch.clientY > cardBottom;

    if (maxScroll > 1 && !this.touchElasticActive && !outsideX && !outsideY) {
      if (this.touchPreventedNativeScroll) {
        const nextScrollTop = el.scrollTop - stepDy;
        if (nextScrollTop >= 0 && nextScrollTop <= maxScroll) {
          el.scrollTop = nextScrollTop;
          return;
        }
        el.scrollTop = nextScrollTop < 0 ? 0 : maxScroll;
        this.touchElasticActive = true;
        this.touchBoundaryMode = nextScrollTop < 0 ? 'top' : 'bottom';
        this.touchAnchorY = touch.clientY;
      } else {
        const atTop = el.scrollTop <= 0.5 && stepDy > 0;
        const atBottom = el.scrollTop >= maxScroll - 0.5 && stepDy < 0;
        if (!atTop && !atBottom) return;
        this.touchElasticActive = true;
        this.touchBoundaryMode = atTop ? 'top' : 'bottom';
        this.touchAnchorY = touch.clientY;
      }
    }

    if (!this.touchElasticActive) {
      this.touchElasticActive = true;
      this.touchBoundaryMode = maxScroll <= 1 || outsideX || outsideY
        ? 'edge'
        : el.scrollTop <= 0.5 && stepDy > 0
          ? 'top'
          : 'bottom';
      this.touchAnchorY = touch.clientY < cardTop ? cardTop : touch.clientY > cardBottom ? cardBottom : touch.clientY;
    }

    if (maxScroll > 1 && !outsideX && !outsideY && this.touchAnchorY !== null) {
      const relY = touch.clientY - this.touchAnchorY;
      if ((this.touchBoundaryMode === 'top' && relY < 0) || (this.touchBoundaryMode === 'bottom' && relY > 0)) {
        this.touchElasticActive = false;
        this.touchAnchorY = null;
        this.touchBoundaryMode = null;
        this.applySurfaceElasticTransform(surface, 0, 0, 1, 1);
        if (this.touchPreventedNativeScroll) {
          el.scrollTop = clamp(el.scrollTop - relY, 0, maxScroll);
        }
        return;
      }
    }

    const clampedX = clamp(touch.clientX, cardLeft, cardRight);
    const clampedStartX = clamp(this.touchStartX, cardLeft, cardRight);
    const rawX = (clampedX - clampedStartX) * 0.16 + (touch.clientX - clampedX) * 0.85;

    let rawY = 0;
    if (maxScroll <= 1) {
      const clampedY = clamp(touch.clientY, cardTop, cardBottom);
      const clampedStartY = clamp(this.touchStartY, cardTop, cardBottom);
      rawY = (clampedY - clampedStartY) * 0.32 + (touch.clientY - clampedY) * 0.9;
    } else if (this.touchAnchorY !== null) {
      rawY = touch.clientY - this.touchAnchorY;
    }

    const pullX = rubberBand(rawX, 10);
    const pullY = rubberBand(rawY, 18);
    const pullMag = Math.hypot(pullX, pullY);
    const swell = 1 + Math.min(0.012, pullMag / 450);
    const stretchY = 1 + Math.min(0.026, Math.abs(pullY) / 400);
    this.applySurfaceElasticTransform(surface, pullX, pullY, swell / Math.sqrt(stretchY), swell * stretchY);
  }

  handleTouchEnd(event: TouchEvent, surface: 'menu' | 'subcard'): void {
    event.stopPropagation();
    if (this.touchId === null || this.touchSurface !== surface) return;
    if (this.findTouchById(event.touches, this.touchId)) return;
    const moved = this.touchMoved;
    const wasElastic = this.touchElasticActive;
    this.clearTouchState();
    if (moved) {
      this.ignoreClickUntil = performance.now() + 200;
    }
    if (wasElastic && this.isOpenState) {
      this.springElasticBack(surface);
    }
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
    if (this.morphMode === null && !this.activeSubcard) {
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
          this.springElasticBack('menu');
        }, 90);
      }
    }
  }

  handleSubcardWheel(event: WheelEvent, subcard: HTMLElement): void {
    if (!this.isOpenState || !event.deltaY || this.activeSubcard?.subcard !== subcard) return;
    event.preventDefault();
    event.stopPropagation();
    const unit = event.deltaMode === 1 ? 20 : event.deltaMode === 2 ? subcard.clientHeight : 1;
    const delta = event.deltaY * unit;
    const prevTop = subcard.scrollTop;
    const maxScroll = Math.max(0, subcard.scrollHeight - subcard.clientHeight);
    if (maxScroll > 1) {
      subcard.scrollTop += delta;
    }
    if (!this.activeSubcard.folding && !subcard.classList.contains('is-morphing')) {
      const atTop = prevTop <= 0.5 && delta < 0;
      const atBottom = prevTop >= maxScroll - 0.5 && delta > 0;
      if (atTop || atBottom || maxScroll <= 1) {
        this.subcardWheelPullY = clamp(this.subcardWheelPullY - delta * 0.45, -72, 72);
        const pullY = rubberBand(this.subcardWheelPullY, 12);
        const stretchY = 1 + Math.min(0.022, Math.abs(pullY) / 420);
        this.applySubcardElasticTransform(0, pullY, 1 / Math.sqrt(stretchY), stretchY);
        if (this.subcardWheelBounceTimer !== null) window.clearTimeout(this.subcardWheelBounceTimer);
        this.subcardWheelBounceTimer = window.setTimeout(() => {
          this.subcardWheelBounceTimer = null;
          this.subcardWheelPullY = 0;
          this.springElasticBack('subcard');
        }, 90);
      }
    }
  }

  private ensureSubcardInner(subcard: HTMLElement): HTMLElement {
    let inner = this.subcardWraps.get(subcard)
      ?? subcard.querySelector<HTMLElement>(':scope > .header-overflow-subcard-inner');
    if (!inner) {
      inner = document.createElement('div');
      inner.className = 'header-overflow-subcard-inner';
      while (subcard.firstChild) {
        inner.appendChild(subcard.firstChild);
      }
      subcard.appendChild(inner);
    }
    this.subcardWraps.set(subcard, inner);
    return inner;
  }

  private resetParentRecedeStyles(): void {
    this.menu.classList.remove('is-receding');
    this.menu.style.removeProperty('--recede-dim');
    this.menu.style.transformOrigin = '';
    if (this.morphMode === null) {
      this.menu.style.transform = '';
    }
    for (const toggle of Array.from(this.menu.querySelectorAll<HTMLElement>('[data-submenu-toggle]'))) {
      toggle.classList.remove('is-covered-by-subcard', 'is-submenu-open');
      toggle.setAttribute('aria-expanded', 'false');
    }
  }

  private hideSubcardNow(restoreTriggerFocus = false): void {
    this.clearSubcardElasticState(false);
    const active = this.activeSubcard;
    if (!active) {
      this.resetParentRecedeStyles();
      return;
    }
    if (active.frame !== null) {
      cancelAnimationFrame(active.frame);
      active.frame = null;
    }
    const { subcard, inner, chevronEl, bodyEl, ownerTrigger } = active;
    this.activeSubcard = null;

    subcard.classList.remove('is-open', 'is-closing', 'is-morphing', 'is-scrollable');
    const ss = subcard.style;
    ss.left = '';
    ss.top = '';
    ss.right = '';
    ss.bottom = '';
    ss.width = '';
    ss.height = '';
    ss.maxHeight = '';
    ss.touchAction = '';
    ss.borderRadius = '';
    ss.transform = '';
    ss.opacity = '';
    ss.boxShadow = '';
    ss.removeProperty('--menu-pad-right-rest');
    ss.removeProperty('--menu-pad-right-morph');
    inner.style.width = '';
    inner.style.transform = '';
    if (chevronEl) chevronEl.style.transform = '';
    if (bodyEl) bodyEl.style.opacity = '';

    if (supportsPopover(subcard) && subcard.matches(':popover-open')) {
      try {
        (subcard as HTMLElement & { hidePopover: () => void }).hidePopover();
      } catch {
        // Ignore if already dismissed.
      }
    }
    subcard.hidden = true;
    subcard.inert = true;

    this.resetParentRecedeStyles();
    if (restoreTriggerFocus && this.isOpenState && ownerTrigger.isConnected && !ownerTrigger.hidden) {
      ownerTrigger.focus({ preventScroll: true });
    }
  }

  private readParentUnscaledRect(): { left: number; top: number; width: number; height: number; right: number } {
    if (!this.menu.classList.contains('is-receding') && this.morphMode === null) {
      const r = this.menu.getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height, right: r.right };
    }
    const leftVal = Number.parseFloat(this.menu.style.left);
    const topVal = Number.parseFloat(this.menu.style.top);
    const m = this.layoutMetrics;
    const width = Number.parseFloat(this.menu.style.width) || m?.cardWidth || this.menu.offsetWidth || 216;
    const height = m?.cardHeight || this.menu.offsetHeight || 200;
    const left = Number.isFinite(leftVal) ? leftVal : (m?.cardLeft ?? 0);
    const top = Number.isFinite(topVal) ? topVal : (m?.cardTop ?? 0);
    return { left, top, width, height, right: left + width };
  }

  private measureSubcardLayout(
    subcard: HTMLElement,
    ownerTrigger: HTMLButtonElement,
  ): SubcardLayoutMetrics | null {
    const parentRect = this.readParentUnscaledRect();
    if (!parentRect.width || !parentRect.height) return null;

    const vv = window.visualViewport;
    const vpLeft = vv?.offsetLeft ?? 0;
    const vpTop = vv?.offsetTop ?? 0;
    const vpWidth = vv?.width ?? document.documentElement.clientWidth;
    const vpHeight = vv?.height ?? window.innerHeight;
    const vpRight = vpLeft + vpWidth;
    const vpBottom = vpTop + vpHeight;
    const pad = 8;

    const csParent = getComputedStyle(this.menu);
    const csSub = getComputedStyle(subcard);
    const cardInset = clamp(Number.parseFloat(csParent.paddingTop) || 8, 4, 12);
    const triggerRadiusRaw = Number.parseFloat(getComputedStyle(ownerTrigger).borderTopLeftRadius);
    const itemRadius = Number.isFinite(triggerRadiusRaw) && triggerRadiusRaw > 0 ? triggerRadiusRaw : 12;
    const subRadiusRaw = Number.parseFloat(csSub.borderTopLeftRadius);
    const cardRadius = Number.isFinite(subRadiusRaw) && subRadiusRaw > 0 ? subRadiusRaw : 20;

    // Derive owner row rect directly from parent unscaled geometry so mid-fold reopens never drift.
    const ownerOffsetTop = getRelativeOffsetTop(ownerTrigger, this.menu) - this.menu.scrollTop;
    const ownerTop = parentRect.top + ownerOffsetTop;
    const ownerLeft = parentRect.left + cardInset;
    const ownerWidth = Math.max(80, ownerTrigger.offsetWidth || (parentRect.width - cardInset * 2));
    const ownerHeight = Math.max(32, ownerTrigger.offsetHeight || 40);
    const ownerRight = ownerLeft + ownerWidth;

    const inner = this.ensureSubcardInner(subcard);
    const maxViewportW = Math.max(160, vpWidth - pad * 2);
    const availableH = Math.max(84, vpHeight - pad * 2);
    const scaledMinW = clamp(Math.round(parentRect.width * 1.12), Math.round(parentRect.width), maxViewportW);

    const prevW = subcard.style.width;
    const prevH = subcard.style.height;
    const prevMinW = subcard.style.minWidth;
    const prevMaxW = subcard.style.maxWidth;
    const prevMaxH = subcard.style.maxHeight;
    const prevOverflowY = subcard.style.overflowY;
    const prevTransform = subcard.style.transform;
    const prevInnerW = inner.style.width;
    const prevInnerTransform = inner.style.transform;

    subcard.style.transform = '';
    subcard.style.width = '';
    subcard.style.height = '';
    subcard.style.minWidth = `${scaledMinW}px`;
    subcard.style.maxWidth = `${Math.min(312, maxViewportW)}px`;
    subcard.style.maxHeight = `${availableH}px`;
    inner.style.width = '';
    inner.style.transform = '';

    const measured = subcard.getBoundingClientRect();
    const borderX = (Number.parseFloat(csSub.borderLeftWidth) || 0) + (Number.parseFloat(csSub.borderRightWidth) || 0);
    const borderY = (Number.parseFloat(csSub.borderTopWidth) || 0) + (Number.parseFloat(csSub.borderBottomWidth) || 0);
    const naturalH = Math.ceil(Math.max(measured.height, inner.scrollHeight + borderY));
    const targetWidth = Math.round(clamp(Math.max(measured.width, scaledMinW), scaledMinW, Math.min(312, maxViewportW)));
    const targetHeight = Math.round(clamp(naturalH, Math.max(ownerHeight + cardInset * 2, 76), availableH));
    const isScrollable = naturalH > targetHeight + 1;

    subcard.classList.toggle('is-scrollable', isScrollable);
    if (!subcard.classList.contains('is-morphing')) {
      let scrollbarW = 0;
      if (isScrollable) {
        subcard.style.width = `${targetWidth}px`;
        subcard.style.height = `${targetHeight}px`;
        subcard.style.overflowY = 'auto';
        scrollbarW = Math.max(0, Math.round(subcard.offsetWidth - subcard.clientWidth - borderX));
      }
      const csInner = getComputedStyle(inner);
      const basePadRight = Math.max(0, Math.round(Number.parseFloat(csInner.paddingLeft) || cardInset));
      const minGap = 4;
      const restPadRight = isScrollable ? Math.max(minGap, basePadRight - scrollbarW) : basePadRight;
      const morphPadRight = isScrollable ? restPadRight + scrollbarW : basePadRight;
      subcard.style.setProperty('--menu-pad-right-rest', `${restPadRight}px`);
      subcard.style.setProperty('--menu-pad-right-morph', `${morphPadRight}px`);
    }

    subcard.style.minWidth = prevMinW;
    subcard.style.maxWidth = prevMaxW;
    subcard.style.maxHeight = prevMaxH || `${availableH}px`;
    subcard.style.width = prevW;
    subcard.style.height = prevH;
    subcard.style.overflowY = prevOverflowY;
    subcard.style.transform = prevTransform;
    inner.style.width = prevInnerW;
    inner.style.transform = prevInnerTransform;

    const targetRight = clamp(parentRect.right, vpLeft + pad + targetWidth, vpRight - pad);
    const targetLeft = Math.round(targetRight - targetWidth);
    const maxTop = Math.max(vpTop + pad, vpBottom - pad - targetHeight);
    const targetTop = Math.round(clamp(ownerTop - cardInset, vpTop + pad, maxTop));

    return {
      parentLeft: parentRect.left,
      parentTop: parentRect.top,
      parentWidth: parentRect.width,
      parentHeight: parentRect.height,
      parentRight: parentRect.right,
      ownerLeft,
      ownerTop,
      ownerWidth,
      ownerHeight,
      ownerRight,
      pivotY: clamp(ownerTop - parentRect.top, 0, parentRect.height),
      targetLeft,
      targetTop,
      targetWidth,
      targetHeight,
      targetRight: targetLeft + targetWidth,
      borderX,
      isScrollable,
      cardInset,
      itemRadius,
      cardRadius,
      usePopover: supportsPopover(subcard),
    };
  }

  private applySubcardFrame(state: ActiveSubcardState): void {
    const { subcard, inner, chevronEl, bodyEl, metrics } = state;
    const unfold = state.unfold;
    const settled = clamp(unfold, 0, 1);

    // Recede parent menu card behind floating sub-card (5% scale, 20% surface dim).
    const parentScale = Math.max(0.85, 1 - 0.05 * settled);
    const parentDim = Math.min(0.4, 0.20 * settled);
    this.menu.classList.add('is-receding');
    this.menu.style.transformOrigin = `100% ${metrics.pivotY.toFixed(1)}px`;
    this.menu.style.transform = parentScale >= 0.9995
      ? ''
      : `scale(${parentScale.toFixed(4)})`;
    this.menu.style.setProperty('--recede-dim', parentDim.toFixed(3));

    const widthT = clamp(settled / 0.3, 0, 1);
    const outerW = lerp(metrics.parentWidth, metrics.targetWidth, widthT);
    const inset = metrics.cardInset * (1 - settled);
    const curW = Math.max(metrics.ownerWidth, outerW - 2 * inset);
    const curH = clamp(
      lerp(metrics.ownerHeight, metrics.targetHeight, unfold),
      metrics.ownerHeight,
      metrics.targetHeight * 1.03,
    );

    const curRight = lerp(metrics.ownerRight, metrics.targetRight, settled);
    const curLeft = curRight - curW;
    const curTop = lerp(metrics.ownerTop, metrics.targetTop, unfold);
    const curRadius = clamp(
      lerp(metrics.itemRadius, metrics.cardRadius, settled),
      Math.min(metrics.itemRadius, metrics.cardRadius),
      Math.min(curW, curH) / 2,
    );

    const desiredHeaderTop = lerp(metrics.ownerTop, metrics.targetTop + metrics.cardInset, settled);
    const innerDy = desiredHeaderTop - (curTop + metrics.cardInset);
    const innerDx = -inset;

    const ss = subcard.style;
    ss.left = `${metrics.targetLeft}px`;
    ss.top = `${metrics.targetTop}px`;
    ss.right = 'auto';
    ss.bottom = 'auto';
    ss.width = `${curW.toFixed(1)}px`;
    ss.height = `${curH.toFixed(1)}px`;
    ss.borderRadius = `${curRadius.toFixed(1)}px`;
    ss.transform = `translate3d(${(curLeft - metrics.targetLeft).toFixed(2)}px, ${(curTop - metrics.targetTop).toFixed(2)}px, 0)`;

    const glassT = clamp(settled / 0.35, 0, 1);
    ss.opacity = glassT.toFixed(3);

    inner.style.width = `${Math.max(0, outerW - metrics.borderX).toFixed(1)}px`;
    inner.style.transform = `translate3d(${innerDx.toFixed(2)}px, ${innerDy.toFixed(2)}px, 0)`;

    if (chevronEl) {
      chevronEl.style.transform = `rotate(${(settled * 90).toFixed(2)}deg)`;
    }
    if (bodyEl) {
      const bodyOp = clamp((settled - 0.05) / 0.35, 0, 1);
      bodyEl.style.opacity = bodyOp.toFixed(3);
    }
  }

  private runSubcardSpring(): void {
    const active = this.activeSubcard;
    if (!active) return;
    if (active.frame !== null) {
      cancelAnimationFrame(active.frame);
      active.frame = null;
    }

    const tick = (now: number) => {
      const state = this.activeSubcard;
      if (!state || !this.isOpenState) return;
      const dt = state.lastTimestamp ? clamp((now - state.lastTimestamp) / 1000, 0.001, 0.05) : 1 / 60;
      state.lastTimestamp = now;

      const target = state.folding ? 0 : 1;
      const omega = state.folding ? FOLD_OMEGA : UNFOLD_OMEGA;
      const zeta = state.folding ? FOLD_ZETA : UNFOLD_ZETA;
      const [nextVal, nextVel] = stepSpring(state.unfold, state.velocity, target, omega, zeta, dt);
      state.unfold = nextVal;
      state.velocity = nextVel;

      this.applySubcardFrame(state);

      const done = state.folding
        ? (state.unfold <= 0.01 && Math.abs(state.velocity) < 0.08)
        : (Math.abs(1 - state.unfold) < 0.003 && Math.abs(state.velocity) < 0.03);

      if (done) {
        state.frame = null;
        if (state.folding) {
          this.hideSubcardNow(true);
        } else {
          state.unfold = 1;
          state.velocity = 0;
          state.subcard.classList.remove('is-morphing');
          this.applySubcardFrame(state);
          state.inner.style.width = '';
          state.inner.style.transform = '';
          state.subcard.style.touchAction = state.metrics.isScrollable ? 'pan-y' : 'none';
        }
        return;
      }

      state.frame = requestAnimationFrame(tick);
    };

    active.lastTimestamp = performance.now();
    active.frame = requestAnimationFrame(tick);
  }

  openSubmenu(submenuId: string, options: { immediate?: boolean; focusFirstOption?: boolean } = {}): boolean {
    if (!this.isOpenState) return false;
    const subcard = document.getElementById(submenuId);
    const ownerTrigger = Array.from(this.menu.querySelectorAll<HTMLButtonElement>('[data-submenu-toggle]'))
      .find(btn => btn.getAttribute('aria-controls') === submenuId);
    if (!subcard || !ownerTrigger || ownerTrigger.hidden) return false;

    // Finish parent open morph cleanly if user taps a submenu row mid-opening.
    if (this.morphMode === 'open') {
      this.clearMorphContainerStyles();
      this.clearTriggerInlineStyles();
      this.anchor.classList.add('is-trigger-hidden');
      this.menu.style.width = `${this.layoutMetrics?.cardWidth ?? 216}px`;
    }
    this.clearElasticState();

    // Tapping the active subcard while it is open or mid-fold toggles like FlClash _toggleTop.
    if (this.activeSubcard && this.activeSubcard.subcard === subcard) {
      if (this.activeSubcard.folding && !options.immediate) {
        this.activeSubcard.folding = false;
        this.activeSubcard.subcard.classList.remove('is-closing');
        this.activeSubcard.subcard.classList.add('is-open', 'is-morphing');
        this.activeSubcard.ownerTrigger.setAttribute('aria-expanded', 'true');
        this.activeSubcard.ownerTrigger.classList.add('is-submenu-open', 'is-covered-by-subcard');
        this.runSubcardSpring();
        return true;
      }
      return true;
    }

    if (this.activeSubcard) {
      this.hideSubcardNow(false);
    }

    const inner = this.ensureSubcardInner(subcard);
    subcard.hidden = false;
    subcard.inert = false;
    subcard.style.opacity = '0';

    if (supportsPopover(subcard) && !subcard.matches(':popover-open')) {
      try {
        (subcard as HTMLElement & { showPopover: () => void }).showPopover();
      } catch {
        // Fallback to z-index fixed positioning when Top Layer is unavailable.
      }
    }

    const metrics = this.measureSubcardLayout(subcard, ownerTrigger);
    if (!metrics) {
      subcard.hidden = true;
      subcard.inert = true;
      return false;
    }

    ownerTrigger.setAttribute('aria-expanded', 'true');
    ownerTrigger.classList.add('is-submenu-open', 'is-covered-by-subcard');

    const headerBtn = subcard.querySelector<HTMLButtonElement>('[data-submenu-close]');
    const chevronEl = headerBtn?.querySelector<HTMLElement>('.header-overflow-chevron') ?? null;
    const bodyEl = subcard.querySelector<HTMLElement>('.header-overflow-subcard-body');

    const immediate = Boolean(options.immediate || prefersReducedMotion());
    const state: ActiveSubcardState = {
      subcard,
      inner,
      headerBtn,
      chevronEl,
      bodyEl,
      ownerTrigger,
      unfold: immediate ? 1 : 0,
      velocity: 0,
      folding: false,
      frame: null,
      lastTimestamp: 0,
      metrics,
    };
    this.activeSubcard = state;

    subcard.classList.remove('is-closing');
    subcard.classList.add('is-open');
    if (!immediate) {
      subcard.classList.add('is-morphing');
    }

    this.applySubcardFrame(state);

    if (immediate) {
      inner.style.width = '';
      inner.style.transform = '';
      subcard.style.touchAction = metrics.isScrollable ? 'pan-y' : 'none';
      if (bodyEl) bodyEl.style.opacity = '1';
      subcard.style.opacity = '1';
    } else {
      subcard.style.touchAction = 'none';
      this.runSubcardSpring();
    }

    if (options.focusFirstOption) {
      const items = getItemsInContainer(subcard);
      const selected = items.find(el => el.getAttribute('aria-checked') === 'true') ?? items[1] ?? items[0];
      selected?.focus({ preventScroll: true });
    }
    return true;
  }

  closeSubmenu(immediate = false, restoreFocus = true): boolean {
    const active = this.activeSubcard;
    if (!active) return false;
    this.clearSubcardElasticState(false);
    if (immediate || prefersReducedMotion()) {
      this.hideSubcardNow(restoreFocus);
      return true;
    }
    if (active.folding) return true;

    active.folding = true;
    active.subcard.style.touchAction = 'none';
    active.subcard.classList.remove('is-open');
    active.subcard.classList.add('is-closing', 'is-morphing');
    active.ownerTrigger.setAttribute('aria-expanded', 'false');
    active.ownerTrigger.classList.remove('is-submenu-open');
    this.runSubcardSpring();
    return true;
  }

  toggleTopSubcard(): void {
    const active = this.activeSubcard;
    if (!active) return;
    if (active.folding) {
      active.folding = false;
      active.subcard.classList.remove('is-closing');
      active.subcard.classList.add('is-open', 'is-morphing');
      active.ownerTrigger.setAttribute('aria-expanded', 'true');
      active.ownerTrigger.classList.add('is-submenu-open', 'is-covered-by-subcard');
      this.runSubcardSpring();
      return;
    }
    this.closeSubmenu(false, true);
  }

  private hideNow(): void {
    this.hideSubcardNow(false);
    this.clearMorphContainerStyles();
    this.clearElasticState();
    this.clearTriggerInlineStyles();
    this.anchor.classList.remove('is-trigger-hidden', 'covers-anchor', 'closing');
    this.trigger.classList.remove('is-open');
    this.menu.classList.remove('is-open', 'is-closing', 'opens-up', 'covers-anchor', 'is-scrollable');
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
    this.menu.style.touchAction = '';
    this.menu.style.removeProperty('--menu-pad-right-rest');
    this.menu.style.removeProperty('--menu-pad-right-morph');
    this.layoutMetrics = null;
    this.onDidClose?.(this);
  }

  measureAndPosition(): MenuLayoutMetrics | null {
    const triggerRect = readUntransformedRect(this.trigger);
    if (!triggerRect.width || !triggerRect.height) return null;
    const pillWrap = this.trigger.closest<HTMLElement>('.logs-action-pill');
    const coverRect = pillWrap ? readUntransformedRect(pillWrap) : triggerRect;
    const alignRight = Math.max(triggerRect.right, coverRect.right);
    const alignTop = Math.min(triggerRect.top, coverRect.top);
    const alignBottom = Math.max(triggerRect.bottom, coverRect.bottom);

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
    const padLeft = Math.max(0, Math.round(Number.parseFloat(cs.paddingLeft) || 8));
    const borderX = (Number.parseFloat(cs.borderLeftWidth) || 0) + (Number.parseFloat(cs.borderRightWidth) || 0);
    const borderY = (Number.parseFloat(cs.borderTopWidth) || 0) + (Number.parseFloat(cs.borderBottomWidth) || 0);
    const naturalHeight = Math.ceil(Math.max(measuredRect.height, this.menu.scrollHeight + borderY));
    const cardWidth = Math.round(clamp(measuredRect.width || 212, 200, Math.min(286, vpWidth - pad * 2)));
    const cardHeight = Math.round(clamp(naturalHeight, Math.max(44, triggerRect.height), availableHeight));
    const isScrollable = naturalHeight > cardHeight + 1;

    this.menu.classList.toggle('is-scrollable', isScrollable);
    let effectiveMorphPadRight = padLeft;
    if (!this.menu.classList.contains('is-morphing')) {
      let scrollbarW = 0;
      if (isScrollable) {
        this.menu.style.width = `${cardWidth}px`;
        this.menu.style.maxHeight = `${cardHeight}px`;
        scrollbarW = Math.max(0, Math.round(this.menu.offsetWidth - this.menu.clientWidth - borderX));
      }
      const basePadRight = padLeft;
      const minGap = 4;
      const restPadRight = isScrollable ? Math.max(minGap, basePadRight - scrollbarW) : basePadRight;
      const morphPadRight = isScrollable ? restPadRight + scrollbarW : basePadRight;
      effectiveMorphPadRight = morphPadRight;
      this.menu.style.setProperty('--menu-pad-right-rest', `${restPadRight}px`);
      this.menu.style.setProperty('--menu-pad-right-morph', `${morphPadRight}px`);
    } else {
      const morphVar = Number.parseFloat(this.menu.style.getPropertyValue('--menu-pad-right-morph'));
      if (Number.isFinite(morphVar)) effectiveMorphPadRight = morphVar;
    }
    const contentWidth = Math.max(0, cardWidth - padLeft - effectiveMorphPadRight - borderX);

    const maxLeft = Math.max(vpLeft + pad, vpRight - pad - cardWidth);
    const cardLeft = Math.round(clamp(alignRight - cardWidth, vpLeft + pad, maxLeft));

    const spaceBelowFromTop = vpBottom - pad - alignTop;
    const spaceAboveFromBottom = alignBottom - (vpTop + pad);
    const opensUp = spaceBelowFromTop < cardHeight && spaceAboveFromBottom > spaceBelowFromTop;

    const rawTop = opensUp
      ? alignBottom - cardHeight
      : alignTop;
    const maxTop = Math.max(vpTop + pad, vpBottom - pad - cardHeight);
    const cardTop = Math.round(clamp(rawTop, vpTop + pad, maxTop));

    const triggerStyle = getComputedStyle(this.trigger);
    const triggerRadiusRaw = Number.parseFloat(triggerStyle.borderTopLeftRadius);
    const triggerRadius = Number.isFinite(triggerRadiusRaw)
      ? Math.min(Math.min(triggerRect.width, triggerRect.height) / 2, triggerRadiusRaw)
      : Math.min(triggerRect.width, triggerRect.height) / 2;
    const targetRadiusRaw = Number.parseFloat(cs.borderTopLeftRadius);
    const targetRadius = Number.isFinite(targetRadiusRaw) && targetRadiusRaw > 0 ? targetRadiusRaw : 20;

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
      this.menu.style.touchAction = isScrollable ? 'pan-y' : 'none';
    }

    const metrics: MenuLayoutMetrics = {
      cardLeft,
      cardTop,
      cardWidth,
      cardHeight,
      contentWidth,
      maxHeight: availableHeight,
      isScrollable,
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
    if (this.activeSubcard) {
      const m = this.measureSubcardLayout(this.activeSubcard.subcard, this.activeSubcard.ownerTrigger);
      if (m) {
        this.activeSubcard.metrics = m;
        this.applySubcardFrame(this.activeSubcard);
      }
      return;
    }
    this.measureAndPosition();
  }

  private startOpenMorph(fromState: MenuMorphSnapshot | null): void {
    const m = this.layoutMetrics;
    if (!m || prefersReducedMotion()) {
      this.anchor.classList.add('is-trigger-hidden');
      this.menu.classList.add('is-open');
      if (m) this.menu.style.touchAction = m.isScrollable ? 'pan-y' : 'none';
      return;
    }

    this.clearMorphContainerStyles();
    this.clearElasticState();
    this.morphMode = 'open';
    this.anchor.classList.add('is-morphing');
    this.menu.classList.add('is-morphing', 'is-open');
    this.anchor.classList.remove('is-trigger-hidden');
    this.innerWrap.style.width = `${m.contentWidth}px`;
    this.menu.style.touchAction = 'none';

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
          const settledMetrics = this.layoutMetrics || m;
          this.clearTriggerInlineStyles();
          this.anchor.classList.add('is-trigger-hidden');
          this.menu.style.width = `${settledMetrics.cardWidth}px`;
          this.menu.style.touchAction = settledMetrics.isScrollable ? 'pan-y' : 'none';
        }
      }
    };
    this.morphFrame = requestAnimationFrame(tick);
  }

  private startCloseMorph(): void {
    // Capture current geometry before resetting receding scale if a sub-card was active.
    this.hideSubcardNow(false);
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
    this.innerWrap.style.width = `${m.contentWidth}px`;
    this.menu.style.touchAction = 'none';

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

      const outT = clamp(elapsedSec / 0.22, 0, 1);
      const reveal = outT >= 1 ? 0 : startReveal * (1 - Math.pow(outT, 1.35));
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

      const absorbedT = clamp((elapsedSec - 0.14) / 0.20, 0, 1);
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
    this.hideSubcardNow(false);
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
    if (!this.isOpenState && this.menu.hidden && !this.activeSubcard) return;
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
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (this.activeSubcard && !this.activeSubcard.folding) {
        this.closeSubmenu(false, true);
      } else {
        this.close({ restoreFocus: true });
      }
      return;
    }
    if (event.key === 'Tab') {
      this.close({ immediate: true });
      return;
    }
    if (
      event.key === 'ArrowRight'
      && !this.activeSubcard
      && document.activeElement instanceof HTMLButtonElement
      && document.activeElement.hasAttribute('data-submenu-toggle')
    ) {
      const targetId = document.activeElement.getAttribute('aria-controls');
      if (targetId) {
        event.preventDefault();
        this.openSubmenu(targetId, { focusFirstOption: true });
      }
      return;
    }
    if (event.key === 'ArrowLeft' && this.activeSubcard && !this.activeSubcard.folding) {
      event.preventDefault();
      this.closeSubmenu(false, true);
      return;
    }

    const items = this.getItems();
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

  // Clone all LOG_LEVELS radio rows BEFORE ensureFallbackSvgIcons runs so icons render cleanly.
  const levelAllRow = document.querySelector<HTMLButtonElement>('#log-submenu-level [data-log-level="all"]');
  if (levelAllRow?.parentElement && levelAllRow.parentElement.querySelectorAll('[data-log-level]').length === 1) {
    for (const level of LOG_LEVELS) {
      const radio = levelAllRow.cloneNode(true) as HTMLButtonElement;
      radio.dataset.logLevel = level.value;
      radio.classList.remove('is-selected');
      radio.setAttribute('aria-checked', 'false');
      const labelSpan = radio.querySelector<HTMLElement>('.header-overflow-item-label') || radio.querySelector('span');
      if (labelSpan) labelSpan.textContent = level.text;
      levelAllRow.parentElement.appendChild(radio);
    }
  }

  const anchors = Array.from(document.querySelectorAll<HTMLElement>('.header-overflow-anchor'));
  for (const anchor of anchors) {
    const trigger = anchor.querySelector<HTMLElement>('.header-overflow-trigger');
    const menu = anchor.querySelector<HTMLElement>('.header-overflow-menu:not(.header-overflow-subcard)');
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

    menu.addEventListener('touchstart', event => {
      instance.handleTouchStart(event, 'menu');
    }, { passive: true, signal });

    menu.addEventListener('touchmove', event => {
      instance.handleTouchMove(event, 'menu');
    }, { passive: false, signal });

    menu.addEventListener('touchend', event => {
      instance.handleTouchEnd(event, 'menu');
    }, { passive: true, signal });

    menu.addEventListener('touchcancel', event => {
      instance.handleTouchEnd(event, 'menu');
    }, { passive: true, signal });

    menu.addEventListener('wheel', event => {
      instance.handleWheel(event);
    }, { passive: false, signal });

    menu.addEventListener('click', event => {
      if (event.isTrusted && instance.shouldIgnoreClick()) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const target = event.target instanceof Element ? event.target : null;

      // Receding parent menu acts like an overlay backdrop: any tap folds the active subcard.
      if (instance.hasSubcardOpen()) {
        event.stopPropagation();
        instance.closeSubmenu(false, true);
        return;
      }

      const submenuToggle = target?.closest<HTMLButtonElement>('[data-submenu-toggle]');
      if (submenuToggle && menu.contains(submenuToggle)) {
        event.stopPropagation();
        const targetId = submenuToggle.getAttribute('aria-controls') || '';
        if (targetId) instance.openSubmenu(targetId, { focusFirstOption: false });
        return;
      }

      const item = target?.closest<HTMLButtonElement>('[role="menuitem"]');
      if (!item || item.disabled || item.getAttribute('aria-disabled') === 'true') return;
      instance.close();
    }, { signal });

    // Bind sibling floating subcards owned by this parent menu.
    const subcards = Array.from(
      anchor.querySelectorAll<HTMLElement>(`.header-overflow-subcard[data-parent-menu="${menu.id}"]`),
    );
    for (const subcard of subcards) {
      if (supportsPopover(subcard) && !subcard.hasAttribute('popover')) {
        subcard.setAttribute('popover', 'manual');
      }
      subcard.hidden = true;
      subcard.inert = true;

      subcard.addEventListener('keydown', event => {
        instance.handleMenuKeydown(event);
      }, { signal });

      subcard.addEventListener('touchstart', event => {
        instance.handleTouchStart(event, 'subcard');
      }, { passive: true, signal });

      subcard.addEventListener('touchmove', event => {
        instance.handleTouchMove(event, 'subcard');
      }, { passive: false, signal });

      subcard.addEventListener('touchend', event => {
        instance.handleTouchEnd(event, 'subcard');
      }, { passive: true, signal });

      subcard.addEventListener('touchcancel', event => {
        instance.handleTouchEnd(event, 'subcard');
      }, { passive: true, signal });

      subcard.addEventListener('wheel', event => {
        instance.handleSubcardWheel(event, subcard);
      }, { passive: false, signal });

      subcard.addEventListener('click', event => {
        if (event.isTrusted && instance.shouldIgnoreClick()) {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        const target = event.target instanceof Element ? event.target : null;
        if (!target) return;

        const closeHeader = target.closest<HTMLButtonElement>('[data-submenu-close]');
        if (closeHeader && subcard.contains(closeHeader)) {
          event.stopPropagation();
          instance.toggleTopSubcard();
          return;
        }

        const radioItem = target.closest<HTMLButtonElement>('[role="menuitemradio"]');
        if (radioItem && subcard.contains(radioItem)) {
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
          instance.close();
          return;
        }
      }, { signal });
    }
  }

  document.addEventListener('pointerdown', event => {
    const target = event.target instanceof Node ? event.target : null;
    for (const instance of instances.values()) {
      if (!instance.isOpen()) continue;
      if (instance.containsEventTarget(target)) continue;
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
      if (
        instance.menu.contains(event.target)
        || instance.getActiveSubcardElement()?.contains(event.target)
        || !event.target.contains(instance.anchor)
      ) {
        continue;
      }
      if (instance.hasScrolledAncestor(event.target)) {
        instance.close();
      }
    }
  }, { capture: true, passive: true, signal });

  // Logs Header: merged pill, leftward search bar, sub-card filter state, and source toggle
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
        const logsInstance = instances.get('logs-overflow-menu');
        if (logsInstance?.getActiveSubcardElement()?.id === 'log-submenu-session') {
          logsInstance.closeSubmenu(true, false);
        }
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

  const hasOpenMenu = (): boolean => {
    for (const instance of instances.values()) {
      if (instance.isOpen()) return true;
    }
    return false;
  };

  const handleBack = (): boolean => {
    for (const instance of instances.values()) {
      if (!instance.isOpen()) continue;
      if (instance.hasSubcardOpen()) {
        instance.closeSubmenu(false, true);
      } else {
        instance.close();
      }
      return true;
    }
    return false;
  };

  const controller: HeaderOverflowMenusController = {
    closeAll,
    hasOpenMenu,
    handleBack,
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
      const logsInstance = instances.get('logs-overflow-menu');
      if (open) {
        logsInstance?.open('none');
        logsInstance?.openSubmenu('log-submenu-level', { immediate: false });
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
