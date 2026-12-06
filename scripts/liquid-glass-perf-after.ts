import { attachPerfHarness, hideRegressionPanel } from './liquid-glass-perf-shared';

export async function bootPerfAfter() {
  const url = new URL(location.href);
  if (!url.searchParams.has('platform')) {
    url.searchParams.set('platform', 'android');
    url.searchParams.set('no-router', '');
    history.replaceState(null, '', url.toString());
  }

  await import('./app-regression.ts');
  hideRegressionPanel();
  attachPerfHarness('after');
}
