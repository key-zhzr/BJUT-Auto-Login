import { isLiquidNavAnimating, whenLiquidNavSettled } from './liquid-nav';

/** Extend sticky header backgrounds to the app top edge and enable
 * translucent opacity gradient veil once page content begins scrolling underneath. */
export function setupPageHeaders() {
  const main = document.getElementById('main-content');
  if (!main) return;
  const headers = Array.from(main.querySelectorAll<HTMLElement>(':scope > .page > .page-header'));
  const logsContainer = document.querySelector<HTMLElement>('#logs .logs-container');
  let frame: number | null = null;
  let deferredUntilNavSettles = false;
  let forceNextUpdate = false;
  const lastHeaderTopValues = new Map<HTMLElement, string>();
  const lastHeaderLeftValues = new Map<HTMLElement, string>();
  const lastHeaderRightValues = new Map<HTMLElement, string>();

  const setCachedHeaderVar = (
    cache: Map<HTMLElement, string>,
    header: HTMLElement,
    name: string,
    value: string,
  ) => {
    if (cache.get(header) === value) return;
    cache.set(header, value);
    header.style.setProperty(name, value);
  };

  const resetHorizontalScroll = () => {
    if (main.scrollLeft !== 0) main.scrollLeft = 0;
    if (document.documentElement.scrollLeft !== 0) document.documentElement.scrollLeft = 0;
    if (document.body.scrollLeft !== 0) document.body.scrollLeft = 0;
  };

  const isAndroidNavBusy = () => (
    document.body.classList.contains('is-android')
    && (
      main.classList.contains('is-page-sliding')
      || main.classList.contains('is-nav-settling')
      || isLiquidNavAnimating()
    )
  );

  const syncScrollState = (fromUserScroll = false) => {
    if (!fromUserScroll && isAndroidNavBusy()) return;
    resetHorizontalScroll();
    const logsPage = document.getElementById('logs');
    const logsActive = Boolean(logsPage?.classList.contains('active'));
    const activeScrollTop = logsActive && logsContainer ? logsContainer.scrollTop : main.scrollTop;
    main.classList.toggle('is-scrolled', activeScrollTop > 4);
  };

  const schedule = (force = false) => {
    if (force) forceNextUpdate = true;
    if (frame === null) frame = requestAnimationFrame(update);
  };

  const deferUpdateUntilSettled = () => {
    if (deferredUntilNavSettles) return;
    deferredUntilNavSettles = true;
    whenLiquidNavSettled(() => {
      deferredUntilNavSettles = false;
      schedule();
    });
  };

  const update = () => {
    frame = null;
    const force = forceNextUpdate;
    forceNextUpdate = false;
    if (!force && isAndroidNavBusy()) {
      deferUpdateUntilSettled();
      return;
    }

    const bounds = main.getBoundingClientRect();
    const clientRight = bounds.left + main.clientWidth;
    const mainStyle = getComputedStyle(main);
    const paddingTop = Number.parseFloat(mainStyle.paddingTop) || 0;
    const paddingLeft = Number.parseFloat(mainStyle.paddingLeft) || 0;
    const paddingRight = Number.parseFloat(mainStyle.paddingRight) || 0;
    const headerTopVal = `${Math.ceil(paddingTop + Math.max(0, bounds.top))}px`;
    const logsPadZero = paddingTop === 0 && (
      Boolean(document.getElementById('logs')?.classList.contains('active'))
      || main.classList.contains('is-overlay-slide')
    );
    const isSliding = main.classList.contains('is-page-sliding');
    syncScrollState(true);
    for (const header of headers) {
      const parentPage = header.parentElement;
      const isLogsHeader = parentPage?.id === 'logs';
      if (logsPadZero && !isLogsHeader) continue;
      setCachedHeaderVar(lastHeaderTopValues, header, '--header-top', headerTopVal);
      if (isSliding || !parentPage?.classList.contains('active')) {
        // Keep exact gutter metrics ready before slide frames finish so header veils never jump.
        const fallbackLeft = `${isLogsHeader ? 0 : Math.max(0, Math.round(paddingLeft))}px`;
        const fallbackRight = `${isLogsHeader ? 0 : Math.max(0, Math.round(paddingRight))}px`;
        setCachedHeaderVar(lastHeaderLeftValues, header, '--header-left', fallbackLeft);
        setCachedHeaderVar(lastHeaderRightValues, header, '--header-right', fallbackRight);
        continue;
      }
      const rect = header.getBoundingClientRect();
      setCachedHeaderVar(lastHeaderLeftValues, header, '--header-left', `${Math.max(0, rect.left - bounds.left)}px`);
      setCachedHeaderVar(lastHeaderRightValues, header, '--header-right', `${Math.max(0, clientRight - rect.right)}px`);
    }
  };

  main.addEventListener('scroll', () => syncScrollState(true), { passive: true });
  logsContainer?.addEventListener('scroll', () => syncScrollState(true), { passive: true });
  window.addEventListener('scroll', resetHorizontalScroll, { passive: true });
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => schedule(false));
    observer.observe(main);
    headers.forEach(header => observer.observe(header));
  }
  window.addEventListener('resize', () => schedule(true), { passive: true });
  window.addEventListener('bjut-safe-area-change', () => schedule(true));
  window.addEventListener('bjut-page-scroll-sync', () => {
    syncScrollState(false);
    schedule(false);
  });
  schedule(true);
}
