export type DashboardWidgetId =
  | 'router-dashboard'
  | 'override-options'
  | 'status-card'
  | 'dual-stack'
  | 'update-bar'
  | 'info-account'
  | 'info-balance'
  | 'info-flow'
  | 'traffic-gauge'
  | 'device-usage'
  | 'router-device-usage';

export interface DashboardWidgetMeta {
  id: DashboardWidgetId;
  title: string;
  subtitle: string;
  span: 'wide' | 'compact';
  defaultHidden?: boolean;
  conditional?: boolean;
  iconSvg: string;
}

export interface PersistedDashboardLayout {
  version: 1;
  order: DashboardWidgetId[];
  hidden: DashboardWidgetId[];
}

export const DASHBOARD_LAYOUT_STORAGE_KEY = 'bjut_dashboard_layout_v1';

const ICONS = {
  router: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="14" width="20" height="6" rx="2"/><path d="M6 14V8"/><path d="M18 14V8"/><path d="M6.01 18h.01"/><path d="M10.01 18h.01"/></svg>',
  sliders: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="18" y2="18"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="10" cy="18" r="2"/></svg>',
  wifi: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h.01"/><path d="M5 12.859a10 10 0 0 1 14 0"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/></svg>',
  network: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8"/><path d="M3.6 15h16.8"/><path d="M12 3a14 14 0 0 0 0 18"/><path d="M12 3a14 14 0 0 1 0 18"/></svg>',
  clock: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>',
  user: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0 1 16 0"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M16 12h5"/></svg>',
  flow: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" x2="18" y1="20" y2="10"/><line x1="12" x2="12" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="14"/></svg>',
  gauge: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/></svg>',
  chart: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><path d="m7 14 4-4 3 3 5-6"/></svg>',
};

const PLUS_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>';
const MINUS_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>';

export const DASHBOARD_WIDGET_CATALOG: DashboardWidgetMeta[] = [
  { id: 'router-dashboard', title: '路由器面板', subtitle: '上游状态与手动连接控制', span: 'wide', conditional: true, iconSvg: ICONS.router },
  { id: 'override-options', title: '登录覆盖与网络详情', subtitle: '指定账号/登录方式与当前 SSID/IP', span: 'wide', defaultHidden: true, iconSvg: ICONS.sliders },
  { id: 'status-card', title: '网络状态与登录', subtitle: '校园网连通状态与一键登录', span: 'wide', iconSvg: ICONS.wifi },
  { id: 'dual-stack', title: 'IPv4 / IPv6 状态', subtitle: '双栈互联网实时连通指示', span: 'wide', iconSvg: ICONS.network },
  { id: 'update-bar', title: '检测进度与更新', subtitle: '最近更新时间与倒计时', span: 'wide', iconSvg: ICONS.clock },
  { id: 'info-account', title: '当前账号', subtitle: '校园网登录学工号', span: 'compact', iconSvg: ICONS.user },
  { id: 'info-balance', title: '账户余额', subtitle: '计费系统可用余额', span: 'compact', iconSvg: ICONS.wallet },
  { id: 'info-flow', title: '剩余流量', subtitle: '套内与总剩余一键切换', span: 'compact', iconSvg: ICONS.flow },
  { id: 'traffic-gauge', title: '总流量进度', subtitle: '套餐内与余额扣费双环进度', span: 'compact', iconSvg: ICONS.gauge },
  { id: 'device-usage', title: '流量趋势', subtitle: '本机按分钟/小时/日用量图表', span: 'wide', iconSvg: ICONS.chart },
  { id: 'router-device-usage', title: '路由器流量趋势', subtitle: '路由上游设备周期用量图表', span: 'wide', conditional: true, iconSvg: ICONS.router },
];

const DEFAULT_ORDER: DashboardWidgetId[] = DASHBOARD_WIDGET_CATALOG.map(item => item.id);
const VALID_WIDGET_IDS = new Set<DashboardWidgetId>(DEFAULT_ORDER);
const META_BY_ID = new Map<DashboardWidgetId, DashboardWidgetMeta>(
  DASHBOARD_WIDGET_CATALOG.map(item => [item.id, item]),
);

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
}

function defaultLayout(moreOptionsEnabled: boolean): PersistedDashboardLayout {
  return {
    version: 1,
    order: [...DEFAULT_ORDER],
    hidden: moreOptionsEnabled ? [] : ['override-options'],
  };
}

export function normalizeDashboardLayout(raw: unknown, moreOptionsFallback = false): PersistedDashboardLayout {
  const fallback = defaultLayout(moreOptionsFallback);
  if (!raw || typeof raw !== 'object') return fallback;
  const candidate = raw as { order?: unknown; hidden?: unknown };
  const order: DashboardWidgetId[] = [];
  if (Array.isArray(candidate.order)) {
    for (const id of candidate.order) {
      if (typeof id === 'string' && VALID_WIDGET_IDS.has(id as DashboardWidgetId) && !order.includes(id as DashboardWidgetId)) {
        order.push(id as DashboardWidgetId);
      }
    }
  }
  for (const id of DEFAULT_ORDER) {
    if (!order.includes(id)) order.push(id);
  }
  const hidden: DashboardWidgetId[] = [];
  if (Array.isArray(candidate.hidden)) {
    for (const id of candidate.hidden) {
      if (typeof id === 'string' && VALID_WIDGET_IDS.has(id as DashboardWidgetId) && !hidden.includes(id as DashboardWidgetId)) {
        hidden.push(id as DashboardWidgetId);
      }
    }
  } else {
    hidden.push(...fallback.hidden);
  }
  return { version: 1, order, hidden };
}

export function readDashboardLayoutPreference(): string | null {
  return typeof localStorage === 'undefined' ? null : localStorage.getItem(DASHBOARD_LAYOUT_STORAGE_KEY);
}

export function writeDashboardLayoutPreference(raw: string | null): void {
  if (typeof localStorage === 'undefined') return;
  if (raw === null || raw === '') {
    localStorage.removeItem(DASHBOARD_LAYOUT_STORAGE_KEY);
    return;
  }
  try {
    const normalized = normalizeDashboardLayout(JSON.parse(raw), localStorage.getItem('bjut_more_options') === 'true');
    localStorage.setItem(DASHBOARD_LAYOUT_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    localStorage.removeItem(DASHBOARD_LAYOUT_STORAGE_KEY);
  }
}

export interface DashboardLayoutController {
  isEditing: () => boolean;
  enterEditMode: () => void;
  exitEditMode: () => boolean;
  resetLayout: () => void;
  isWidgetHidden: (id: DashboardWidgetId) => boolean;
  setWidgetHidden: (id: DashboardWidgetId, hidden: boolean, options?: { silent?: boolean; animate?: boolean }) => void;
  setWidgetAvailable: (id: DashboardWidgetId, available: boolean) => void;
  setLocalHeadingVisible: (visible: boolean) => void;
  reloadFromStorage: () => void;
}

export function setupDashboardLayout(options: {
  onHiddenChange?: (id: DashboardWidgetId, hidden: boolean) => void;
} = {}): DashboardLayoutController {
  const dashboardEl = document.getElementById('dashboard')!;
  const gridEl = document.getElementById('dashboard-grid')!;
  const titleEl = document.getElementById('dashboard-page-title')!;
  const billingBtn = document.getElementById('btn-open-billing') as HTMLButtonElement;
  const editBtn = document.getElementById('btn-dashboard-edit') as HTMLButtonElement;
  const resetBtn = document.getElementById('btn-dashboard-reset') as HTMLButtonElement;
  const doneBtn = document.getElementById('btn-dashboard-edit-done') as HTMLButtonElement;
  const trayEl = document.getElementById('dashboard-addable-tray')!;
  const trayListEl = document.getElementById('dashboard-addable-list')!;
  const localHeadingEl = document.getElementById('dashboard-local-label');
  const mainEl = document.getElementById('main-content');

  const widgetEls = new Map<DashboardWidgetId, HTMLElement>();
  for (const meta of DASHBOARD_WIDGET_CATALOG) {
    const el = gridEl.querySelector<HTMLElement>(`[data-dashboard-widget="${meta.id}"]`);
    if (el) widgetEls.set(meta.id, el);
  }

  const availableMap = new Map<DashboardWidgetId, boolean>();
  for (const meta of DASHBOARD_WIDGET_CATALOG) {
    const el = widgetEls.get(meta.id);
    const initiallyAvailable = meta.conditional ? Boolean(el && !el.hidden) : true;
    availableMap.set(meta.id, initiallyAvailable);
  }

  const loadState = (): PersistedDashboardLayout => {
    const moreOptions = localStorage.getItem('bjut_more_options') === 'true';
    const raw = localStorage.getItem(DASHBOARD_LAYOUT_STORAGE_KEY);
    if (!raw) return defaultLayout(moreOptions);
    try {
      return normalizeDashboardLayout(JSON.parse(raw), moreOptions);
    } catch {
      return defaultLayout(moreOptions);
    }
  };

  let state = loadState();
  let editing = false;
  let localHeadingRequested = Boolean(localHeadingEl && !localHeadingEl.hidden);

  const persistState = () => {
    localStorage.setItem(DASHBOARD_LAYOUT_STORAGE_KEY, JSON.stringify(state));
  };

  const ensureRemoveButton = (id: DashboardWidgetId, el: HTMLElement) => {
    let btn = el.querySelector<HTMLButtonElement>(':scope > .dashboard-widget-remove-btn');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dashboard-widget-remove-btn';
      btn.innerHTML = MINUS_SVG;
      const meta = META_BY_ID.get(id);
      btn.setAttribute('aria-label', `隐藏${meta?.title || '模块'}`);
      btn.title = `隐藏${meta?.title || '模块'}`;
      btn.addEventListener('pointerdown', event => {
        event.stopPropagation();
      });
      btn.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        if (!editing) return;
        setWidgetHidden(id, true, { animate: true });
      });
      el.append(btn);
    }
  };

  for (const [id, el] of widgetEls) {
    ensureRemoveButton(id, el);
  }

  const isVisibleWidget = (id: DashboardWidgetId): boolean => (
    Boolean(availableMap.get(id)) && !state.hidden.includes(id)
  );

  const syncOrphanCompactSpans = () => {
    const visibleEls: HTMLElement[] = [];
    for (const child of Array.from(gridEl.children)) {
      if (!(child instanceof HTMLElement) || child.classList.contains('is-widget-dragging')) continue;
      if (child.classList.contains('dashboard-widget-slot')) {
        child.classList.remove('is-orphan-span');
        visibleEls.push(child);
        continue;
      }
      const id = child.dataset.dashboardWidget as DashboardWidgetId | undefined;
      if (!id) continue;
      child.classList.remove('is-orphan-span');
      if (!child.hidden && isVisibleWidget(id)) {
        visibleEls.push(child);
      }
    }

    let run: HTMLElement[] = [];
    const flushRun = () => {
      if (run.length % 2 === 1) {
        const last = run[run.length - 1];
        if (last.dataset.dashboardWidget || last.classList.contains('dashboard-widget-slot')) {
          last.classList.add('is-orphan-span');
        }
      }
      run = [];
    };
    for (const el of visibleEls) {
      if (el.dataset.widgetSpan === 'compact') {
        run.push(el);
      } else {
        flushRun();
      }
    }
    flushRun();
  };

  const positionLocalHeading = () => {
    if (!localHeadingEl) return;
    if (editing || !localHeadingRequested) {
      localHeadingEl.hidden = true;
      return;
    }
    const firstLocalVisible = state.order.find(id => id !== 'router-dashboard' && isVisibleWidget(id));
    if (!firstLocalVisible) {
      localHeadingEl.hidden = true;
      return;
    }
    const anchorEl = widgetEls.get(firstLocalVisible);
    if (anchorEl && anchorEl.previousElementSibling !== localHeadingEl) {
      gridEl.insertBefore(localHeadingEl, anchorEl);
    }
    localHeadingEl.hidden = false;
  };

  const renderAddableTray = () => {
    const addables = DASHBOARD_WIDGET_CATALOG.filter(meta => (
      Boolean(availableMap.get(meta.id)) && state.hidden.includes(meta.id)
    ));
    if (!editing || addables.length === 0) {
      trayEl.hidden = true;
      trayListEl.replaceChildren();
      return;
    }
    trayEl.hidden = false;
    const rows = addables.map(meta => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dashboard-addable-item';
      btn.dataset.addWidget = meta.id;
      btn.innerHTML = [
        `<span class="dashboard-addable-plus" aria-hidden="true">${PLUS_SVG}</span>`,
        `<span class="dashboard-addable-icon" aria-hidden="true">${meta.iconSvg}</span>`,
        '<span class="dashboard-addable-copy">',
        `<strong>${meta.title}</strong>`,
        `<small>${meta.subtitle}</small>`,
        '</span>',
      ].join('');
      btn.addEventListener('click', () => {
        setWidgetHidden(meta.id, false, { animate: true });
      });
      return btn;
    });
    trayListEl.replaceChildren(...rows);
  };

  const captureWidgetRects = (excludeEl?: HTMLElement | null): Map<HTMLElement, DOMRect> => {
    const rects = new Map<HTMLElement, DOMRect>();
    for (const child of Array.from(gridEl.children)) {
      if (!(child instanceof HTMLElement) || child === excludeEl || child.hidden || child === localHeadingEl) continue;
      rects.set(child, child.getBoundingClientRect());
    }
    return rects;
  };

  const animateFlip = (beforeRects: Map<HTMLElement, DOMRect>, excludeEl?: HTMLElement | null) => {
    if (prefersReducedMotion()) return;
    const moved: HTMLElement[] = [];
    for (const [el, prev] of beforeRects) {
      if (!el.isConnected || el.hidden || el === excludeEl) continue;
      const next = el.getBoundingClientRect();
      const dx = prev.left - next.left;
      const dy = prev.top - next.top;
      if (Math.abs(dx) < 0.75 && Math.abs(dy) < 0.75) continue;
      el.style.transition = 'none';
      el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      moved.push(el);
    }
    if (moved.length === 0) return;
    void gridEl.offsetHeight;
    requestAnimationFrame(() => {
      for (const el of moved) {
        el.style.transition = 'transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1)';
        el.style.transform = 'translate3d(0, 0, 0)';
        window.setTimeout(() => {
          if (el.style.transform === 'translate3d(0, 0, 0)' || el.style.transform === 'translate3d(0px, 0px, 0px)') {
            el.style.removeProperty('transition');
            el.style.removeProperty('transform');
          }
        }, 240);
      }
    });
  };

  const applyDomOrderAndVisibility = () => {
    for (const id of state.order) {
      const el = widgetEls.get(id);
      if (!el) continue;
      gridEl.append(el);
      el.hidden = !isVisibleWidget(id);
    }
    syncOrphanCompactSpans();
    positionLocalHeading();
    renderAddableTray();
  };

  const syncHeaderChrome = () => {
    dashboardEl.classList.toggle('is-editing', editing);
    titleEl.textContent = editing ? '编辑控制台' : '控制台';
    billingBtn.hidden = editing;
    editBtn.hidden = editing;
    resetBtn.hidden = !editing;
    doneBtn.hidden = !editing;
  };

  const setWidgetHidden = (
    id: DashboardWidgetId,
    hidden: boolean,
    opts: { silent?: boolean; animate?: boolean } = {},
  ) => {
    const currentlyHidden = state.hidden.includes(id);
    if (currentlyHidden === hidden) return;
    const beforeRects = opts.animate && !prefersReducedMotion() ? captureWidgetRects() : null;
    if (hidden) {
      state.hidden = [...state.hidden, id];
    } else {
      state.hidden = state.hidden.filter(item => item !== id);
    }
    persistState();
    applyDomOrderAndVisibility();
    if (beforeRects) {
      animateFlip(beforeRects);
      if (!hidden) {
        const addedEl = widgetEls.get(id);
        if (addedEl && !addedEl.hidden && typeof addedEl.animate === 'function') {
          addedEl.animate(
            [
              { opacity: 0, transform: 'translate3d(0, 12px, 0) scale(0.96)' },
              { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
            ],
            { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
          );
        }
      }
    }
    if (!opts.silent) {
      options.onHiddenChange?.(id, hidden);
    }
  };

  const setWidgetAvailable = (id: DashboardWidgetId, available: boolean) => {
    if (availableMap.get(id) === available) return;
    availableMap.set(id, available);
    applyDomOrderAndVisibility();
  };

  const setLocalHeadingVisible = (visible: boolean) => {
    localHeadingRequested = visible;
    positionLocalHeading();
  };

  const enterEditMode = () => {
    if (editing) return;
    editing = true;
    syncHeaderChrome();
    applyDomOrderAndVisibility();
  };

  const exitEditMode = (): boolean => {
    if (!editing) return false;
    cancelActiveDrag();
    editing = false;
    syncHeaderChrome();
    applyDomOrderAndVisibility();
    return true;
  };

  const resetLayout = () => {
    const prevOverrideHidden = state.hidden.includes('override-options');
    const beforeRects = captureWidgetRects();
    state = defaultLayout(false);
    persistState();
    applyDomOrderAndVisibility();
    animateFlip(beforeRects);
    if (prevOverrideHidden !== state.hidden.includes('override-options')) {
      options.onHiddenChange?.('override-options', state.hidden.includes('override-options'));
    }
  };

  // Drag-to-reorder engine with touch hold guard + floating lifted card + GPU FLIP placeholder swaps
  interface DragSession {
    widgetId: DashboardWidgetId;
    widgetEl: HTMLElement;
    placeholderEl: HTMLElement;
    pointerId: number;
    pointerType: string;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    originLeft: number;
    originTop: number;
    originWidth: number;
    originHeight: number;
    holdTimer: number | null;
    lifted: boolean;
    lastSwapAt: number;
    autoScrollRaf: number | null;
  }

  let dragSession: DragSession | null = null;

  const stopAutoScroll = () => {
    if (dragSession?.autoScrollRaf !== null && dragSession?.autoScrollRaf !== undefined) {
      cancelAnimationFrame(dragSession.autoScrollRaf);
      dragSession.autoScrollRaf = null;
    }
  };

  const maybeSwapAtPointer = (session: DragSession) => {
    const now = performance.now();
    if (now - session.lastSwapAt < 110) return;
    const x = session.lastX;
    const y = session.lastY;

    const candidates: HTMLElement[] = [];
    for (const child of Array.from(gridEl.children)) {
      if (!(child instanceof HTMLElement)) continue;
      if (child === session.widgetEl || child === session.placeholderEl || child === localHeadingEl) continue;
      if (child.hidden || !child.dataset.dashboardWidget) continue;
      candidates.push(child);
    }

    let hit: HTMLElement | null = null;
    for (const candidate of candidates) {
      const r = candidate.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
        hit = candidate;
        break;
      }
    }
    if (!hit) return;

    const hitRect = hit.getBoundingClientRect();
    const children = Array.from(gridEl.children);
    const placeholderIdx = children.indexOf(session.placeholderEl);
    const hitIdx = children.indexOf(hit);
    if (placeholderIdx < 0 || hitIdx < 0) return;

    const isSameRowCompact = session.placeholderEl.dataset.widgetSpan === 'compact'
      && hit.dataset.widgetSpan === 'compact'
      && Math.abs(hitRect.top - session.placeholderEl.getBoundingClientRect().top) < 28;
    const insertAfter = isSameRowCompact
      ? x > hitRect.left + hitRect.width * 0.5
      : hitIdx > placeholderIdx;

    const beforeRects = captureWidgetRects(session.widgetEl);
    if (insertAfter) {
      if (hit.nextElementSibling === session.placeholderEl) return;
      gridEl.insertBefore(session.placeholderEl, hit.nextElementSibling);
    } else {
      if (hit.previousElementSibling === session.placeholderEl) return;
      gridEl.insertBefore(session.placeholderEl, hit);
    }
    session.lastSwapAt = now;
    syncOrphanCompactSpans();
    animateFlip(beforeRects, session.widgetEl);
  };

  const runAutoScrollLoop = () => {
    const session = dragSession;
    if (!session || !session.lifted || !mainEl) {
      stopAutoScroll();
      return;
    }
    const bounds = mainEl.getBoundingClientRect();
    const edge = 68;
    let delta = 0;
    if (session.lastY < bounds.top + edge) {
      delta = -Math.ceil(((bounds.top + edge - session.lastY) / edge) * 11);
    } else if (session.lastY > bounds.bottom - edge) {
      delta = Math.ceil(((session.lastY - (bounds.bottom - edge)) / edge) * 11);
    }
    if (delta !== 0) {
      mainEl.scrollTop += delta;
      maybeSwapAtPointer(session);
    }
    session.autoScrollRaf = requestAnimationFrame(runAutoScrollLoop);
  };

  const liftDragSession = (session: DragSession) => {
    if (session.lifted || dragSession !== session) return;
    session.lifted = true;
    const rect = session.widgetEl.getBoundingClientRect();
    session.originLeft = rect.left;
    session.originTop = rect.top;
    session.originWidth = rect.width;
    session.originHeight = rect.height;

    session.placeholderEl.className = 'dashboard-widget-slot';
    if (session.widgetEl.dataset.widgetSpan) {
      session.placeholderEl.dataset.widgetSpan = session.widgetEl.dataset.widgetSpan;
    }
    if (session.widgetEl.classList.contains('is-orphan-span')) {
      session.placeholderEl.classList.add('is-orphan-span');
    }
    session.placeholderEl.style.height = `${Math.round(rect.height)}px`;

    gridEl.insertBefore(session.placeholderEl, session.widgetEl);
    session.widgetEl.classList.add('is-widget-dragging');
    session.widgetEl.style.position = 'fixed';
    session.widgetEl.style.left = `${rect.left}px`;
    session.widgetEl.style.top = `${rect.top}px`;
    session.widgetEl.style.width = `${rect.width}px`;
    session.widgetEl.style.height = `${rect.height}px`;
    session.widgetEl.style.margin = '0';
    session.widgetEl.style.zIndex = '60';
    session.widgetEl.style.pointerEvents = 'none';
    const dx = session.lastX - session.startX;
    const dy = session.lastY - session.startY;
    session.widgetEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(1.02)`;
    try {
      session.widgetEl.setPointerCapture(session.pointerId);
    } catch {}
    dashboardEl.classList.add('is-widget-reordering');
    runAutoScrollLoop();
  };

  const cancelActiveDrag = () => {
    const session = dragSession;
    if (!session) return;
    dragSession = null;
    if (session.holdTimer !== null) {
      window.clearTimeout(session.holdTimer);
      session.holdTimer = null;
    }
    stopAutoScroll();
    dashboardEl.classList.remove('is-widget-reordering');
    if (session.lifted) {
      if (session.placeholderEl.isConnected) {
        gridEl.insertBefore(session.widgetEl, session.placeholderEl);
        session.placeholderEl.remove();
      }
      session.widgetEl.classList.remove('is-widget-dragging');
      for (const prop of ['position', 'left', 'top', 'width', 'height', 'margin', 'z-index', 'pointer-events', 'transform', 'transition']) {
        session.widgetEl.style.removeProperty(prop);
      }
    }
  };

  const finishDrag = () => {
    const session = dragSession;
    if (!session) return;
    if (session.holdTimer !== null) {
      window.clearTimeout(session.holdTimer);
      session.holdTimer = null;
    }
    stopAutoScroll();
    dragSession = null;
    dashboardEl.classList.remove('is-widget-reordering');

    if (!session.lifted) return;

    const dropEl = session.widgetEl;
    const placeholder = session.placeholderEl;
    if (placeholder.isConnected) {
      gridEl.insertBefore(dropEl, placeholder);
      placeholder.remove();
    }
    dropEl.classList.remove('is-widget-dragging');
    for (const prop of ['position', 'left', 'top', 'width', 'height', 'margin', 'z-index', 'pointer-events', 'transform', 'transition']) {
      dropEl.style.removeProperty(prop);
    }

    const domOrder: DashboardWidgetId[] = [];
    for (const child of Array.from(gridEl.children)) {
      if (!(child instanceof HTMLElement)) continue;
      const id = child.dataset.dashboardWidget as DashboardWidgetId | undefined;
      if (id && VALID_WIDGET_IDS.has(id) && !domOrder.includes(id)) {
        domOrder.push(id);
      }
    }
    for (const id of state.order) {
      if (!domOrder.includes(id)) domOrder.push(id);
    }
    state.order = domOrder;
    persistState();
    applyDomOrderAndVisibility();
  };

  gridEl.addEventListener('pointerdown', event => {
    if (!editing || !event.isPrimary) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target || target.closest('.dashboard-widget-remove-btn')) return;
    const widgetEl = target.closest<HTMLElement>('[data-dashboard-widget]');
    const widgetId = widgetEl?.dataset.dashboardWidget as DashboardWidgetId | undefined;
    if (!widgetEl || !widgetId || !gridEl.contains(widgetEl) || widgetEl.hidden) return;

    cancelActiveDrag();
    const session: DragSession = {
      widgetId,
      widgetEl,
      placeholderEl: document.createElement('div'),
      pointerId: event.pointerId,
      pointerType: event.pointerType || 'touch',
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      originLeft: 0,
      originTop: 0,
      originWidth: 0,
      originHeight: 0,
      holdTimer: null,
      lifted: false,
      lastSwapAt: 0,
      autoScrollRaf: null,
    };
    dragSession = session;

    if (session.pointerType === 'touch') {
      session.holdTimer = window.setTimeout(() => {
        session.holdTimer = null;
        liftDragSession(session);
      }, 180);
    }
  });

  window.addEventListener('pointermove', event => {
    const session = dragSession;
    if (!session || event.pointerId !== session.pointerId) return;
    session.lastX = event.clientX;
    session.lastY = event.clientY;
    const dx = event.clientX - session.startX;
    const dy = event.clientY - session.startY;
    if (!session.lifted) {
      if (session.pointerType === 'touch') {
        if (Math.hypot(dx, dy) > 8) {
          cancelActiveDrag();
        }
        return;
      }
      if (Math.hypot(dx, dy) > 5) {
        liftDragSession(session);
      } else {
        return;
      }
    }
    session.widgetEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(1.02)`;
    maybeSwapAtPointer(session);
  }, { passive: true });
  window.addEventListener('touchmove', event => {
    if (dragSession?.lifted) {
      event.preventDefault();
    }
  }, { passive: false });

  window.addEventListener('pointerup', event => {
    if (dragSession && event.pointerId === dragSession.pointerId) {
      finishDrag();
    }
  });
  window.addEventListener('pointercancel', event => {
    if (dragSession && event.pointerId === dragSession.pointerId) {
      cancelActiveDrag();
    }
  });

  editBtn.addEventListener('click', () => enterEditMode());
  doneBtn.addEventListener('click', () => exitEditMode());
  resetBtn.addEventListener('click', () => resetLayout());

  applyDomOrderAndVisibility();
  syncHeaderChrome();

  return {
    isEditing: () => editing,
    enterEditMode,
    exitEditMode,
    resetLayout,
    isWidgetHidden: id => state.hidden.includes(id),
    setWidgetHidden,
    setWidgetAvailable,
    setLocalHeadingVisible,
    reloadFromStorage: () => {
      state = loadState();
      applyDomOrderAndVisibility();
    },
  };
}
