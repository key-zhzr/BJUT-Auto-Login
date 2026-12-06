import { rubberBand } from './flclash-morph';

type SheetHeaderMode = 'pair' | 'dismiss-only' | 'none';

interface SlottedButtonRecord {
  button: HTMLElement;
  originalParent: HTMLElement;
  originalNextSibling: Node | null;
  addedClasses: string[];
  hadAriaLabel: boolean;
  previousAriaLabel: string | null;
  hadFormAttr: boolean;
  previousFormAttr: string | null;
  wrappedLabel: HTMLSpanElement | null;
  iconSvg: SVGSVGElement | null;
  savedChildNodes: Node[];
}

interface SlottedHeadingRecord {
  heading: HTMLElement;
  originalParent: HTMLElement;
  originalNextSibling: Node | null;
}

interface SheetSlotState {
  grabber: HTMLElement | null;
  header: HTMLElement | null;
  spacer: HTMLElement | null;
  heading: SlottedHeadingRecord | null;
  closeButton: SlottedButtonRecord | null;
  submitButton: SlottedButtonRecord | null;
  actionsContainer: HTMLElement | null;
  actionsMarkedEmpty: boolean;
}

const ALERT_MODAL_IDS = new Set([
  'alert-modal',
  'confirm-modal',
  'delete-modal',
  'security-modal',
]);

const GUARDED_MODAL_IDS = new Set([
  'tos-modal',
  'security-modal',
  'delete-modal',
  'confirm-modal',
  'alert-modal',
]);

const COMPACT_FORM_MODAL_IDS = new Set([
  'add-modal',
  'edit-modal',
  'password-prompt-modal',
  'setting-input-modal',
  'config-transfer-modal',
  'billing-webvpn-modal',
]);

const COMPLEX_FORM_MODAL_IDS = new Set([
  'network-profile-modal',
  'router-connect-modal',
  'list-manage-modal',
  'router-admin-editor',
]);

const MULTIACTION_MODAL_IDS = new Set([
  'tos-modal',
  'update-modal',
  'alipay-payment-modal',
  'wechat-payment-modal',
  'billing-webvpn-modal',
  'diagnostic-step-details-dialog',
]);

const CUSTOM_HEADER_MODAL_IDS = new Set([
  'alipay-payment-modal',
  'wechat-payment-modal',
]);

const NATIVE_DISMISS_SELECTOR = [
  '.basic-sheet-icon-btn.is-close',
  '.config-qr-close',
  '[data-cancel]',
  '#btn-cancel-add',
  '#btn-cancel-edit',
  '#btn-password-prompt-cancel',
  '#btn-setting-input-cancel',
  '#btn-router-connect-cancel',
  '#btn-cancel-network-profile',
  '#btn-switch-account-cancel',
  '#btn-list-manage-close',
  '#btn-update-cancel',
  '#btn-update-later',
  '#btn-alipay-payment-close-icon',
  '#btn-wechat-payment-close-icon',
  '.diagnostic-details-actions .btn-primary',
].join(',');

const HANDLE_ZONE_SELECTOR = [
  '.basic-sheet-grabber',
  '.basic-sheet-header',
  '.update-modal-header',
  '.alipay-payment-modal-header',
].join(',');

const HANDLE_INTERACTIVE_SELECTOR = 'button,input,textarea,select,a,label,.custom-select';
const BODY_INTERACTIVE_SELECTOR = 'button,input,textarea,select,a,.custom-select,.custom-select-options,.switch';

function isScrollableOverflow(value: string): boolean {
  return value === 'auto' || value === 'scroll' || value === 'overlay';
}

function collectVerticalScrollers(startEl: Element, root: HTMLElement): HTMLElement[] {
  const scrollers: HTMLElement[] = [];
  let node: Element | null = startEl;
  while (node) {
    if (node instanceof HTMLElement) {
      const style = getComputedStyle(node);
      if (isScrollableOverflow(style.overflowY) && node.scrollHeight > node.clientHeight + 2) {
        scrollers.push(node);
      }
    }
    if (node === root) break;
    node = node.parentElement;
  }
  return scrollers;
}

function findHorizontalScroller(startEl: Element, root: HTMLElement): HTMLElement | null {
  let node: Element | null = startEl;
  while (node) {
    if (node instanceof HTMLElement) {
      const style = getComputedStyle(node);
      if (isScrollableOverflow(style.overflowX) && node.scrollWidth > node.clientWidth + 2) {
        return node;
      }
    }
    if (node === root) break;
    node = node.parentElement;
  }
  return null;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

let formCounter = 0;
let initialized = false;
let lastDragDismissAt = 0;

function isBasicTheme(): boolean {
  const theme = document.documentElement.dataset.theme || 'basic';
  return theme === 'basic';
}

function isNarrowViewport(): boolean {
  return window.matchMedia?.('(max-width: 768px)').matches ?? window.innerWidth <= 768;
}

function isOnboardingOverlay(element: Element | null): boolean {
  if (!(element instanceof HTMLElement)) return false;
  return element.id === 'onboarding-dialog' || element.classList.contains('onboarding-overlay');
}

function createSheetSvg(kind: 'close' | 'confirm'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.25');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('basic-sheet-btn-icon');

  if (kind === 'close') {
    const p1 = document.createElementNS(SVG_NS, 'path');
    p1.setAttribute('d', 'M18 6 6 18');
    const p2 = document.createElementNS(SVG_NS, 'path');
    p2.setAttribute('d', 'm6 6 12 12');
    svg.append(p1, p2);
  } else {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', 'M20 6 9 17l-5-5');
    svg.append(path);
  }
  return svg;
}

function ensureFormId(form: HTMLFormElement): string {
  if (!form.id) {
    formCounter += 1;
    form.id = `basic-modal-form-${formCounter}`;
  }
  return form.id;
}

function findHeading(content: HTMLElement): HTMLElement | null {
  for (const child of Array.from(content.children)) {
    if (!(child instanceof HTMLElement)) continue;
    const tag = child.tagName;
    if (tag === 'H2' || tag === 'H3') return child;
  }
  return null;
}

function findSheetButtons(
  overlay: HTMLElement,
  content: HTMLElement,
  mode: SheetHeaderMode,
): {
  actionsContainer: HTMLElement | null;
  closeButton: HTMLButtonElement | null;
  submitButton: HTMLButtonElement | null;
} {
  if (mode === 'none') {
    return { actionsContainer: null, closeButton: null, submitButton: null };
  }
  if (overlay.classList.contains('config-qr-overlay')) {
    const qrClose = content.querySelector<HTMLButtonElement>('.config-qr-close');
    return { actionsContainer: null, closeButton: qrClose, submitButton: null };
  }
  const actionsContainer = content.querySelector<HTMLElement>('.modal-actions');
  if (!actionsContainer) {
    return { actionsContainer: null, closeButton: null, submitButton: null };
  }
  const buttons = Array.from(actionsContainer.children).filter(
    (node): node is HTMLButtonElement => node instanceof HTMLButtonElement,
  );
  if (mode === 'dismiss-only') {
    const closeButton = buttons[0] ?? null;
    return { actionsContainer, closeButton, submitButton: null };
  }
  const submitButton = buttons.find(btn => btn.type === 'submit') ?? null;
  const closeButton = buttons.find(btn => btn !== submitButton && btn.type === 'button') ?? buttons[0] ?? null;
  return { actionsContainer, closeButton, submitButton };
}

function detectSheetHeaderMode(overlay: HTMLElement, content: HTMLElement): SheetHeaderMode {
  const id = overlay.id;
  if (
    ALERT_MODAL_IDS.has(id)
    || GUARDED_MODAL_IDS.has(id)
    || MULTIACTION_MODAL_IDS.has(id)
    || CUSTOM_HEADER_MODAL_IDS.has(id)
    || overlay.dataset.basicModalKind === 'alert'
    || overlay.dataset.basicModalMultiaction === 'true'
    || overlay.dataset.basicModalCustomHeader === 'true'
  ) {
    return 'none';
  }
  if (overlay.classList.contains('config-qr-overlay')) {
    return 'dismiss-only';
  }
  const heading = findHeading(content);
  const actionsContainer = content.querySelector<HTMLElement>('.modal-actions');
  if (!heading || !actionsContainer) return 'none';
  const buttons = Array.from(actionsContainer.children).filter(
    (node): node is HTMLButtonElement => node instanceof HTMLButtonElement,
  );
  if (buttons.length === 1) return 'dismiss-only';
  if (buttons.length === 2 && buttons.some(btn => btn.type === 'submit')) return 'pair';
  return 'none';
}

function slotButton(button: HTMLButtonElement, kind: 'close' | 'confirm'): SlottedButtonRecord {
  const originalParent = button.parentElement!;
  const originalNextSibling = button.nextSibling;
  const hadAriaLabel = button.hasAttribute('aria-label');
  const previousAriaLabel = button.getAttribute('aria-label');
  const hadFormAttr = button.hasAttribute('form');
  const previousFormAttr = button.getAttribute('form');

  const labelText = (button.textContent || '').trim();
  if (!hadAriaLabel && labelText) {
    button.setAttribute('aria-label', labelText);
  }

  if (kind === 'confirm') {
    const owningForm = button.form || button.closest('form');
    if (owningForm) {
      button.setAttribute('form', ensureFormId(owningForm));
    }
  }

  const savedChildNodes = Array.from(button.childNodes);
  const labelSpan = document.createElement('span');
  labelSpan.className = 'basic-sheet-btn-label';
  for (const node of savedChildNodes) {
    labelSpan.append(node);
  }
  const iconSvg = createSheetSvg(kind);
  button.append(labelSpan, iconSvg);

  const addedClasses = ['basic-sheet-icon-btn', kind === 'close' ? 'is-close' : 'is-confirm'];
  button.classList.add(...addedClasses);

  return {
    button,
    originalParent,
    originalNextSibling,
    addedClasses,
    hadAriaLabel,
    previousAriaLabel,
    hadFormAttr,
    previousFormAttr,
    wrappedLabel: labelSpan,
    iconSvg,
    savedChildNodes,
  };
}

function restoreButton(record: SlottedButtonRecord | null): void {
  if (!record) return;
  const { button, originalParent, originalNextSibling, addedClasses, iconSvg, wrappedLabel, savedChildNodes } = record;
  button.classList.remove(...addedClasses);
  if (iconSvg?.parentNode === button) iconSvg.remove();
  if (wrappedLabel && wrappedLabel.parentNode === button) {
    for (const node of savedChildNodes) {
      button.insertBefore(node, wrappedLabel);
    }
    wrappedLabel.remove();
  }
  if (record.hadAriaLabel) {
    if (record.previousAriaLabel !== null) button.setAttribute('aria-label', record.previousAriaLabel);
  } else {
    button.removeAttribute('aria-label');
  }
  if (record.hadFormAttr) {
    if (record.previousFormAttr !== null) button.setAttribute('form', record.previousFormAttr);
  } else {
    button.removeAttribute('form');
  }
  if (originalParent.isConnected) {
    if (originalNextSibling && originalNextSibling.parentNode === originalParent) {
      originalParent.insertBefore(button, originalNextSibling);
    } else {
      originalParent.append(button);
    }
  }
}

export function findDismissButton(overlay: HTMLElement): HTMLElement | null {
  if (overlay.dataset.basicModalGuarded === 'true') return null;
  const match = overlay.querySelector<HTMLElement>(NATIVE_DISMISS_SELECTOR);
  if (match && !match.hidden) return match;

  if (overlay.dataset.basicModalKind !== 'alert') {
    const fallback = overlay.querySelector<HTMLButtonElement>('.modal-actions button[type="button"]:not(:disabled)');
    if (fallback && !fallback.hidden) return fallback;
  }
  return null;
}

/** Classifies a `.modal-overlay` with FlClash modal metadata unless guarded/excluded. */
export function classifyModal(overlay: HTMLElement): void {
  if (isOnboardingOverlay(overlay)) return;
  const content = overlay.querySelector<HTMLElement>('.modal-content');
  if (!content) return;

  const setDataset = (key: keyof DOMStringMap, value: string | undefined) => {
    if (value === undefined) return;
    if (overlay.dataset[key] !== value) {
      overlay.dataset[key] = value;
    }
  };

  const id = overlay.id;
  if (!overlay.dataset.basicModalKind) {
    setDataset('basicModalKind', ALERT_MODAL_IDS.has(id) ? 'alert' : 'sheet');
  }
  if (GUARDED_MODAL_IDS.has(id)) {
    setDataset('basicModalGuarded', 'true');
  }
  if (COMPACT_FORM_MODAL_IDS.has(id) || overlay.classList.contains('image-captcha-overlay')) {
    setDataset('basicModalForm', 'compact');
  } else if (COMPLEX_FORM_MODAL_IDS.has(id)) {
    setDataset('basicModalForm', 'complex');
  }
  if (MULTIACTION_MODAL_IDS.has(id)) {
    setDataset('basicModalMultiaction', 'true');
  }
  if (CUSTOM_HEADER_MODAL_IDS.has(id)) {
    setDataset('basicModalCustomHeader', 'true');
  }

  const headerMode = detectSheetHeaderMode(overlay, content);
  setDataset('basicModalSheetHeader', headerMode);
}

function clearDragState(overlay: HTMLElement, content: HTMLElement | null, clearLifecycle = true): void {
  overlay.classList.remove('is-modal-dragging', 'is-modal-snapping');
  if (clearLifecycle) {
    overlay.classList.remove('is-closing', 'is-modal-settled');
  }
  if (overlay.style.getPropertyValue('--basic-modal-scrim-alpha')) {
    overlay.style.removeProperty('--basic-modal-scrim-alpha');
  }
  if (content && content.style.transform) {
    content.style.transform = '';
  }
}

function restoreSheetLayout(overlay: HTMLElement, slotStates: WeakMap<HTMLElement, SheetSlotState>): void {
  const state = slotStates.get(overlay);
  if (!state) return;
  slotStates.delete(overlay);

  restoreButton(state.closeButton);
  restoreButton(state.submitButton);
  if (state.heading) {
    const { heading, originalParent, originalNextSibling } = state.heading;
    if (originalParent.isConnected) {
      if (originalNextSibling && originalNextSibling.parentNode === originalParent) {
        originalParent.insertBefore(heading, originalNextSibling);
      } else {
        originalParent.append(heading);
      }
    }
  }
  if (state.actionsContainer && state.actionsMarkedEmpty) {
    state.actionsContainer.classList.remove('basic-sheet-actions-empty');
  }
  state.spacer?.remove();
  state.header?.remove();
  state.grabber?.remove();
}

function syncSheetLayout(overlay: HTMLElement, slotStates: WeakMap<HTMLElement, SheetSlotState>): void {
  if (isOnboardingOverlay(overlay)) return;
  classifyModal(overlay);

  const content = overlay.querySelector<HTMLElement>('.modal-content');
  if (!content) return;

  const shouldUseSheet = isBasicTheme()
    && isNarrowViewport()
    && overlay.dataset.basicModalKind === 'sheet';

  if (!shouldUseSheet) {
    clearDragState(overlay, content);
    restoreSheetLayout(overlay, slotStates);
    return;
  }

  if (slotStates.has(overlay)) return;

  const guarded = overlay.dataset.basicModalGuarded === 'true';
  const mode = (overlay.dataset.basicModalSheetHeader || 'none') as SheetHeaderMode;
  const heading = mode !== 'none' ? findHeading(content) : null;
  const { actionsContainer, closeButton, submitButton } = findSheetButtons(overlay, content, mode);

  if (guarded && mode === 'none') return;

  let grabber: HTMLElement | null = null;
  if (!guarded) {
    grabber = document.createElement('div');
    grabber.className = 'basic-sheet-grabber';
    grabber.setAttribute('aria-hidden', 'true');
    grabber.append(document.createElement('span'));
    content.prepend(grabber);
  }

  let header: HTMLElement | null = null;
  let headingRecord: SlottedHeadingRecord | null = null;
  let closeRecord: SlottedButtonRecord | null = null;
  let submitRecord: SlottedButtonRecord | null = null;
  let spacer: HTMLElement | null = null;
  let actionsMarkedEmpty = false;

  if (mode !== 'none' && heading && closeButton && (mode === 'dismiss-only' || submitButton)) {
    header = document.createElement('div');
    header.className = 'basic-sheet-header';

    headingRecord = {
      heading,
      originalParent: heading.parentElement!,
      originalNextSibling: heading.nextSibling,
    };

    closeRecord = slotButton(closeButton, 'close');
    header.append(closeButton, heading);

    if (mode === 'pair' && submitButton) {
      submitRecord = slotButton(submitButton, 'confirm');
      header.append(submitButton);
    } else {
      spacer = document.createElement('span');
      spacer.className = 'basic-sheet-spacer';
      spacer.setAttribute('aria-hidden', 'true');
      header.append(spacer);
    }

    if (grabber) {
      grabber.after(header);
    } else {
      content.prepend(header);
    }

    if (actionsContainer && actionsContainer.children.length === 0) {
      actionsContainer.classList.add('basic-sheet-actions-empty');
      actionsMarkedEmpty = true;
    }
  }

  if (!grabber && !header) return;

  slotStates.set(overlay, {
    grabber,
    header,
    spacer,
    heading: headingRecord,
    closeButton: closeRecord,
    submitButton: submitRecord,
    actionsContainer,
    actionsMarkedEmpty,
  });
}

function attachDragToDismiss(overlay: HTMLElement, wiredOverlays: WeakSet<HTMLElement>): void {
  if (wiredOverlays.has(overlay) || isOnboardingOverlay(overlay)) return;
  const content = overlay.querySelector<HTMLElement>('.modal-content');
  if (!content) return;
  wiredOverlays.add(overlay);

  let activePointerId: number | null = null;
  let activeTouchId: number | null = null;
  let startX = 0;
  let startY = 0;
  let lockBaseY = 0;
  let offset = 0;
  let fromHandle = false;
  let lockedDrag = false;
  let sheetHeight = 320;
  let verticalScrollers: HTMLElement[] = [];
  let hasHorizontalScroller = false;
  let velSamples: Array<{ t: number; y: number }> = [];
  let dragFrame = 0;
  let snapTimer = 0;

  const anyVerticalScrollerScrolled = () => verticalScrollers.some(sc => sc.scrollTop > 0.5);

  const findTouchById = (list: TouchList, id: number): Touch | null => {
    for (let i = 0; i < list.length; i += 1) {
      if (list[i].identifier === id) return list[i];
    }
    return null;
  };

  const finishSnap = () => {
    window.clearTimeout(snapTimer);
    overlay.classList.remove('is-modal-snapping');
    content.removeEventListener('transitionend', onSnapTransitionEnd);
  };

  const onSnapTransitionEnd = (event: TransitionEvent) => {
    if (event.target === content && event.propertyName === 'transform') {
      finishSnap();
    }
  };

  const paintDragFrame = () => {
    dragFrame = 0;
    if (!lockedDrag) return;
    const scrimAlpha = Math.max(0.18, 1 - Math.max(0, offset) / Math.max(220, sheetHeight * 0.78));
    content.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
    overlay.style.setProperty('--basic-modal-scrim-alpha', scrimAlpha.toFixed(3));
  };

  const scheduleDragPaint = () => {
    if (!dragFrame) {
      dragFrame = requestAnimationFrame(paintDragFrame);
    }
  };

  const computeReleaseVelocity = (now: number): number => {
    const valid = velSamples.filter(s => now - s.t <= 80);
    if (valid.length < 2) return 0;
    const oldest = valid[0];
    const newest = valid[valid.length - 1];
    const dt = newest.t - oldest.t;
    if (now - newest.t > 75 || dt < 6) return 0;
    return (newest.y - oldest.y) / dt;
  };

  const resetGesture = () => {
    if (dragFrame) {
      cancelAnimationFrame(dragFrame);
      dragFrame = 0;
    }
    if (activePointerId !== null && content.hasPointerCapture?.(activePointerId)) {
      content.releasePointerCapture(activePointerId);
    }
    activePointerId = null;
    activeTouchId = null;
    lockedDrag = false;
    offset = 0;
    verticalScrollers = [];
    hasHorizontalScroller = false;
    velSamples = [];
  };

  const beginTracking = (target: EventTarget | null, clientX: number, clientY: number, timeStamp: number): boolean => {
    if (!isBasicTheme() || !isNarrowViewport()) return false;
    if (overlay.dataset.basicModalKind !== 'sheet' || overlay.dataset.basicModalGuarded === 'true') return false;
    if (overlay.classList.contains('hidden') || overlay.classList.contains('is-closing')) return false;

    const el = target instanceof Element ? target : null;
    if (!el) return false;

    const inHandleZone = Boolean(el.closest(HANDLE_ZONE_SELECTOR));
    if (inHandleZone) {
      if (el.closest(HANDLE_INTERACTIVE_SELECTOR)) return false;
      verticalScrollers = [];
      hasHorizontalScroller = false;
    } else {
      if (el.closest(BODY_INTERACTIVE_SELECTOR)) return false;
      verticalScrollers = collectVerticalScrollers(el, content);
      hasHorizontalScroller = Boolean(findHorizontalScroller(el, content));
      if (anyVerticalScrollerScrolled()) return false;
    }

    finishSnap();
    if (dragFrame) {
      cancelAnimationFrame(dragFrame);
      dragFrame = 0;
    }
    sheetHeight = Math.max(220, content.offsetHeight || 320);
    startX = clientX;
    startY = clientY;
    lockBaseY = clientY;
    offset = 0;
    fromHandle = inHandleZone;
    lockedDrag = false;
    velSamples = [{ t: timeStamp || performance.now(), y: clientY }];
    return true;
  };

  const updateTracking = (
    clientX: number,
    clientY: number,
    timeStamp: number,
    prevent: () => void,
    pointerIdForCapture: number | null,
  ) => {
    const dx = clientX - startX;
    const dy = clientY - startY;
    const now = timeStamp || performance.now();

    if (!lockedDrag) {
      if (fromHandle) {
        if (Math.abs(dy) <= 4 || Math.abs(dy) < Math.abs(dx)) return;
      } else if (hasHorizontalScroller && Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 4) {
        resetGesture();
        return;
      } else if (verticalScrollers.length === 0) {
        if (Math.abs(dx) > Math.abs(dy) * 1.15 && Math.abs(dx) > 6) {
          resetGesture();
          return;
        }
        if (Math.abs(dy) <= 6 || Math.abs(dy) <= Math.abs(dx) * 1.1) return;
      } else {
        if (dy < -4 || Math.abs(dx) > Math.abs(dy) || anyVerticalScrollerScrolled()) {
          resetGesture();
          return;
        }
        if (dy <= 8 || dy <= Math.abs(dx) * 1.2) return;
      }
      lockedDrag = true;
      const deadzone = fromHandle ? 4 : (verticalScrollers.length === 0 ? 6 : 8);
      lockBaseY = startY + Math.sign(dy) * Math.min(Math.abs(dy), deadzone);
      velSamples = [{ t: now, y: clientY }];
      overlay.classList.add('is-modal-dragging', 'is-modal-settled');
      if (pointerIdForCapture !== null) {
        try {
          content.setPointerCapture?.(pointerIdForCapture);
        } catch {
          // Ignore synthetic pointer events without capture backing.
        }
      }
    }

    prevent();

    velSamples.push({ t: now, y: clientY });
    while (velSamples.length > 2 && now - velSamples[0].t > 80) {
      velSamples.shift();
    }

    const dragDy = clientY - lockBaseY;
    offset = dragDy >= 0 ? dragDy : -rubberBand(-dragDy, 36);
    scheduleDragPaint();
  };

  const finishTracking = (committed: boolean, timeStamp: number) => {
    const wasLocked = lockedDrag;
    if (wasLocked && dragFrame) {
      cancelAnimationFrame(dragFrame);
      paintDragFrame();
    }
    const finalOffset = offset;
    const finalVelocity = computeReleaseVelocity(timeStamp || performance.now());
    resetGesture();

    if (!wasLocked) return;

    const dismissThreshold = Math.min(130, sheetHeight * 0.34);
    const shouldDismiss = committed
      && (finalOffset > dismissThreshold || (finalVelocity > 0.55 && finalOffset > 28));

    overlay.classList.remove('is-modal-dragging');

    if (shouldDismiss) {
      const dismissBtn = findDismissButton(overlay);
      if (dismissBtn) {
        lastDragDismissAt = Date.now();
        overlay.classList.add('is-closing', 'is-modal-settled');
        content.style.transform = '';
        overlay.style.removeProperty('--basic-modal-scrim-alpha');
        dismissBtn.click();
        return;
      }
    }

    overlay.classList.add('is-modal-snapping', 'is-modal-settled');
    content.style.transform = '';
    overlay.style.removeProperty('--basic-modal-scrim-alpha');
    content.addEventListener('transitionend', onSnapTransitionEnd);
    snapTimer = window.setTimeout(finishSnap, 320);
  };

  // Dedicated native touch handling so Android WebView pan scrolling does not cancel drags mid-gesture.
  content.addEventListener('touchstart', event => {
    if (event.touches.length !== 1 || activeTouchId !== null) return;
    if (activePointerId !== null) resetGesture();
    const touch = event.touches[0];
    if (!beginTracking(event.target, touch.clientX, touch.clientY, event.timeStamp)) return;
    activeTouchId = touch.identifier;
  }, { passive: true });

  content.addEventListener('touchmove', event => {
    if (activeTouchId === null) return;
    const touch = findTouchById(event.touches, activeTouchId);
    if (!touch) return;
    updateTracking(
      touch.clientX,
      touch.clientY,
      event.timeStamp,
      () => {
        if (event.cancelable) event.preventDefault();
      },
      null,
    );
  }, { passive: false });

  const endTouchTracking = (event: TouchEvent, committed: boolean) => {
    if (activeTouchId === null) return;
    if (findTouchById(event.touches, activeTouchId)) return;
    finishTracking(committed, event.timeStamp);
  };
  content.addEventListener('touchend', event => endTouchTracking(event, true), { passive: true });
  content.addEventListener('touchcancel', event => endTouchTracking(event, false), { passive: true });

  content.addEventListener('pointerdown', event => {
    if (activeTouchId !== null) return;
    if (event.isPrimary === false || (event.pointerType === 'mouse' && event.button !== 0)) return;
    if (!beginTracking(event.target, event.clientX, event.clientY, event.timeStamp)) return;
    activePointerId = event.pointerId;
  });

  content.addEventListener('pointermove', event => {
    if (activeTouchId !== null || activePointerId !== event.pointerId) return;
    updateTracking(
      event.clientX,
      event.clientY,
      event.timeStamp,
      () => {
        if (event.cancelable) event.preventDefault();
      },
      event.pointerId,
    );
  });

  const completePointerDrag = (event: PointerEvent) => {
    if (activeTouchId !== null || activePointerId !== event.pointerId) return;
    finishTracking(event.type === 'pointerup', event.timeStamp);
  };

  content.addEventListener('pointerup', completePointerDrag);
  content.addEventListener('pointercancel', completePointerDrag);
}

/**
 * Initializes FlClash-style modal classification, mobile bottom sheet headers,
 * drag-to-dismiss gestures, and backdrop click-to-close strictly for the `basic` theme.
 */
export function setupBasicModals(): void {
  if (initialized || typeof document === 'undefined') return;
  initialized = true;

  const knownOverlays = new Set<HTMLElement>();
  const wiredDragOverlays = new WeakSet<HTMLElement>();
  const observedOverlays = new WeakSet<HTMLElement>();
  const slotStates = new WeakMap<HTMLElement, SheetSlotState>();

  const syncActiveModalBodyClass = () => {
    const anyVisible = Array.from(
      document.querySelectorAll<HTMLElement>('.modal-overlay:not(.hidden), .image-captcha-overlay:not(.hidden), .config-qr-overlay:not(.hidden)'),
    ).some(el => el.isConnected && !el.hidden);
    document.body.classList.toggle('has-active-modal', anyVisible);
  };

  const registerOverlay = (overlay: HTMLElement) => {
    if (!overlay.classList.contains('modal-overlay') || isOnboardingOverlay(overlay)) return;
    knownOverlays.add(overlay);
    classifyModal(overlay);
    syncSheetLayout(overlay, slotStates);
    attachDragToDismiss(overlay, wiredDragOverlays);

    if (!observedOverlays.has(overlay)) {
      observedOverlays.add(overlay);
      const content = overlay.querySelector<HTMLElement>('.modal-content');
      let settleTimer: number | null = null;
      const clearSettleTimer = () => {
        if (settleTimer !== null) {
          window.clearTimeout(settleTimer);
          settleTimer = null;
        }
      };
      const markModalSettled = () => {
        clearSettleTimer();
        if (!overlay.classList.contains('hidden') && !overlay.classList.contains('is-closing')) {
          overlay.classList.add('is-modal-settled');
        }
      };
      content?.addEventListener('animationend', event => {
        if (event.target !== content) return;
        if (event.animationName !== 'basicSheetOpen' && event.animationName !== 'basicModalOpen') return;
        markModalSettled();
      });
      content?.addEventListener('transitionend', event => {
        if (event.target !== content || event.propertyName !== 'transform') return;
        markModalSettled();
      });
      let wasHidden = overlay.classList.contains('hidden');
      const classObserver = new MutationObserver(() => {
        if (!overlay.isConnected) return;
        const isHidden = overlay.classList.contains('hidden');
        if (isHidden === wasHidden) return;
        wasHidden = isHidden;
        clearSettleTimer();
        if (!isHidden) {
          clearDragState(overlay, overlay.querySelector<HTMLElement>('.modal-content'), true);
          syncSheetLayout(overlay, slotStates);
          if (content && document.body.classList.contains('is-android') && getComputedStyle(content).animationName === 'none') {
            settleTimer = window.setTimeout(markModalSettled, 310);
          }
        } else {
          clearDragState(overlay, overlay.querySelector<HTMLElement>('.modal-content'), true);
        }
        syncActiveModalBodyClass();
      });
      classObserver.observe(overlay, { attributes: true, attributeFilter: ['class', 'hidden'] });
    }
  };

  const syncAll = () => {
    for (const overlay of Array.from(knownOverlays)) {
      if (!overlay.isConnected) {
        knownOverlays.delete(overlay);
        continue;
      }
      syncSheetLayout(overlay, slotStates);
    }
    document.querySelectorAll<HTMLElement>('.modal-overlay').forEach(registerOverlay);
    syncActiveModalBodyClass();
  };

  syncAll();

  const bodyObserver = new MutationObserver(mutations => {
    let touchedOverlays = false;
    for (const mutation of mutations) {
      for (const node of Array.from(mutation.addedNodes)) {
        if (!(node instanceof HTMLElement)) continue;
        if (node.matches('.modal-overlay, .image-captcha-overlay, .config-qr-overlay')) {
          touchedOverlays = true;
          registerOverlay(node);
        } else {
          node.querySelectorAll<HTMLElement>('.modal-overlay').forEach(modal => {
            touchedOverlays = true;
            registerOverlay(modal);
          });
        }
      }
      for (const node of Array.from(mutation.removedNodes)) {
        if (node instanceof HTMLElement && knownOverlays.has(node)) {
          touchedOverlays = true;
          knownOverlays.delete(node);
        } else if (node instanceof HTMLElement && node.matches('.image-captcha-overlay, .config-qr-overlay')) {
          touchedOverlays = true;
        }
      }
    }
    if (touchedOverlays) syncActiveModalBodyClass();
  });
  bodyObserver.observe(document.body, { childList: true });

  let lastTheme = document.documentElement.dataset.theme || 'basic';
  const themeObserver = new MutationObserver(() => {
    const nextTheme = document.documentElement.dataset.theme || 'basic';
    if (nextTheme === lastTheme) return;
    lastTheme = nextTheme;
    syncAll();
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  const mediaQuery = window.matchMedia?.('(max-width: 768px)');
  if (mediaQuery) {
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', syncAll);
    } else {
      window.addEventListener('resize', syncAll);
    }
  }

  document.addEventListener('click', event => {
    if (!isBasicTheme()) return;
    if (Date.now() - lastDragDismissAt < 180) return;

    const target = event.target;
    if (!(target instanceof HTMLElement) || !target.classList.contains('modal-overlay')) return;
    if (isOnboardingOverlay(target)) return;
    if (target.classList.contains('hidden') || target.classList.contains('is-closing')) return;
    if (target.dataset.basicModalGuarded === 'true') return;
    if (target.id === 'alipay-payment-modal' || target.id === 'wechat-payment-modal') return;

    findDismissButton(target)?.click();
  });
}
