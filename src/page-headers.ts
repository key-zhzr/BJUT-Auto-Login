/** Extend sticky header backgrounds to the app top edge and enable
 * translucent opacity gradient veil once page content begins scrolling underneath. */
export function setupPageHeaders() {
  const main = document.getElementById('main-content');
  if (!main) return;
  const headers = Array.from(main.querySelectorAll<HTMLElement>(':scope > .page > .page-header'));
  const logsContainer = document.querySelector<HTMLElement>('#logs .logs-container');
  let frame: number | null = null;
  const lastHeaderTopValues = new Map<HTMLElement, string>();

  const resetHorizontalScroll = () => {
    if (main.scrollLeft !== 0) main.scrollLeft = 0;
    if (document.documentElement.scrollLeft !== 0) document.documentElement.scrollLeft = 0;
    if (document.body.scrollLeft !== 0) document.body.scrollLeft = 0;
  };

  const syncScrollState = () => {
    resetHorizontalScroll();
    const logsPage = document.getElementById('logs');
    const logsActive = Boolean(logsPage?.classList.contains('active'));
    const activeScrollTop = logsActive && logsContainer ? logsContainer.scrollTop : main.scrollTop;
    main.classList.toggle('is-scrolled', activeScrollTop > 4);
  };

  const update = () => {
    frame = null;
    const bounds = main.getBoundingClientRect();
    const clientRight = bounds.left + main.clientWidth;
    const mainStyle = getComputedStyle(main);
    const paddingTop = Number.parseFloat(mainStyle.paddingTop) || 0;
    const paddingLeft = Number.parseFloat(mainStyle.paddingLeft) || 0;
    const paddingRight = Number.parseFloat(mainStyle.paddingRight) || 0;
    const headerTopVal = `${Math.ceil(paddingTop + Math.max(0, bounds.top))}px`;
    const isSliding = main.classList.contains('is-page-sliding');
    syncScrollState();
    for (const header of headers) {
      if (lastHeaderTopValues.get(header) !== headerTopVal) {
        lastHeaderTopValues.set(header, headerTopVal);
        header.style.setProperty('--header-top', headerTopVal);
      }
      const parentPage = header.parentElement;
      const isLogsHeader = parentPage?.id === 'logs';
      if (isSliding || !parentPage?.classList.contains('active')) {
        // Keep exact gutter metrics ready before slide frames finish so header veils never jump.
        header.style.setProperty('--header-left', `${isLogsHeader ? 0 : Math.max(0, Math.round(paddingLeft))}px`);
        header.style.setProperty('--header-right', `${isLogsHeader ? 0 : Math.max(0, Math.round(paddingRight))}px`);
        continue;
      }
      const rect = header.getBoundingClientRect();
      header.style.setProperty('--header-left', `${Math.max(0, rect.left - bounds.left)}px`);
      header.style.setProperty('--header-right', `${Math.max(0, clientRight - rect.right)}px`);
    }
  };

  const schedule = () => { if (frame === null) frame = requestAnimationFrame(update); };
  main.addEventListener('scroll', syncScrollState, { passive: true });
  logsContainer?.addEventListener('scroll', syncScrollState, { passive: true });
  window.addEventListener('scroll', resetHorizontalScroll, { passive: true });
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(schedule);
    observer.observe(main);
    headers.forEach(header => observer.observe(header));
  }
  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('bjut-safe-area-change', schedule);
  window.addEventListener('bjut-page-scroll-sync', () => {
    syncScrollState();
    schedule();
  });
  schedule();
}
