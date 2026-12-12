import { setupRouterControl } from './router-control';
import {
  setupDashboardLayout,
  readDashboardLayoutPreference,
  writeDashboardLayoutPreference,
  type DashboardLayoutController,
} from './dashboard-layout';
import { computeTrafficGaugeState, type FlowCardDisplayMode } from './traffic-quota';
import { getTrayPreferences, loadTrayPreferences, setupTrayPreferences } from './tray-preferences';
import { setupOnboarding } from './onboarding';
import { setupDeviceUsage } from './device-usage-view';
import {defaultUsageRetention,usageStorageEstimate,type UsageRetention} from './device-usage-model';
import { setupAdvancedDiagnostics } from './advanced-diagnostics';
import { setupQuickActions } from './quick-actions';
import {
  getBillingSource,
  getRouterBillingBridge,
  onBillingSourceChange,
  setRouterBillingDataListener,
  setRouterBillingProgressListener,
  type BillingSource,
} from './router-billing-bridge';
import type { RouterWorkbench } from './router-workbench';
import { chooseConfigTransfer } from './config-transfer-dialog';
import { setupScrollLayout } from './scroll-layout';
import { setupPageHeaders } from './page-headers';
import { setupBasicModals } from './basic-modals';
import { findTopmostVisibleOverlay, setupPredictiveBack } from './predictive-back';
import { setupPressFeedback } from './press-feedback';
import { setupDisclosureMotion, setVisible, animateResize } from './layout-motion';
import { setupSwitchDrag } from './switch-drag';
import { setupOverscrollBounce } from './overscroll-bounce';

let overscrollBounce: { reset: () => void } = { reset: () => {} };
import { loginBillingWebVpn } from './billing-webvpn';
import { LOG_LEVELS, logLevelAllows, recognizedLogLevel, type LogLevel } from './log-level';
import { setupImageCaptchas } from './image-captcha';
import { NetworkProgressView, type NetworkCheckProgress } from './network-progress-view';
import './virtual-logs.css';
import './context-menu.css';
import { AnimatedVisibility } from './animated-visibility';
import { setupAndroidKeyboard } from './android-keyboard';
import { RechargeHours } from './recharge-hours';
import { renderDiagnosticReportView, formatDiagnosticReport, renderDiagnosticStep } from './diagnostics-view';
import { NetworkExperience } from './network-experience';
import { LoginProgressView } from './login-progress-view';
import { renderNetworkEvents } from './network-events-view';
import { setupKeyboardNavigation } from './keyboard-navigation';
import { isLiquidNavAnimating, setLiquidNavStageHandler, setupLiquidNav, syncLiquidNav, whenLiquidNavSettled } from './liquid-nav';
import {
  Activity, AlertCircle, ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUpCircle, BarChart2, Bell, Check, CheckCircle, ChevronDown, ChevronUp,
  ChevronLeft, ChevronRight, CircleDollarSign, ClipboardCopy, ClipboardPaste, Clock, Copy, CreditCard, Database, Download, Edit2, ExternalLink, Eye, FileText, Filter, GripVertical,
  Fingerprint, History, Home, Info, LayoutDashboard, Loader, LogIn, MessageSquareWarning, Minimize2, Minus, MonitorSmartphone, MoreVertical, Palette, Pause, Pencil, Play, Plus, Power, Route, Router, Smartphone,
  QrCode, ReceiptText, RefreshCw, RotateCcw, Scissors, Search, Settings, ShieldAlert, ShieldCheck, SlidersHorizontal, Square, Trash2, User, UserSearch, Users, Wifi,
  WalletCards, WifiOff, X,
} from 'lucide';
import { refreshAllThemeIcons, renderThemeIcons } from './winui-icons';
import {
  setupHeaderOverflowMenus,
  setOverflowTriggerActiveDot,
  type HeaderOverflowMenusController,
} from './header-overflow-menu';
import { parseRouterLogLines, VirtualLogsController, type VirtualLogsStateSummary } from './virtual-logs';
import { setupNativeShellGuard } from './native-shell-guard';
import { setupDesktopContextMenu } from './context-menu';
import { syncWinuiFluentTokens } from './winui-fluent-tokens';
import { syncWindowsBackdrop } from './windows-backdrop';
import Sortable from 'sortablejs';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { openUrl } from '@tauri-apps/plugin-opener';
import {
  credentialSnapshotFingerprint, hasLegacyCredentialConflict, LEGACY_ACCOUNTS_KEY,
  LEGACY_MIGRATION_PENDING_KEY, mergeLegacyAccounts, readLegacyAccounts,
} from './account-migration';
import { missingImportedCredentialUsers } from './config-backup';
import { scanConfigQr, showConfigQr } from './config-qr-view';
import { decryptExport } from './config-crypto';
import { CustomSelect } from './custom-select';
import { AccountDiscovery } from './account-discovery';
import {
  applyAppearance, normalizeAccentColor, normalizeAppearanceColorMode, normalizeAppTheme,
  observeSystemColorScheme,
} from './appearance';
import { IS_ANDROID, IS_WINDOWS, readTextFromClipboard, writeTextToClipboard } from './platform';
import { requestNetworkTrustApproval, showNetworkTrustListModal } from './network-trust';
import { applyConfiguredUiText, formatDashboardTimestamp, formatLocalDateTime, UI_TEXT } from './ui-text';
import { SETTINGS_COPY } from './ui-copy/settings';
import { formatBuildTimestamp, formatBytes, isBuildTimestamp, renderReleaseNotes, selectUpdateAsset } from './update-utils';
import {
  isUpdateCheckCancelledError,
  loadGitHubReleases,
  findReinstallPackage,
  selectCompatibleUpdate,
  selectOfficialUpdate,
  UpdateCheckCancelledError,
} from './update-source';
import {
  buildWechatPaymentRelayUrl,
  createWechatPaymentRelaySession,
  isTrustedWechatLaunchUrl,
  type WechatRelaySession,
} from './wechat-payment';
import type {
  AccountView, ActiveAlipayPayment, ActiveWechatPayment, AlipayRechargePreview,
  AlipayRechargeResult, AppLogEntry, BackendConfig, BillingActionRequest,
  BillingActionResult, BillingCenterData, BillingCenterModuleUpdate, BillingPasswordPolicy, BillingQuestionAnswer,
  BillingLoginRecord, BillingOnlineSession, BillingOverview, BillingPackageOption,
  BillingRecordKind, BillingRecordQuery, BillingRecordQueryState, BillingRecordResult,
  BillingServiceState, BillingTable, ConfigBackupExport, ConfigBackupImport, CountdownPayload, CredentialStorageHealth,
  DiagnosticProgress, DiagnosticReport, DiagnosticStep, DiscoveredCampusAccount, GitHubRelease, GitHubReleaseAsset,
  NetworkStatePayload, NetworkEvent, AdapterInventory, DualStackReport, LoginProgress, NetworkSchedule,
  OfficialUpdateManifest,
  NetworkProfile, RechargeBalanceSnapshot, RechargePreview, RechargeResult,
  RecoverableRecharge, UpdateProgress, UpdateTarget, UserInfo, WechatPaymentStatus,
  WechatRechargePreview, WechatRechargeResult, AccountHealth,
} from './models';

const networkProgressView = new NetworkProgressView();
const rechargeHours = new RechargeHours(() => invoke('get_network_time'));

const icons = {
  Activity, AlertCircle, ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUpCircle, BarChart2, Bell, Check, CheckCircle, ChevronDown, ChevronUp,
  ChevronLeft, ChevronRight, CircleDollarSign, ClipboardCopy, ClipboardPaste, Clock, Copy, CreditCard, Database, Download, Edit2, ExternalLink, Eye, FileText, Filter, GripVertical,
  Fingerprint, History, Home, Info, LayoutDashboard, Loader, LogIn, MessageSquareWarning, Minimize2, Minus, MonitorSmartphone, MoreVertical, Palette, Pause, Pencil, Play, Plus, Power, Route, Router, Smartphone,
  QrCode, ReceiptText, RefreshCw, RotateCcw, Scissors, Search, Settings, ShieldAlert, ShieldCheck, SlidersHorizontal, Square, Trash2, User, UserSearch, Users, Wifi,
  WalletCards, WifiOff, X,
};

function renderIcons(root: ParentNode = document) {
  renderThemeIcons(root as Element | Document | DocumentFragment, icons);
}

let lastWinuiEngineActive: boolean | null = null;
let lastWinuiBackdropKey = '';
let windowsBackdropReady: Promise<unknown> = Promise.resolve();

function syncWinuiThemeRuntime(): void {
  const root = document.documentElement;
  const theme = normalizeAppTheme(root.dataset.theme);
  const accent = normalizeAccentColor(root.dataset.accent);
  const colorScheme = root.dataset.colorScheme === 'dark' ? 'dark' : 'light';

  syncWinuiFluentTokens(theme, accent, colorScheme, root);

  const backdropKey = `${theme}:${colorScheme}`;
  if (backdropKey !== lastWinuiBackdropKey) {
    lastWinuiBackdropKey = backdropKey;
    windowsBackdropReady = syncWindowsBackdrop(theme, colorScheme);
    if (IS_ANDROID) {
      const barBgHex = theme === 'winui'
        ? (colorScheme === 'dark' ? '#000000' : '#f3f3f3')
        : (colorScheme === 'dark' ? '#0f172a' : '#eef2f7');
      window.AndroidBridge?.setSystemBarsStyle?.(colorScheme === 'dark', barBgHex);
    }
  }

  const nextWinuiIcons = theme === 'winui';
  if (lastWinuiEngineActive !== nextWinuiIcons) {
    lastWinuiEngineActive = nextWinuiIcons;
    refreshAllThemeIcons(icons);
    syncLiquidNav({ animate: false });
  }
}

applyAppearance(
  normalizeAppTheme(localStorage.getItem('bjut_theme')),
  normalizeAccentColor(localStorage.getItem('bjut_accent_color')),
  normalizeAppearanceColorMode(localStorage.getItem('bjut_color_mode')),
);
syncWinuiThemeRuntime();

if (typeof MutationObserver !== 'undefined') {
  new MutationObserver(() => {
    syncWinuiThemeRuntime();
  }).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme', 'data-color-scheme', 'data-accent'],
  });
}

observeSystemColorScheme(() => {
  if (normalizeAppearanceColorMode(localStorage.getItem('bjut_color_mode')) !== 'system') return;
  applyAppearance(
    normalizeAppTheme(localStorage.getItem('bjut_theme')),
    normalizeAccentColor(localStorage.getItem('bjut_accent_color')),
    'system',
  );
  syncWinuiThemeRuntime();
});

document.documentElement.classList.toggle('is-android', IS_ANDROID);
if (IS_ANDROID) {
  document.body.classList.add('is-android');
  setupAndroidKeyboard();
} else {
  document.body.classList.add('is-desktop');
}

let loadingMaskTimer: number | null = null;
let appLaunchRevealed = false;
let appWindowRevealed = false;

async function initializeMacosDockPolicy(): Promise<void> {
  if (!window.__TAURI__ || !navigator.userAgent.includes('Mac OS X')) return;
  try {
    const backendPreference = await invoke<boolean | null>('get_macos_dock_visible');
    const localPreference = localStorage.getItem('bjut_macos_dock') !== 'false';
    if (backendPreference === null) {
      await invoke<void>('set_dock_visible', { visible: localPreference });
      return;
    }
    localStorage.setItem('bjut_macos_dock', String(backendPreference));
  } catch (error) {
    console.error('Failed to initialize macOS dock policy:', error);
  }
}

const macosDockPolicyReady = initializeMacosDockPolicy();

const warmedPageIds = new Set<string>(['dashboard']);
let androidPrewarmTimer: number | null = null;
let androidSubpagePrewarmed = false;

function scheduleAndroidPagePrewarm() {
  if (!IS_ANDROID || window.innerWidth > 768 || androidPrewarmTimer !== null) return;
  const queue = ['accounts', 'diagnostics', 'settings', 'logs'].filter(id => !warmedPageIds.has(id));
  if (!queue.length && androidSubpagePrewarmed) return;
  const logsLoadPromise = queue.includes('logs') ? virtualLogs.prewarm().catch(() => {}) : Promise.resolve();
  const waitRafs = (count: number, cb: () => void) => {
    if (count <= 0) {
      cb();
      return;
    }
    window.requestAnimationFrame(() => waitRafs(count - 1, cb));
  };
  const step = async () => {
    androidPrewarmTimer = null;
    const mainEl = document.getElementById('main-content');
    if (!mainEl || document.hidden) return;
    if (mainEl.classList.contains('is-page-sliding') || isLiquidNavAnimating()) {
      androidPrewarmTimer = window.setTimeout(() => { void step(); }, 90);
      return;
    }
    const nextId = queue.shift();
    if (nextId) {
      const el = document.getElementById(nextId);
      if (el && !el.classList.contains('active') && !warmedPageIds.has(nextId)) {
        if (nextId === 'logs') {
          await logsLoadPromise;
          const curMain = document.getElementById('main-content');
          if (!curMain || document.hidden || el.classList.contains('active') || warmedPageIds.has('logs')) return;
          if (curMain.classList.contains('is-page-sliding') || isLiquidNavAnimating()) {
            queue.unshift('logs');
            androidPrewarmTimer = window.setTimeout(() => { void step(); }, 90);
            return;
          }
        }
        warmedPageIds.add(nextId);
        el.classList.add('page-prewarm');
        if (nextId === 'logs') {
          await virtualLogs.prewarm({ mountRows: true });
        }
        void el.offsetHeight;
        waitRafs(3, () => {
          el.classList.remove('page-prewarm');
          if (queue.length || !androidSubpagePrewarmed) {
            androidPrewarmTimer = window.setTimeout(() => { void step(); }, 16);
          }
        });
        return;
      }
      if (queue.length || !androidSubpagePrewarmed) {
        androidPrewarmTimer = window.setTimeout(() => { void step(); }, 16);
      }
      return;
    }
    if (!androidSubpagePrewarmed) {
      androidSubpagePrewarmed = true;
      const settingsEl = document.getElementById('settings');
      if (settingsEl && !settingsEl.classList.contains('active')) {
        const hiddenSubs = Array.from(settingsEl.querySelectorAll<HTMLElement>('.settings-subpage[data-settings-subpage][hidden]'));
        if (hiddenSubs.length) {
          settingsEl.classList.add('page-prewarm');
          hiddenSubs.forEach(panel => { panel.hidden = false; });
          void settingsEl.offsetHeight;
          // Restore before yielding so a new selection owns the active subpage's visibility.
          hiddenSubs.forEach(panel => { panel.hidden = true; });
          settingsEl.classList.remove('page-prewarm');
        }
      }
    }
  };
  androidPrewarmTimer = window.setTimeout(() => { void step(); }, 24);
}

function setLoadingMaskVisible(visible: boolean, text = '正在启动 BJUT-AL…') {
  const mask = document.getElementById('app-loading-mask');
  const label = document.getElementById('app-loading-text');
  if (!mask) return;
  if (label) label.textContent = text;
  mask.classList.toggle('is-visible', visible);
  mask.setAttribute('aria-hidden', visible ? 'false' : 'true');
  if (!visible) {
    window.requestAnimationFrame(() => {
      syncLiquidNav({ animate: false });
      const mainEl = document.getElementById('main-content');
      if (mainEl) measureNormalMainBox(mainEl);
    });
    scheduleAndroidPagePrewarm();
  }
}

const RESUME_MASK_MIN_HIDDEN_MS = 5000;
const RESUME_MASK_COOLDOWN_MS = 15000;
let resumeHiddenAt = document.hidden ? Date.now() : 0;
let lastResumeMaskAt = 0;

function showResumeMask(hiddenFor?: number) {
  if (!appLaunchRevealed) return;
  const now = Date.now();
  const elapsed = typeof hiddenFor === 'number' && Number.isFinite(hiddenFor)
    ? Math.max(0, hiddenFor)
    : resumeHiddenAt ? now - resumeHiddenAt : 0;
  // Brief app switches do not need a full repaint cover. Keeping the mask for
  // real background returns only also keeps focus changes from flashing it.
  if (elapsed < RESUME_MASK_MIN_HIDDEN_MS) return;
  if (lastResumeMaskAt && now - lastResumeMaskAt < RESUME_MASK_COOLDOWN_MS) return;
  lastResumeMaskAt = now;
  if (loadingMaskTimer !== null) window.clearTimeout(loadingMaskTimer);
  setLoadingMaskVisible(true, '正在恢复应用…');
  loadingMaskTimer = window.setTimeout(() => {
    setLoadingMaskVisible(false);
    loadingMaskTimer = null;
  }, 260);
}

function maskSensitivePasswordInput(input: HTMLInputElement) {
  input.type = 'password';
  if (!input.id) return;
  const button = document.querySelector<HTMLButtonElement>(
    `.toggle-password[data-target="${CSS.escape(input.id)}"]`,
  );
  if (!button) return;
  button.classList.add('hide-password');
  button.setAttribute('aria-pressed', 'false');
  const label = input.placeholder?.includes('当前') ? '当前密码'
    : input.placeholder?.includes('确认') ? '确认密码'
      : input.placeholder?.includes('新') ? '新密码'
        : '密码';
  button.setAttribute('aria-label', `显示${label}`);
  button.title = `显示${label}`;
}

function resetSensitivePasswordInput(input: HTMLInputElement) {
  input.value = '';
  maskSensitivePasswordInput(input);
}

function concealTransientWebviewPasswords() {
  document.querySelectorAll<HTMLElement>('.password-text').forEach(element => {
    if (element.textContent !== '*************') element.textContent = '*************';
  });
  document.querySelectorAll('.action-toggle-password').forEach(button => button.classList.add('hide-password'));
  document.querySelectorAll<HTMLInputElement>('[data-sensitive-password]')
    .forEach(maskSensitivePasswordInput);
}

async function revealAppWindow() {
  if (appWindowRevealed) return;
  await Promise.all([macosDockPolicyReady, windowsBackdropReady]);
  if (window.__TAURI__) {
    try {
      await invoke('frontend_ready');
    } catch (error) {
      // The native setup must restore bounds before showing the window. A raw
      // show() fallback can race that setup and expose the default position.
      console.error('Window reveal is waiting for native setup:', error);
      await new Promise(resolve => window.setTimeout(resolve, 100));
      await invoke('frontend_ready');
    }
  }
  appWindowRevealed = true;
}

async function finishAppLaunch() {
  if (appLaunchRevealed) return;
  await revealAppWindow();
  appLaunchRevealed = true;
  setLoadingMaskVisible(false);
}

window.__showResumeMask = showResumeMask;
let documentWasHidden = document.hidden;
const updateWindowAppearanceState = () => {
  document.body.classList.toggle(
    'window-inactive',
    IS_ANDROID ? document.hidden : (document.hidden || !document.hasFocus()),
  );
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    resumeHiddenAt = Date.now();
    concealTransientWebviewPasswords();
  }
  if (documentWasHidden && !document.hidden) {
    showResumeMask(resumeHiddenAt ? Date.now() - resumeHiddenAt : 0);
    resumeHiddenAt = 0;
    scheduleAlipayAutomaticCompletionCheck();
    scheduleWechatAutomaticCompletionCheck();
    void updateUserInfo(true);
  }
  documentWasHidden = document.hidden;
  updateWindowAppearanceState();
});
window.addEventListener('focus', updateWindowAppearanceState);
window.addEventListener('blur', updateWindowAppearanceState);
updateWindowAppearanceState();

if (navigator.userAgent.includes('Mac OS X')) {
  document.body.classList.add('is-macos');
  
  // macOS WebLock workaround: hold a persistent shared WebLock to prevent WKWebView process suspension
  if (navigator.locks && navigator.locks.request) {
    navigator.locks.request('prevent-app-nap-lock', { mode: 'shared' }, () => {
      return new Promise(() => {
        // Never resolve, holding the lock permanently in the background
      });
    }).catch(() => {});
  }
}
const syncMacosOnlyVisibility = () => {
  const isMacos = document.body.classList.contains('is-macos');
  document.querySelectorAll<HTMLElement>('.macos-only').forEach((el) => {
    el.hidden = !isMacos;
  });
};
syncMacosOnlyVisibility();

const syncWindowMaximizeGlyph = async () => {
  if (!window.__TAURI__) return;
  try {
    const maximized = await getCurrentWindow().isMaximized();
    document.body.classList.toggle('is-window-maximized', maximized);
  } catch {
    document.body.classList.remove('is-window-maximized');
  }
};
document.getElementById('titlebar-minimize')?.addEventListener('click', () => {
  try { getCurrentWindow().minimize(); } catch(err) {}
});
document.getElementById('titlebar-maximize')?.addEventListener('click', async () => {
  try {
    await getCurrentWindow().toggleMaximize();
    await syncWindowMaximizeGlyph();
  } catch(err) {}
});
window.addEventListener('resize', () => {
  void syncWindowMaximizeGlyph();
  invalidateMainBoxAndStage();
}, { passive: true });
window.addEventListener('bjut-safe-area-change', () => {
  invalidateMainBoxAndStage();
}, { passive: true });
void syncWindowMaximizeGlyph();
document.getElementById('titlebar-close')?.addEventListener('click', () => {
  try { getCurrentWindow().close(); } catch(err) {}
});


// Passwords are normally absent from this cache. A password may enter a form
// for a single edit/display operation and is erased immediately afterwards.
let accountsCache: AccountView[] = [];
const passwordRevealTimers = new WeakMap<HTMLElement, number>();
let whitelistCache: string[] = [];
let blacklistCache: string[] = [];
let vpnMaximumUntil = 0;
let vpnMaximumRollbackTimer: number | null = null;
let configSyncQueue: Promise<void> = Promise.resolve();
let missingPasswordWarningShown = false;
let persistedConfigurationReady = !window.__TAURI__;
function warnAboutMissingPasswords(storageStatus = 'missing') {
  const missingPasswordUsers = accountsCache
    .filter(account => !account.hasPassword && !account.pass)
    .map(account => account.user);
  if (missingPasswordUsers.length === 0 || missingPasswordWarningShown) return;

  missingPasswordWarningShown = true;
  const storageUnavailable = storageStatus === 'error';
  log(
    '配置',
    storageUnavailable
      ? `安全存储暂时不可读，以下账号的密码未载入: ${missingPasswordUsers.join(', ')}`
      : `以下账号缺少可恢复的密码: ${missingPasswordUsers.join(', ')}`,
    'error',
  );
  window.setTimeout(() => {
    void customAlert(
      storageUnavailable
        ? `安全凭据存储暂时不可读，因此以下账号的密码没有载入：\n${missingPasswordUsers.join('\n')}\n\n应用已阻止空密码覆盖原数据。请检查应用数据目录权限或重启应用后重试；若仍无法恢复，再重新输入密码。`
        : `以下账号的旧密码副本已经不存在，无法自动恢复：\n${missingPasswordUsers.join('\n')}\n\n请逐个编辑账号并重新输入密码。`,
      storageUnavailable ? '暂时无法读取密码' : '需要重新输入密码',
    );
  }, 300);
}

function getAccounts(): AccountView[] {
  return accountsCache;
}
async function saveAccounts(accs: AccountView[]): Promise<void> {
  accountsCache = accs;
  try {
    await syncConfigToRust();
    await refreshCredentialStorageHealth();
  } finally {
    accs.forEach(account => {
      account.pass = '';
    });
  }
}

function saveAccountsInBackground(accs: AccountView[]) {
  void saveAccounts(accs).catch(async error => {
    console.error('Failed to persist accounts:', error);
    await loadConfigFromRust();
    renderAccounts();
    await customAlert(`账号保存失败，已恢复上次保存的内容：${String(error)}`);
  });
}

function clearDiscoveredAccount() {
  const previous = discoveredCampusAccount;
  discoveredCampusAccount = null;
  syncDiscoveredAccountCard(false);
  if (previous?.token) {
    void invoke('reject_discovered_campus_account', { token: previous.token }).catch(() => undefined);
  }
}

function scheduleCurrentCampusAccountDiscovery() {
  if (!window.__TAURI__ || !persistedConfigurationReady || document.hidden
    || currentNetworkState !== NetworkState.Online || campusAccountDiscoveryPromise || userInfoLoading) return;
  const { revision, account } = discovery;
  if (account && accountsCache.some(saved => saved.user === account)) return;
  if (!discovery.begin(Date.now())) return;
  campusAccountDiscoveryPromise = discoverAndOfferCurrentCampusAccount(revision, account)
    .catch(error => {
      // A malformed or mismatched dashboard must not trigger another SSO
      // session on the next timer. Never mark a newer link as finished.
      if (revision === discovery.revision) discovery.complete();
      console.debug('Current campus account discovery skipped:', error);
    })
    .finally(() => {
      campusAccountDiscoveryPromise = null;
      if (revision !== discovery.revision) scheduleCurrentCampusAccountDiscovery();
    });
}

let discoveredCampusAccount: DiscoveredCampusAccount | null = null;

function syncDiscoveredAccountCard(autoAnchor = true) {
  const card = document.getElementById('discovered-account-card')!;
  const description = document.getElementById('discovered-account-description')!;
  const acceptButton = document.getElementById('btn-discovered-account-accept') as HTMLButtonElement;
  const candidate = discoveredCampusAccount;
  const alreadyKnown = candidate
    ? accountsCache.some(account => account.user === candidate.user)
    : true;
  if (!candidate?.user || alreadyKnown) {
    setVisible(card, false, { autoAnchor });
    if (alreadyKnown) discoveredCampusAccount = null;
    return;
  }
  document.getElementById('discovered-account-title')!.textContent = UI_TEXT.accountDiscovery.title;
  description.textContent = candidate.passwordRequired
    ? UI_TEXT.accountDiscovery.passwordDescription(candidate.user)
    : UI_TEXT.accountDiscovery.importDescription(candidate.user);
  acceptButton.textContent = candidate.passwordRequired
    ? UI_TEXT.accountDiscovery.passwordAction
    : UI_TEXT.accountDiscovery.importAction;
  document.getElementById('btn-discovered-account-dismiss')!.textContent =
    UI_TEXT.accountDiscovery.dismissAction;
  setVisible(card, true, { autoAnchor });
  renderIcons(card);
}

async function discoverAndOfferCurrentCampusAccount(revision: number, account: string) {
  const candidate = await invoke<DiscoveredCampusAccount | null>('discover_current_campus_account', {
    expectedAccount: account || null,
  });
  if (!candidate?.user) return;
  if (revision !== discovery.revision || (account && candidate.user !== account)) {
    if (revision === discovery.revision) discovery.complete();
    if (candidate.token) await invoke('reject_discovered_campus_account', { token: candidate.token }).catch(() => undefined);
    return;
  }
  discovery.complete(candidate.user);
  const existingIndex = accountsCache.findIndex(account => account.user === candidate.user);
  localStorage.removeItem(FIRST_LAUNCH_ACCOUNT_DISCOVERY_KEY);
  if (existingIndex >= 0) {
    if (candidate.token) {
      await invoke('reject_discovered_campus_account', { token: candidate.token })
        .catch(() => undefined);
    }
    discoveredCampusAccount = null;
    syncDiscoveredAccountCard();
    return;
  }
  if (sessionStorage.getItem(DISMISSED_DISCOVERED_ACCOUNT_KEY) === candidate.user) {
    if (candidate.token) {
      await invoke('reject_discovered_campus_account', { token: candidate.token })
        .catch(() => undefined);
    }
    discoveredCampusAccount = null;
    syncDiscoveredAccountCard();
    return;
  }
  discoveredCampusAccount = candidate;
  syncDiscoveredAccountCard();
}

async function acceptDiscoveredCampusAccount() {
  const candidate = discoveredCampusAccount;
  if (!candidate) return;
  const acceptButton = document.getElementById('btn-discovered-account-accept') as HTMLButtonElement;
  const description = document.getElementById('discovered-account-description')!;
  if (candidate.passwordRequired) {
    addAccountForm.reset();
    (document.getElementById('acc-username') as HTMLInputElement).value = candidate.user;
    resetSensitivePasswordInput(addAccPassword);
    addAccPassword.placeholder = '请输入该账号的密码';
    addModal.classList.remove('hidden');
    log('账号管理', `已识别账号 ${candidate.user}，等待用户自行补录密码`, 'info');
    return;
  }
  if (!candidate.token) {
    description.textContent = '账号发现凭据已经失效，请等待下次联网后重新识别。';
    acceptButton.disabled = true;
    return;
  }
  acceptButton.disabled = true;
  description.textContent = '正在写入安全凭据存储…';
  try {
    await invoke<void>('accept_discovered_campus_account', {
      user: candidate.user,
      token: candidate.token,
    });
    discoveredCampusAccount = null;
    sessionStorage.removeItem(DISMISSED_DISCOVERED_ACCOUNT_KEY);
    await loadConfigFromRust();
    renderAccounts();
    log('账号管理', `账号 ${candidate.user} 已保存到安全凭据存储`, 'success');
  } catch (error) {
    if (discoveredCampusAccount === candidate && String(error).includes('已失效')) {
      discoveredCampusAccount = { user: candidate.user, passwordRequired: true };
      syncDiscoveredAccountCard(false);
    } else {
      description.textContent = '账号保存失败，' + String(error);
    }
    acceptButton.disabled = false;
  }
}

async function dismissDiscoveredCampusAccount() {
  const candidate = discoveredCampusAccount;
  if (!candidate) return;
  sessionStorage.setItem(DISMISSED_DISCOVERED_ACCOUNT_KEY, candidate.user);
  if (candidate.token) {
    await invoke('reject_discovered_campus_account', { token: candidate.token })
      .catch(() => undefined);
  }
  discoveredCampusAccount = null;
  syncDiscoveredAccountCard(false);
}

interface PermissionHealthItem {
  id: string;
  label: string;
  granted: boolean;
  required: boolean;
  detail?: string;
}

let updateDownloadPaused = false;
let updateDownloadInProgress = false;
let hasCheckedUpdatesThisSession = false;
let autoUpdateCheckScheduled = false;

interface DiscoveredUpdateInfo {
  release: GitHubRelease;
  target: UpdateTarget;
  asset: GitHubReleaseAsset;
  update: { sameVersion: boolean; buildTimestamp?: number };
  installAvailable: boolean;
  signedManifest?: GitHubReleaseAsset;
}

let pendingDiscoveredUpdate: DiscoveredUpdateInfo | null = null;
let dismissedUpdateBannerKey = '';
let activeUpdateQueryController: { abort: () => void } | null = null;

function normalizeUpdateCheckInterval(value: unknown): 'startup' | 'daily' | 'weekly' {
  return value === 'startup' || value === 'weekly' ? value : 'daily';
}

function setUpdateQueryProgressVisible(visible: boolean, statusText = '正在连接 GitHub 查询更新…') {
  const row = document.getElementById('update-check-progress-row');
  const statusEl = document.getElementById('update-check-status-text');
  if (statusEl) statusEl.textContent = statusText;
  if (row) row.hidden = !visible;
}

function renderDiscoveredUpdateBanner() {
  const banner = document.getElementById('update-available-banner');
  const bannerTitle = document.getElementById('update-available-title');
  const bannerText = document.getElementById('update-available-text');
  const notice = document.getElementById('about-update-notice');
  const noticeText = document.getElementById('about-update-notice-text');
  if (!pendingDiscoveredUpdate) {
    if (banner) banner.hidden = true;
    if (notice) notice.hidden = true;
    syncSettingsOverviewSummaries();
    return;
  }
  const { release, asset, update } = pendingDiscoveredUpdate;
  const key = `${release.tag_name}:${update.buildTimestamp ?? ''}`;
  const kindLabel = update.sameVersion ? '同版本新构建' : '新版本';
  const summary = `发现${kindLabel} ${release.tag_name}（${asset.name}）`;
  if (bannerTitle) bannerTitle.textContent = `发现${kindLabel} ${release.tag_name}`;
  if (bannerText) bannerText.textContent = `可更新至 ${release.tag_name}，安装包 ${asset.name}`;
  if (banner) banner.hidden = dismissedUpdateBannerKey === key;
  if (noticeText) noticeText.textContent = summary;
  if (notice) notice.hidden = false;
  syncSettingsOverviewSummaries();
}

async function runCancellableUpdateQuery<T>(
  statusText: string,
  task: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  if (activeUpdateQueryController) {
    activeUpdateQueryController.abort();
  }
  const controller = new AbortController();
  let abortedByUser = false;
  const active = {
    abort: () => {
      if (abortedByUser) return;
      abortedByUser = true;
      setUpdateQueryProgressVisible(true, '正在取消查询…');
      controller.abort(new UpdateCheckCancelledError());
      if (window.__TAURI__) {
        void invoke('cancel_update_check').catch(() => {});
      }
    },
  };
  activeUpdateQueryController = active;
  setUpdateQueryProgressVisible(true, statusText);
  try {
    if (window.__TAURI__) {
      await invoke('begin_update_check');
    }
    if (abortedByUser || controller.signal.aborted) {
      throw new UpdateCheckCancelledError();
    }
    return await task(controller.signal);
  } catch (error) {
    if (abortedByUser || controller.signal.aborted || isUpdateCheckCancelledError(error)) {
      throw new UpdateCheckCancelledError();
    }
    throw error;
  } finally {
    if (activeUpdateQueryController === active) {
      activeUpdateQueryController = null;
      setUpdateQueryProgressVisible(false);
    }
  }
}

async function queryLatestCandidateForChannel(
  channel: string,
  signal?: AbortSignal,
  onFallbackLog?: (message: string) => void,
): Promise<DiscoveredUpdateInfo | { target: UpdateTarget; candidate: null }> {
  const started = performance.now();
  const target = await invoke<UpdateTarget>('get_update_target');
  if (signal?.aborted) throw new UpdateCheckCancelledError();
  const readManifest = (url: string) => {
    if (signal?.aborted) return Promise.reject(new UpdateCheckCancelledError());
    return invoke<OfficialUpdateManifest>('fetch_official_update_manifest', { url });
  };
  const includePrereleases = channel !== 'release';
  let candidate;
  let via = '发布页';
  try {
    const tags = await invoke<string[]>('fetch_official_release_tags').catch(error => {
      if (signal?.aborted || isUpdateCheckCancelledError(error)) throw new UpdateCheckCancelledError();
      if (includePrereleases) throw error;
      return [];
    });
    if (signal?.aborted) throw new UpdateCheckCancelledError();
    if (!tags.length) {
      if (includePrereleases) throw new Error('GitHub 发布页与订阅均未提供预览标签');
      via = 'Latest';
    }
    candidate = await selectOfficialUpdate(tags, target, includePrereleases, readManifest, signal);
  } catch (webError) {
    if (signal?.aborted || isUpdateCheckCancelledError(webError)) throw new UpdateCheckCancelledError();
    // Try the API only if the release page, feed or required manifests failed.
    try {
      const loaded = await loadGitHubReleases(20, { signal, timeoutMs: 6000 });
      if (loaded.warning) onFallbackLog?.(loaded.warning);
      via = loaded.source === 'api' ? 'API 备用' : '发布缓存';
      candidate = await selectCompatibleUpdate(loaded.releases, target, includePrereleases, readManifest, signal);
      if (!candidate && !loaded.releases.some(release => !release.draft && !release.prerelease && selectUpdateAsset(release.assets, target))) {
        via = 'Latest';
        candidate = await selectOfficialUpdate([], target, false, readManifest, signal);
      }
    } catch (apiError) {
      if (signal?.aborted || isUpdateCheckCancelledError(apiError)) throw new UpdateCheckCancelledError();
      if (includePrereleases || via === 'Latest') throw webError;
      via = 'Latest';
      candidate = await selectOfficialUpdate([], target, false, readManifest, signal);
    }
  }
  if (signal) {
    const result = candidate ? candidate.release.tag_name : '无新构建';
    log('更新', [result, includePrereleases ? '含预览' : '正式版', via,
      target.platform + '/' + target.arch, Math.round(performance.now() - started) + ' ms'].join(' · '),
      candidate ? 'success' : 'info');
  }
  if (!candidate) {
    return { target, candidate: null };
  }
  const { release, asset, update } = candidate;
  const signedManifest = release.assets.find(item => item.name === 'latest.json');
  const installAvailable = target.platform === 'android'
    || (target.platform !== 'ios' && Boolean(signedManifest));
  return { release, target, asset, update, installAvailable, signedManifest };
}

async function openDiscoveredUpdateDialog(discovered: DiscoveredUpdateInfo): Promise<void> {
  const { release, target, asset, update, installAvailable, signedManifest } = discovered;
  if (target.platform !== 'android' && !signedManifest) {
    log('系统', `版本 ${release.tag_name} 缺少 Tauri 签名更新清单`, 'error');
  }
  const choice = await showUpdateDialog(release, target, asset, { installAvailable, ...update });
  if (!choice) return;
  if (choice === 'browser') {
    await openUrl(asset.browser_download_url);
    log('系统', `已在浏览器打开更新包：${asset.name}`, 'success');
    return;
  }
  try {
    await invoke('download_and_install_update', {
      url: target.platform === 'android'
        ? asset.browser_download_url
        : signedManifest!.browser_download_url,
      fileName: asset.name,
    });
    const progressText = document.getElementById('update-progress-text');
    if (progressText) progressText.textContent = '系统安装程序已启动，请按系统提示完成安装。';
    log('系统', `更新包 ${asset.name} 已下载，系统安装程序已启动`, 'success');
    pendingDiscoveredUpdate = null;
    renderDiscoveredUpdateBanner();
    window.setTimeout(() => document.getElementById('update-modal')?.classList.add('hidden'), 2500);
  } catch (error) {
    updateDownloadInProgress = false;
    updateDownloadPaused = false;
    setUpdateDownloadControls(false);
    document.getElementById('update-modal')?.classList.add('hidden');
    throw error;
  }
}

async function runAutoUpdateCheck(): Promise<void> {
  if (!window.__TAURI__ || hasCheckedUpdatesThisSession || activeUpdateQueryController || updateDownloadInProgress) {
    return;
  }
  if (localStorage.getItem('bjut_auto_check_updates') === 'false') return;
  const interval = normalizeUpdateCheckInterval(localStorage.getItem('bjut_update_check_interval'));
  const lastCheckedSec = Number(localStorage.getItem('bjut_last_update_check_at') || '0') || 0;
  const nowSec = Math.floor(Date.now() / 1000);
  const minElapsedSec = interval === 'startup' ? 0 : interval === 'weekly' ? 7 * 86400 : 86400;
  if (minElapsedSec > 0 && lastCheckedSec > 0 && nowSec - lastCheckedSec < minElapsedSec) {
    return;
  }
  hasCheckedUpdatesThisSession = true;
  const channel = localStorage.getItem('bjut_update_channel') === 'prerelease' ? 'prerelease' : 'release';
  try {
    const result = await queryLatestCandidateForChannel(channel);
    localStorage.setItem('bjut_last_update_check_at', String(Math.floor(Date.now() / 1000)));
    void syncConfigToRust().catch(() => {});
    if ('candidate' in result && result.candidate === null) {
      pendingDiscoveredUpdate = null;
      renderDiscoveredUpdateBanner();
      return;
    }
    const discovered = result as DiscoveredUpdateInfo;
    pendingDiscoveredUpdate = discovered;
    renderDiscoveredUpdateBanner();
    log('系统', `自动检查发现${discovered.update.sameVersion ? '同版本新构建' : '新版本'} ${discovered.release.tag_name}`, 'success');
  } catch (error) {
    if (!isUpdateCheckCancelledError(error)) {
      console.debug('Auto update check skipped/failed:', error);
    }
  }
}

function scheduleAutoUpdateCheck() {
  if (autoUpdateCheckScheduled || !window.__TAURI__) return;
  autoUpdateCheckScheduled = true;
  window.setTimeout(() => {
    void runAutoUpdateCheck();
  }, 3500);
}

function restoreUpdateEntryButtons() {
  const check = document.getElementById('btn-check-update') as HTMLButtonElement | null;
  const redownload = document.getElementById('btn-redownload-package') as HTMLButtonElement | null;
  if (check) {
    check.disabled = false;
    const label = check.querySelector('span');
    if (label) label.textContent = '检查更新';
  }
  if (redownload) {
    redownload.disabled = false;
    const label = redownload.querySelector('span');
    if (label) label.textContent = '重新下载完整包';
  }
}

function revealActiveUpdateDownload(): boolean {
  if (!updateDownloadInProgress) return false;
  const modal = document.getElementById('update-modal');
  const actions = document.getElementById('update-modal-actions');
  const progress = document.getElementById('update-progress-wrap');
  if (!modal || !actions || !progress) return false;
  actions.hidden = true;
  progress.classList.remove('hidden');
  modal.classList.remove('hidden');
  setUpdateDownloadControls(true);
  renderIcons(document.getElementById('update-download-controls')!);
  return true;
}

function setUpdateDownloadControls(visible: boolean) {
  const controls = document.getElementById('update-download-controls');
  const pause = document.getElementById('btn-update-pause') as HTMLButtonElement | null;
  if (controls) controls.hidden = !visible;
  if (pause) {
    pause.disabled = !visible;
    const label = pause.querySelector('span');
    if (label) label.textContent = updateDownloadPaused ? '继续' : '暂停';
    pause.querySelector('svg')?.setAttribute('data-lucide', updateDownloadPaused ? 'play' : 'pause');
  }
}

function updateUpdateProgress(data: UpdateProgress) {
  const progressWrap = document.getElementById('update-progress-wrap');
  const progressBar = document.getElementById('update-progress-bar') as HTMLElement | null;
  const progressText = document.getElementById('update-progress-text');
  if (!progressWrap || !progressBar || !progressText) return;

  progressWrap.classList.remove('hidden');
  if (data.status === 'paused') {
    updateDownloadPaused = true;
    progressText.textContent = '下载已暂停，可继续、停止或转到后台。';
    setUpdateDownloadControls(true);
    renderIcons(document.getElementById('update-download-controls')!);
    return;
  }
  if (data.status === 'resumed') {
    updateDownloadPaused = false;
    progressText.textContent = '正在继续下载…';
    setUpdateDownloadControls(true);
    renderIcons(document.getElementById('update-download-controls')!);
    return;
  }
  if (data.status === 'stopping') {
    progressText.textContent = '正在停止并丢弃本次下载…';
    setUpdateDownloadControls(false);
    return;
  }
  if (data.status === 'cancelled') {
    updateDownloadInProgress = false;
    updateDownloadPaused = false;
    progressText.textContent = '下载已停止';
    setUpdateDownloadControls(false);
    return;
  }
  if (data.status === 'verifying') {
    progressBar.style.width = '100%';
    progressText.textContent = '下载完成，正在校验完整包…';
    setUpdateDownloadControls(false);
    return;
  }
  if (data.status === 'installing') {
    updateDownloadInProgress = false;
    updateDownloadPaused = false;
    progressBar.style.width = '100%';
    progressText.textContent = '下载完成，正在启动系统安装程序…';
    setUpdateDownloadControls(false);
    return;
  }
  updateDownloadInProgress = true;
  setUpdateDownloadControls(true);
  const percent = typeof data.percent === 'number' ? Math.max(0, Math.min(100, data.percent)) : null;
  progressBar.style.width = percent === null ? '35%' : `${percent}%`;
  const received = formatBytes(data.received || 0);
  const total = data.total ? ` / ${formatBytes(data.total)}` : '';
  progressText.textContent = `正在下载 ${received}${total}${percent === null ? '' : `（${percent.toFixed(0)}%）`}`;
}

async function showUpdateDialog(
  release: GitHubRelease,
  target: UpdateTarget,
  asset: GitHubReleaseAsset,
  options: {
    reinstall?: boolean;
    installAvailable?: boolean;
    sameVersion?: boolean;
    buildTimestamp?: number;
  } = {},
): Promise<'install' | 'browser' | null> {
  const modal = document.getElementById('update-modal');
  const notes = document.getElementById('update-release-notes');
  const cancelButton = document.getElementById('btn-update-cancel');
  const browserButton = document.getElementById('btn-update-browser') as HTMLButtonElement | null;
  const confirmButton = document.getElementById('btn-update-confirm') as HTMLButtonElement | null;
  const actions = document.getElementById('update-modal-actions');
  const progressWrap = document.getElementById('update-progress-wrap');
  const progressBar = document.getElementById('update-progress-bar') as HTMLElement | null;
  const progressText = document.getElementById('update-progress-text');
  if (!modal || !notes || !cancelButton || !browserButton || !confirmButton || !actions || !progressWrap || !progressBar || !progressText) {
    throw new Error('更新窗口初始化失败');
  }

  const reinstall = options.reinstall === true;
  const installAvailable = options.installAvailable !== false;
  const title = reinstall ? '重新安装' : options.sameVersion ? '发现同版本新构建' : '发现新版本';
  document.getElementById('update-modal-title')!.textContent = `${title} ${release.tag_name}`;
  const meta = document.getElementById('update-modal-meta')!;
  meta.replaceChildren();
  const chips = document.createElement('div');
  chips.className = 'update-meta-chips';
  const addChip = (text: string, extraClass = '') => {
    const chip = document.createElement('span');
    chip.className = extraClass ? `update-meta-chip ${extraClass}` : 'update-meta-chip';
    chip.textContent = text;
    chips.append(chip);
    return chip;
  };
  addChip(`当前 v${target.currentVersion}`);
  if (reinstall && isBuildTimestamp(options.buildTimestamp) && isBuildTimestamp(target.currentBuildTimestamp)
    && options.buildTimestamp !== target.currentBuildTimestamp) {
    addChip('同版本的其他构建', 'is-accent');
  }
  addChip(`${target.platform}/${target.arch}`);
  const sizeChip = addChip(asset.size > 0 ? formatBytes(asset.size) : '正在读取大小…', 'update-meta-size');
  if (installAvailable && target.platform !== 'android') {
    addChip('签名更新包', 'is-accent');
  }
  const specs = document.createElement('div');
  specs.className = 'update-meta-specs';
  const addSpec = (labelText: string, valueText: string, options: { wide?: boolean; mono?: boolean } = {}) => {
    const cell = document.createElement('div');
    cell.className = options.wide ? 'update-meta-spec is-wide' : 'update-meta-spec';
    const label = document.createElement('span');
    label.textContent = labelText;
    const value = document.createElement(options.mono ? 'code' : 'strong');
    value.textContent = valueText;
    cell.append(label, value);
    specs.append(cell);
  };
  addSpec('完整安装包', asset.name, { wide: true, mono: true });
  if (isBuildTimestamp(target.currentBuildTimestamp)) {
    addSpec('当前编译时间', formatBuildTimestamp(target.currentBuildTimestamp));
  }
  if (isBuildTimestamp(options.buildTimestamp)) {
    addSpec('更新包编译时间', formatBuildTimestamp(options.buildTimestamp));
  }
  meta.append(chips, specs);
  const showSize = (size: string) => { sizeChip.textContent = size; };
  notes.innerHTML = await renderReleaseNotes(release.body || '');
  notes.querySelectorAll<HTMLAnchorElement>('a[href]').forEach(anchor => {
    anchor.addEventListener('click', event => {
      event.preventDefault();
      const href = anchor.href;
      if (href.startsWith('https://')) openUrl(href).catch(() => {});
    });
  });
  actions.hidden = false;
  browserButton.hidden = false;
  browserButton.disabled = false;
  browserButton.textContent = '使用浏览器下载';
  confirmButton.hidden = !installAvailable;
  confirmButton.disabled = false;
  confirmButton.textContent = reinstall ? '由应用重新安装' : '由应用下载并安装';
  progressWrap.classList.add('hidden');
  progressBar.style.width = '0';
  progressText.textContent = '准备下载…';
  updateDownloadPaused = false;
  updateDownloadInProgress = false;
  setUpdateDownloadControls(false);
  modal.classList.remove('hidden');
  let dialogActive = true;
  if (!(asset.size > 0)) {
    void invoke<number | null>('get_release_asset_size', { url: asset.browser_download_url }).then(size => {
      if (dialogActive) showSize(size && size > 0 ? formatBytes(size) : '暂无法获取大小');
      if (size && size > 0) asset.size = size;
    }).catch(() => { if (dialogActive) showSize('暂无法获取大小'); });
  }

  return new Promise(resolve => {
    const cleanup = () => {
      dialogActive = false;
      cancelButton.removeEventListener('click', onCancel);
      browserButton.removeEventListener('click', onBrowser);
      confirmButton.removeEventListener('click', onConfirm);
    };
    const onCancel = () => {
      cleanup();
      modal.classList.add('hidden');
      resolve(null);
    };
    const onBrowser = () => {
      cleanup();
      modal.classList.add('hidden');
      resolve('browser');
    };
    const onConfirm = () => {
      cleanup();
      actions.hidden = true;
      progressWrap.classList.remove('hidden');
      updateDownloadInProgress = true;
      setUpdateDownloadControls(true);
      renderIcons(document.getElementById('update-download-controls')!);
      resolve('install');
    };
    cancelButton.addEventListener('click', onCancel);
    browserButton.addEventListener('click', onBrowser);
    confirmButton.addEventListener('click', onConfirm);
  });
}

function setupUpdateDownloadControls() {
  const pause = document.getElementById('btn-update-pause') as HTMLButtonElement | null;
  const background = document.getElementById('btn-update-background') as HTMLButtonElement | null;
  const stop = document.getElementById('btn-update-stop') as HTMLButtonElement | null;
  if (!pause || !background || !stop || pause.dataset.bound === 'true') return;
  pause.dataset.bound = 'true';
  pause.addEventListener('click', async () => {
    if (!updateDownloadInProgress) return;
    const action = updateDownloadPaused ? 'resume' : 'pause';
    pause.disabled = true;
    try {
      await invoke('control_update_download', { action });
      updateDownloadPaused = action === 'pause';
      setUpdateDownloadControls(true);
      renderIcons(document.getElementById('update-download-controls')!);
    } catch (error) {
      await customAlert(`无法控制下载：${String(error)}`, '更新下载');
    } finally {
      pause.disabled = false;
    }
  });
  background.addEventListener('click', () => {
    if (!updateDownloadInProgress) return;
    document.getElementById('update-modal')?.classList.add('hidden');
    restoreUpdateEntryButtons();
    log('系统', '更新包继续在后台下载', 'info');
  });
  stop.addEventListener('click', async () => {
    if (!updateDownloadInProgress) return;
    stop.disabled = true;
    try {
      await invoke('control_update_download', { action: 'stop' });
    } catch (error) {
      await customAlert(`无法停止下载：${String(error)}`, '更新下载');
    } finally {
      stop.disabled = false;
    }
  });
}

setupUpdateDownloadControls();

function saveSetting(key: string, value: string) {
  localStorage.setItem(key, value);
  void syncConfigToRust().catch(error => {
    console.error(`Failed to persist setting ${key}:`, error);
    void customAlert(`设置保存失败：${String(error)}`);
  });
}

function renderAndroidNotificationModeDescription() {
  const separated = settingAndroidNotificationMode?.value === 'separate';
  androidNotificationModeDescription.textContent = separated
    ? '常驻保活不更新，状态改用独立通知'
    : '常驻通知同步显示检测与登录状态';
}

function refreshAndroidNotificationSettings() {
  if (!IS_ANDROID) return;
  try {
    window.AndroidBridge?.refreshNotificationSettings?.();
  } catch (error) {
    console.error('Failed to refresh Android notification settings:', error);
  }
}

function saveAndroidNotificationSetting(key: string, value: string) {
  localStorage.setItem(key, value);
  void syncConfigToRust()
    .then(refreshAndroidNotificationSettings)
    .catch(error => {
      console.error(`Failed to persist Android notification setting ${key}:`, error);
      void customAlert(`通知设置保存失败：${String(error)}`);
    });
}

function saveUsageAlertSetting(enabled: boolean) {
  settingUsageAlerts.checked = enabled;
  settingAndroidNotifyUsageAlerts.checked = enabled;
  saveAndroidNotificationSetting('bjut_usage_alerts', String(enabled));
  syncSettingsOverviewSummaries();
}

function configBackupUiPreferences(): Record<string, string | null> {
  return {
    moreOptions: localStorage.getItem('bjut_more_options'),
    updateChannel: localStorage.getItem('bjut_update_channel'),
    autoCheckUpdates: localStorage.getItem('bjut_auto_check_updates'),
    updateCheckInterval: localStorage.getItem('bjut_update_check_interval'),
    dashboardLayout: readDashboardLayoutPreference(),
  };
}

function applyConfigBackupUiPreferences(preferences: Record<string, unknown> | null) {
  if (!preferences) return;
  const restore = (name: string, key: string) => {
    const value = preferences[name];
    if (typeof value === 'string') localStorage.setItem(key, value);
  };
  restore('moreOptions', 'bjut_more_options');
  restore('updateChannel', 'bjut_update_channel');
  restore('autoCheckUpdates', 'bjut_auto_check_updates');
  restore('updateCheckInterval', 'bjut_update_check_interval');
  if (typeof preferences.dashboardLayout === 'string') {
    writeDashboardLayoutPreference(preferences.dashboardLayout);
    dashboardLayout?.reloadFromStorage();
    const moreOptionsEl = document.getElementById('setting-more-options') as HTMLInputElement | null;
    if (moreOptionsEl && dashboardLayout) {
      const visible = !dashboardLayout.isWidgetHidden('override-options');
      localStorage.setItem('bjut_more_options', String(visible));
      moreOptionsEl.checked = visible;
    }
  }
}

function scheduleVpnMaximumRollback() {
  if (vpnMaximumRollbackTimer !== null) window.clearTimeout(vpnMaximumRollbackTimer);
  vpnMaximumRollbackTimer = null;
  if (!vpnMaximumUntil) return;
  const delay = Math.max(0, vpnMaximumUntil * 1000 - Date.now());
  vpnMaximumRollbackTimer = window.setTimeout(() => {
    vpnMaximumRollbackTimer = null;
    vpnMaximumUntil = 0;
    localStorage.setItem('bjut_vpn_compatibility', 'high');
    settingVpnCompatibility.value = 'high';
    void syncConfigToRust();
    log('安全', '最高 VPN 兼容模式已到期，自动回退为高兼容 HTTPS 模式', 'info');
    void customAlert('最高 VPN 兼容模式已自动关闭，当前已恢复为“高兼容（HTTPS + 固定地址）”。', '安全模式已回退');
  }, Math.min(delay, 2_147_000_000));
}

function updateUsagePreferences() {
  const enabled=localStorage.getItem('bjut_traffic_monitor_enabled')==='true';
  (document.getElementById('setting-traffic-monitor') as HTMLInputElement).checked=enabled;
  document.querySelectorAll<HTMLInputElement>('input[name="setting-traffic-scope"]').forEach(input=>{input.checked=input.value===(localStorage.getItem('bjut_traffic_monitor_scope')||'local');});
  const retention=getUsageRetention();
  for(const [key,value] of Object.entries(retention)){const input=document.querySelector<HTMLInputElement>(`[data-usage-retention="${key}"]`);if(input)input.value=String(value);}
  const estimate=document.getElementById('usage-storage-estimate');if(estimate)estimate.textContent=`每台设备预计约 ${(usageStorageEstimate(1,retention)/1048576).toFixed(1)} MB（含保存时临时空间）。存储上限 ${retention.storageMb} MB，达到上限时优先保留较新记录。`;
  syncSettingInputDisplays();
}
function getUsageRetention():UsageRetention{try{return {...defaultUsageRetention,...JSON.parse(localStorage.getItem('bjut_traffic_retention')||'{}')};}catch{return {...defaultUsageRetention};}}

function syncConfigToRust(): Promise<void> {
  if (!window.__TAURI__) return Promise.resolve();
  const balanceThreshold = parseFloat(localStorage.getItem('bjut_balance_alert_threshold') || '10');
  const flowThreshold = parseFloat(localStorage.getItem('bjut_flow_alert_threshold') || '5');
  // Capture an immutable snapshot now. Serializing writes prevents an older,
  // slower IPC call from overwriting a newer account edit.
  const config = {
    tray: getTrayPreferences(),
    traffic_monitor_enabled:localStorage.getItem('bjut_traffic_monitor_enabled')==='true',
    traffic_monitor_scope:localStorage.getItem('bjut_traffic_monitor_scope') || 'local',
    traffic_retention:getUsageRetention(),
    prefer_remaining_flow:localStorage.getItem('bjut_prefer_remaining_flow')==='true',
    accounts: getAccounts().map(account => ({ ...account })),
    preferred_interface: localStorage.getItem('bjut_preferred_interface') || '',
    auth_stack: localStorage.getItem('bjut_auth_stack') || 'auto',
    adaptive_network_checks: localStorage.getItem('bjut_adaptive_network_checks') !== 'false',
    auto_login: localStorage.getItem('bjut_auto_login') === 'true',
    check_interval: parseInt(localStorage.getItem('bjut_check_interval') || '15', 10),
    check_interval_bg: parseInt(localStorage.getItem('bjut_check_interval_bg') || '60', 10),
    wifi_change_detect: localStorage.getItem('bjut_wifi_change_detect') !== 'false',
    log_level: recognizedLogLevel(localStorage.getItem('bjut_log_level')) ?? 'info',
    theme: normalizeAppTheme(localStorage.getItem('bjut_theme')),
    accent_color: normalizeAccentColor(localStorage.getItem('bjut_accent_color')),
    color_mode: normalizeAppearanceColorMode(localStorage.getItem('bjut_color_mode')),
    macos_dock_visible: localStorage.getItem('bjut_macos_dock') !== 'false',
    vpn_compatibility: localStorage.getItem('bjut_vpn_compatibility') || 'high',
    vpn_maximum_until: vpnMaximumUntil || null,
    whitelist: [...whitelistCache],
    blacklist: [...blacklistCache],
    network_profiles: networkProfilesCache.map(profile => ({ ...profile, account_order: [...profile.account_order] })),
    usage_alerts: localStorage.getItem('bjut_usage_alerts') !== 'false',
    balance_alert_threshold: Number.isFinite(balanceThreshold) ? balanceThreshold : 10,
    flow_alert_threshold: Number.isFinite(flowThreshold) ? flowThreshold : 5,
    android_notification_mode: localStorage.getItem('bjut_android_notification_mode') === 'separate' ? 'separate' : 'combined',
    android_notify_network_status: localStorage.getItem('bjut_android_notify_network_status') !== 'false',
    android_notify_login_results: localStorage.getItem('bjut_android_notify_login_results') !== 'false',
    android_notify_background_errors: localStorage.getItem('bjut_android_notify_background_errors') !== 'false',
    update_channel: localStorage.getItem('bjut_update_channel') === 'prerelease' ? 'prerelease' : 'release',
    auto_check_updates: localStorage.getItem('bjut_auto_check_updates') !== 'false',
    update_check_interval: normalizeUpdateCheckInterval(localStorage.getItem('bjut_update_check_interval')),
    last_update_check_at: Number(localStorage.getItem('bjut_last_update_check_at') || '0') || 0,
  };
  let persistedPasswordUsers: Set<string> | null = null;
  const operation = configSyncQueue
    .catch(() => {})
    .then(async () => {
      await invoke<void>('sync_config', { config });
      const persisted = await invoke<BackendConfig>('get_app_config').catch(() => null);
      if (persisted) {
        persistedPasswordUsers = new Set(
          (persisted.accounts || [])
            .filter(account => account.hasPassword === true)
            .map(account => String(account.user || ''))
            .filter(Boolean),
        );
      }
      // Record the original recoverable snapshot once. The next cold start
      // asks Rust to hash the actual secure credentials and only deletes the
      // legacy copy when both fingerprints match.
      const legacyAccounts = readLegacyAccounts();
      if (legacyAccounts !== null && localStorage.getItem(LEGACY_MIGRATION_PENDING_KEY) === null) {
        const fingerprint = await credentialSnapshotFingerprint(legacyAccounts);
        localStorage.setItem(LEGACY_MIGRATION_PENDING_KEY, fingerprint);
      }
    })
    .finally(() => {
      config.accounts.forEach(account => { account.pass = ''; });
      accountsCache = accountsCache.map(account => ({
        ...account,
        pass: '',
        hasPassword: persistedPasswordUsers === null
          ? account.hasPassword || Boolean(account.pass)
          : persistedPasswordUsers.has(account.user),
      }));
    });
  configSyncQueue = operation;
  return operation;
}

async function loadConfigFromRust(): Promise<boolean> {
  if (!window.__TAURI__) return true;
  try {
    const [config, credentialStorageStatus] = await Promise.all([
      invoke<BackendConfig>('get_app_config'),
      invoke<string>('get_credential_storage_status'),
    ]);
    if (!config) return false;
    loadTrayPreferences(config.tray);
    localStorage.setItem('bjut_traffic_monitor_scope',config.traffic_monitor_scope==='all'?'all':'local');
    localStorage.setItem('bjut_traffic_retention',JSON.stringify(config.traffic_retention||defaultUsageRetention));
    updateUsagePreferences();
    localStorage.setItem('bjut_traffic_monitor_enabled',String(config.traffic_monitor_enabled===true));
    localStorage.setItem('bjut_prefer_remaining_flow',String(config.prefer_remaining_flow===true));
    (document.getElementById('setting-prefer-flow') as HTMLInputElement).checked=config.prefer_remaining_flow===true;
    (document.getElementById('setting-traffic-monitor') as HTMLInputElement).checked=config.traffic_monitor_enabled===true;

    const backendAccounts: AccountView[] = (config.accounts || []).map((account: Partial<AccountView>) => ({
      user: String(account.user || ''),
      pass: '',
      hasPassword: account.hasPassword === true,
      isDefault: account.isDefault === true,
      isDisabled: account.isDisabled === true,
    }));
    const legacyAccounts = readLegacyAccounts();
    const legacyConflict = legacyAccounts !== null
      && hasLegacyCredentialConflict(backendAccounts, legacyAccounts);
    const pendingFingerprint = localStorage.getItem(LEGACY_MIGRATION_PENDING_KEY);
    const migrationWasPending = pendingFingerprint !== null;
    const secureBackendCoversLegacy = legacyAccounts !== null
      && legacyAccounts
        .filter(account => account.pass)
        .every(account => backendAccounts.some(saved => saved.user === account.user && saved.hasPassword));
    const migrationFingerprintMatches = credentialStorageStatus === 'available'
      && legacyAccounts !== null
      && pendingFingerprint !== null
      && await invoke<boolean>('verify_legacy_credential_fingerprint', {
        users: legacyAccounts.map(account => account.user),
        fingerprint: pendingFingerprint,
      }).catch(() => false);
    const migrationConfirmed = credentialStorageStatus === 'available'
      && secureBackendCoversLegacy
      && migrationFingerprintMatches;
    const backendIsAuthoritative = credentialStorageStatus === 'available'
      && migrationWasPending;
    const merged = legacyAccounts === null || backendIsAuthoritative
      ? { accounts: backendAccounts, changed: false }
      : mergeLegacyAccounts(backendAccounts, legacyAccounts);
    accountsCache = (backendIsAuthoritative ? backendAccounts : merged.accounts).map(account => ({
      ...account,
      pass: account.pass || '',
      hasPassword: account.hasPassword === true || Boolean(account.pass),
      isDefault: account.isDefault === true,
      isDisabled: account.isDisabled === true,
    }));
    localStorage.setItem('bjut_preferred_interface', config.preferred_interface || '');
    localStorage.setItem('bjut_auth_stack', config.auth_stack || 'auto');
    localStorage.setItem('bjut_adaptive_network_checks', String(config.adaptive_network_checks !== false));
    (document.getElementById('setting-adaptive-network') as HTMLInputElement).checked = config.adaptive_network_checks !== false;
    localStorage.setItem('bjut_auto_login', config.auto_login.toString());
    localStorage.setItem('bjut_check_interval', config.check_interval.toString());
    localStorage.setItem('bjut_check_interval_bg', config.check_interval_bg.toString());
    localStorage.setItem('bjut_wifi_change_detect', config.wifi_change_detect.toString());
    localStorage.setItem('bjut_log_level', config.log_level);
    const loadedTheme = normalizeAppTheme(config.theme);
    const loadedAccentColor = normalizeAccentColor(config.accent_color);
    const loadedColorMode = normalizeAppearanceColorMode(config.color_mode);
    const loadedMacosDockVisible = config.macos_dock_visible
      ?? (localStorage.getItem('bjut_macos_dock') !== 'false');
    localStorage.setItem('bjut_theme', loadedTheme);
    localStorage.setItem('bjut_accent_color', loadedAccentColor);
    localStorage.setItem('bjut_color_mode', loadedColorMode);
    localStorage.setItem('bjut_macos_dock', String(loadedMacosDockVisible));
    applyAppearance(loadedTheme, loadedAccentColor, loadedColorMode);
    const loadedVpnMode = config.vpn_compatibility || 'high';
    vpnMaximumUntil = Number(config.vpn_maximum_until || 0);
    localStorage.setItem('bjut_vpn_compatibility', loadedVpnMode);
    if (loadedVpnMode === 'maximum' && vpnMaximumUntil <= Date.now() / 1000) {
      vpnMaximumUntil = 0;
      localStorage.setItem('bjut_vpn_compatibility', 'high');
      config.vpn_compatibility = 'high';
      config.vpn_maximum_until = null;
      await syncConfigToRust();
    }
    const legacyWhitelist = JSON.parse(localStorage.getItem('bjut_whitelist') || '[]');
    const legacyBlacklist = JSON.parse(localStorage.getItem('bjut_blacklist') || '[]');
    whitelistCache = Array.isArray(config.whitelist) && config.whitelist.length
      ? [...config.whitelist]
      : Array.isArray(legacyWhitelist) ? legacyWhitelist : [];
    blacklistCache = Array.isArray(config.blacklist) && config.blacklist.length
      ? [...config.blacklist]
      : Array.isArray(legacyBlacklist) ? legacyBlacklist : [];
    if (localStorage.getItem('bjut_whitelist') !== null || localStorage.getItem('bjut_blacklist') !== null) {
      await syncConfigToRust();
      localStorage.removeItem('bjut_whitelist');
      localStorage.removeItem('bjut_blacklist');
      log('配置', 'Wi-Fi 信任规则已迁移到加密存储', 'success');
    }
    networkProfilesCache = (config.network_profiles || []).map((profile: NetworkProfile) => ({ ...profile }));
    localStorage.setItem('bjut_usage_alerts', String(config.usage_alerts !== false));
    localStorage.setItem('bjut_balance_alert_threshold', String(config.balance_alert_threshold ?? 10));
    localStorage.setItem('bjut_flow_alert_threshold', String(config.flow_alert_threshold ?? 5));
    const androidNotificationMode = config.android_notification_mode === 'separate' ? 'separate' : 'combined';
    localStorage.setItem('bjut_android_notification_mode', androidNotificationMode);
    localStorage.setItem('bjut_android_notify_network_status', String(config.android_notify_network_status !== false));
    localStorage.setItem('bjut_android_notify_login_results', String(config.android_notify_login_results !== false));
    localStorage.setItem('bjut_android_notify_background_errors', String(config.android_notify_background_errors !== false));
    const loadedUpdateChannel = config.update_channel === 'prerelease'
      ? 'prerelease'
      : config.update_channel === 'release'
        ? 'release'
        : (localStorage.getItem('bjut_update_channel') === 'prerelease' ? 'prerelease' : 'release');
    const loadedAutoCheckUpdates = typeof config.auto_check_updates === 'boolean'
      ? config.auto_check_updates
      : localStorage.getItem('bjut_auto_check_updates') !== 'false';
    const loadedUpdateInterval = config.update_check_interval
      ? normalizeUpdateCheckInterval(config.update_check_interval)
      : normalizeUpdateCheckInterval(localStorage.getItem('bjut_update_check_interval'));
    const loadedLastUpdateCheckAt = Math.max(
      Number(config.last_update_check_at || 0) || 0,
      Number(localStorage.getItem('bjut_last_update_check_at') || '0') || 0,
    );
    localStorage.setItem('bjut_update_channel', loadedUpdateChannel);
    localStorage.setItem('bjut_auto_check_updates', String(loadedAutoCheckUpdates));
    localStorage.setItem('bjut_update_check_interval', loadedUpdateInterval);
    if (loadedLastUpdateCheckAt > 0) {
      localStorage.setItem('bjut_last_update_check_at', String(loadedLastUpdateCheckAt));
    }
    
    autoLoginEnabled = config.auto_login;
    checkInterval = config.check_interval;
    wifiChangeDetectEnabled = config.wifi_change_detect;
    
    settingAutoLogin.checked = autoLoginEnabled;
    settingWifiChangeDetect.checked = wifiChangeDetectEnabled;
    settingCheckInterval.value = checkInterval.toString();
    settingTheme.value = loadedTheme;
    settingAccentColor.value = loadedAccentColor;
    settingColorMode.value = loadedColorMode;
    const settingMacosDock = document.getElementById('setting-macos-dock') as HTMLInputElement | null;
    if (settingMacosDock) settingMacosDock.checked = loadedMacosDockVisible;
    settingLogLevel.value = recognizedLogLevel(config.log_level) ?? 'info';
    settingAuthStack.value = localStorage.getItem('bjut_auth_stack') || 'auto';
    settingVpnCompatibility.value = localStorage.getItem('bjut_vpn_compatibility') || 'high';
    scheduleVpnMaximumRollback();
    settingUsageAlerts.checked = config.usage_alerts !== false;
    settingAndroidNotifyUsageAlerts.checked = config.usage_alerts !== false;
    settingBalanceThreshold.value = String(config.balance_alert_threshold ?? 10);
    settingFlowThreshold.value = String(config.flow_alert_threshold ?? 5);
    settingAndroidNotificationMode.value = androidNotificationMode;
    settingAndroidNotifyNetworkStatus.checked = config.android_notify_network_status !== false;
    settingAndroidNotifyLoginResults.checked = config.android_notify_login_results !== false;
    settingAndroidNotifyBackgroundErrors.checked = config.android_notify_background_errors !== false;
    settingUpdateChannel.value = loadedUpdateChannel;
    if (settingAutoCheckUpdates) settingAutoCheckUpdates.checked = loadedAutoCheckUpdates;
    if (settingUpdateCheckInterval) settingUpdateCheckInterval.value = loadedUpdateInterval;
    renderAndroidNotificationModeDescription();
    renderNetworkProfiles();
    syncSettingsOverviewSummaries();
    
    const settingCheckIntervalBg = document.getElementById('setting-check-interval-bg') as HTMLInputElement;
    if (settingCheckIntervalBg) {
      settingCheckIntervalBg.value = config.check_interval_bg.toString();
    }
    syncSettingInputDisplays();

    if (legacyAccounts !== null) {
      try {
        if (legacyAccounts.length === 0) {
          localStorage.removeItem(LEGACY_ACCOUNTS_KEY);
          localStorage.removeItem(LEGACY_MIGRATION_PENDING_KEY);
        } else if (migrationConfirmed) {
          localStorage.removeItem(LEGACY_ACCOUNTS_KEY);
          localStorage.removeItem(LEGACY_MIGRATION_PENDING_KEY);
          log('配置', '旧版账号迁移已在重启后验证，旧副本已清理', 'success');
        } else if (backendIsAuthoritative) {
          // Do not merge stale legacy accounts over a usable secure backend.
          // A mismatch is kept for explicit recovery instead of silently
          // undoing a password change, rename, or deletion.
          log('配置', '安全存储内容与待确认迁移快照不一致，已保留旧副本但不会自动覆盖当前账号', 'error');
        } else if (legacyConflict && credentialStorageStatus === 'available') {
          if (merged.changed) {
            await syncConfigToRust();
            localStorage.removeItem(LEGACY_MIGRATION_PENDING_KEY);
          }
          log('配置', '旧版与安全存储中的密码存在冲突，已保留旧副本且不会自动覆盖当前密码', 'error');
        } else {
          if (merged.changed) {
            await syncConfigToRust();
          } else if (credentialStorageStatus === 'available') {
            localStorage.setItem(
              LEGACY_MIGRATION_PENDING_KEY,
              await credentialSnapshotFingerprint(legacyAccounts),
            );
          }
          log(
            '配置',
            merged.changed
              ? '旧版账号已写入安全存储，将在下次启动验证后清理旧副本'
              : '仍在等待安全存储完成旧版账号迁移验证',
            'info',
          );
        }
      } catch (error) {
        // Keep the old value for a later retry. Never delete the only recoverable copy.
        console.error('Failed to migrate legacy accounts:', error);
      }
    }
    
    renderAccounts();
    warnAboutMissingPasswords(credentialStorageStatus);
    await Promise.all([refreshAccountHealth(), refreshCredentialStorageHealth()]);
    persistedConfigurationReady = true;
    if (currentNetworkState === NetworkState.Online) scheduleCurrentCampusAccountDiscovery();
    return true;
  } catch (e) {
    console.error('Failed to load config from Rust:', e);
    return false;
  }
}

let lastDashboardTimestampRaw: string | null = null;

function refreshDashboardTimestampDisplay() {
  if (!lastDashboardTimestampRaw) return;
  const updateTimestamp = document.getElementById('update-timestamp');
  if (!updateTimestamp) return;
  const formatted = formatDashboardTimestamp(lastDashboardTimestampRaw);
  if (updateTimestamp.textContent !== formatted) {
    updateTimestamp.textContent = formatted;
  }
}

function applyNetworkStatePayload(data: NetworkStatePayload) {
  networkExperience.renderState(data);
  routerWorkbench?.onNetworkState(data);
  if (!document.hidden) void refreshNetworkAdapters().catch(error => console.error('读取网卡失败', error));
  const networkChanged = Boolean(data.ip && lastKnownIp && data.ip !== lastKnownIp);
  if (networkChanged && portalUserInfoCache) {
    infoAccountLabel.textContent = '上次读取账号';
  }
  let state = NetworkState.Checking;
  if (data.state === 'Online') state = NetworkState.Online;
  else if (data.state === 'BjutCampus') state = NetworkState.BjutCampus;
  else if (data.state === 'Offline') state = NetworkState.Offline;
  const loginType = ['bjut-sushe', 'Type1_221_98'].includes(data.loginType || '') ? LoginType.BjutSushe
    : ['bjut_wifi', 'Type2_251_3'].includes(data.loginType || '') ? LoginType.BjutWifi
    : ['lgn', 'lgn-wired', 'Type3_172_30'].includes(data.loginType || '') ? LoginType.LgnWired
    : LoginType.Unknown;

  currentNetworkState = state;
  currentLoginType = loginType;
  updateNetworkStatus(state, loginType, data.loginMessage);
  if (data.systemOnline && state !== NetworkState.Online && state !== NetworkState.Checking) {
    networkDetail.textContent += '；当前经其他网络上网，所选校园网卡仍需核对认证';
  }
  isChecking = false;
  if (discovery.observeNetwork(data)) {
    userInfoRequestId++;
    clearDiscoveredAccount();
  }
  if (state !== NetworkState.Checking) {
    // Dashboard session data is a separate read-only signal. Try it on VPN,
    // ordinary Wi-Fi and unclassified networks too; automatic-login trust
    // heuristics must not suppress an otherwise reachable portal session.
    updateUserInfo(state === NetworkState.Online && loginType !== LoginType.Unknown).catch(() => {});
  }
  if (state !== NetworkState.Online) updateTopUpPackageAction();

  const moreSsid = document.getElementById('more-ssid');
  const moreBssid = document.getElementById('more-bssid');
  const moreIp = document.getElementById('more-ip');
  if (moreSsid) moreSsid.textContent = data.ssid || '--';
  if (moreBssid) moreBssid.textContent = data.bssid || '--';
  if (moreIp) moreIp.textContent = data.ip || '--';
  if (data.ip) lastKnownIp = data.ip;

  const updateTimestamp = document.getElementById('update-timestamp');
  if (updateTimestamp) {
    const rawTimestamp = data.timestamp || formatLocalDateTime();
    lastDashboardTimestampRaw = rawTimestamp === '--' ? null : rawTimestamp;
    updateTimestamp.textContent = formatDashboardTimestamp(rawTimestamp);
  }
}

let rustEventInitialization: Promise<void> | null = null;

async function initializeRustEvents() {
  const failures: string[] = [];
  const settle = async (label: string, task: Promise<unknown>) => {
    try {
      await task;
    } catch (error) {
      failures.push(`${label}：${String(error)}`);
      console.error(`Failed to initialize ${label}:`, error);
    }
  };

  let pendingCountdownPayload: CountdownPayload | null = null;
  let countdownFlushScheduled = false;
  const applyCountdownPayload = (data: CountdownPayload) => {
    refreshDashboardTimestampDisplay();
    const countdownText = document.getElementById('countdown-text');
    if (!countdownText) return;
    if (data.status === 'checking') {
      countdownText.textContent = '检测中...';
      isChecking = true;
    } else if (data.status === 'suspended') {
      countdownText.textContent = '已休眠';
      isChecking = false;
    } else if (data.status === 'ticking') {
      countdownText.textContent = data.seconds.toString();
      isChecking = false;
    }
  };
  const scheduleCountdownFlush = () => {
    if (countdownFlushScheduled) return;
    countdownFlushScheduled = true;
    const tryFlush = () => {
      const mainEl = document.getElementById('main-content');
      if (mainEl?.classList.contains('is-page-sliding') || mainEl?.classList.contains('is-nav-settling')) {
        window.setTimeout(tryFlush, 90);
        return;
      }
      countdownFlushScheduled = false;
      const latest = pendingCountdownPayload;
      pendingCountdownPayload = null;
      if (latest) applyCountdownPayload(latest);
    };
    whenLiquidNavSettled(tryFlush);
  };

  // Register every channel independently. One unavailable event must not stop
  // network, countdown, log, or account events from being wired up.
  await Promise.all([
    settle('图片验证码', setupImageCaptchas()),
    settle('倒计时事件', listen<CountdownPayload>('countdown-tick', event => {
      const data = event.payload;
      const mainEl = document.getElementById('main-content');
      if (
        IS_ANDROID
        && (mainEl?.classList.contains('is-page-sliding')
          || mainEl?.classList.contains('is-nav-settling')
          || isLiquidNavAnimating())
      ) {
        pendingCountdownPayload = data;
        scheduleCountdownFlush();
        return;
      }
      pendingCountdownPayload = null;
      applyCountdownPayload(data);
    })),
    settle('网络状态事件', listen<NetworkStatePayload>('network-state-change', event => {
      applyNetworkStatePayload(event.payload);
    })),
    settle('控制台账号刷新事件', listen('dashboard-user-info-refresh', () => {
      void updateUserInfo(true);
    })),
    settle('双栈状态事件', listen<DualStackReport>('link-health', event => networkExperience.renderHealth(event.payload))),
    settle('双栈状态重置', listen<{ generation: number; probeId?: number }>('link-health-reset', event => networkExperience.resetGeneration(event.payload.generation, event.payload.probeId))),
    settle('网络事件记录', listen<NetworkEvent[]>('network-events', event => renderNetworkEvents(event.payload))),
    settle('网络检测过程', listen<NetworkCheckProgress>('network-check-progress', event => networkProgressView.render(event.payload))),
    settle('登录阶段事件', listen<LoginProgress>('login-progress', event => loginProgressView.render(event.payload))),
    settle('检测调度事件', listen<NetworkSchedule>('network-schedule', event => networkExperience.renderSchedule(event.payload))),
    settle('网络诊断逐项结果', listen<{runId: string; step: DiagnosticStep}>('network-diagnostic-step', event => {
      if (diagnosticRunActive && event.payload.runId === diagnosticRunId) renderDiagnosticStep(event.payload.step, undefined, true, renderIcons);
    })),
    settle('网络诊断进度事件', listen<DiagnosticProgress>('network-diagnostic-progress', event => {
      if (!diagnosticRunActive || event.payload.runId !== diagnosticRunId) return;
      updateDiagnosticProgress(event.payload.percent, event.payload.label, true);
    })),
    settle('运行日志事件', listen<AppLogEntry>('log-event', event => {
      const data = event.payload;
      virtualLogs.append(data);
    })),
    settle('更新进度事件', listen<UpdateProgress>('update-progress', event => {
      updateUpdateProgress(event.payload);
    })),
    settle('计费进度事件', listen<{ message: string; percent?: number }>(
      'billing-center-progress',
      event => {
        if (!billingCenterLoading || getBillingSource() === 'router') return;
        const message = event.payload?.message?.trim();
        if (!message) return;
        updateBillingRefreshProgress(event.payload.percent ?? 0, true);
        billingCenterMessage.textContent = message;
        syncBillingCenterMessageVisibility();
      },
    )),
    settle('计费模块事件', listen<BillingCenterModuleUpdate>(
      'billing-center-module',
      event => {
        if (!billingCenterLoading || getBillingSource() === 'router' || event.payload.account !== billingSelectionKey()) return;
        const update = event.payload;
        if (update.module === 'overview') {
          if (billingSelectionKey() === CURRENT_BILLING_SESSION) {
            currentBillingSessionUser = update.data.account;
            if (billingCenterData && billingCenterData.account !== update.data.account) {
              billingCenterData = null;
              billingRecordQueryStates = {};
              resetBillingCenterForSelectedAccount();
            }
          }
          renderBillingCenter(billingOverviewToUserInfo(update.data));
          syncPortalUserInfoFromBilling(update.data.account, {
            balance: update.data.balance,
            flow: update.data.remainingFlow,
            flowPending: false,
            usedFlow: update.data.usedFlow,
            package: update.data.package,
            packageDetail: update.data.packageDetail,
            billingCycle: update.data.billingCycle,
            consumeLimit: update.data.consumeLimit,
            currentCycleSpend: update.data.currentCycleSpend,
          });
        } else if (update.module === 'service') {
          renderBillingService({ service: update.data } as BillingCenterData);
          syncPortalUserInfoFromBilling(event.payload.account, {
            package: update.data.currentPackage || undefined,
            packageDetail: update.data.packageDetail,
            consumeLimit: update.data.consumeLimit,
            currentCycleSpend: update.data.currentCycleSpend,
          });
        } else if (update.module === 'devices') {
          renderBillingDevices({ devices: update.data } as BillingCenterData);
        } else if (update.module === 'security') {
          renderBillingSecurity({
            passwordPolicy: update.data.passwordPolicy,
            securityQuestions: update.data.securityQuestions,
          } as BillingCenterData);
        }
        renderIcons(document.getElementById('billing-center')!);
      },
    )),
    settle('账号健康事件', listen<AccountHealth[]>('account-health-change', event => {
      setAccountHealth(event.payload);
    })),
    settle('默认账号事件', listen<{ index: number; user?: string }>(
      'preferred-account-change',
      event => {
        const preferredIndex = event.payload.user
          ? accountsCache.findIndex(account => account.user === event.payload.user)
          : event.payload.index;
        if (preferredIndex < 0 || preferredIndex >= accountsCache.length) return;
        const nextAccounts = [...accountsCache];
        const [preferred] = nextAccounts.splice(preferredIndex, 1);
        accountsCache = [preferred, ...nextAccounts].map((account, index) => ({
          ...account,
          isDefault: index === 0,
        }));
        renderAccounts();
        updateBillingAccountOptions();
      },
    )),
  ]);

  // Initial snapshots are also independent from listener registration and
  // from one another. A damaged log store, for example, cannot suppress the
  // live network event channel.
  await Promise.all([
    settle('初始检测过程', invoke<NetworkCheckProgress | null>('get_network_check_progress').then(progress => { if (progress) networkProgressView.render(progress); })),
    settle('初始网络事件', invoke<NetworkEvent[]>('get_network_events').then(renderNetworkEvents)),
    settle('初始网卡', refreshNetworkAdapters()),
    settle('初始双栈状态', invoke<DualStackReport | null>('get_link_health').then(health => { if (health) networkExperience.renderHealth(health); })),
    settle('初始调度', invoke<NetworkSchedule>('get_network_schedule').then(plan => networkExperience.renderSchedule(plan))),
    settle('初始网络状态', invoke<NetworkStatePayload>('get_current_network_state').then(currentState => {
      if (currentState) applyNetworkStatePayload(currentState);
    })),
    settle('初始倒计时状态', invoke<CountdownPayload>('get_countdown_status').then(cStatus => {
      const countdownText = document.getElementById('countdown-text');
      if (!countdownText) return;
      if (cStatus.status === 'checking') countdownText.textContent = '检测中...';
      else if (cStatus.status === 'suspended') countdownText.textContent = '已休眠';
      else countdownText.textContent = cStatus.seconds.toString();
    })),
  ]);

  const updateBgState = () => {
    // WebView2 can report document.hasFocus() as false while the native
    // Windows window is visible and interactive. On Windows the Rust side
    // therefore owns the minimized/hidden decision. WebView lifecycle events
    // merely trigger a fresh native-window query.
    if (IS_WINDOWS && window.__TAURI__) {
      void isAppInBackground()
        .then(isBg => invoke('set_background_state', { isBg }))
        .catch(() => {});
      return;
    }
    const isBg = document.hidden || (!IS_ANDROID && !document.hasFocus());
    invoke('set_background_state', { isBg }).catch(() => {});
  };
  document.addEventListener('visibilitychange', updateBgState);
  window.addEventListener('focus', updateBgState);
  window.addEventListener('blur', updateBgState);
  updateBgState();

  if (failures.length > 0) throw new Error(failures.join('；'));
}

async function listenToRustEvents() {
  if (!window.__TAURI__) return;
  rustEventInitialization ??= initializeRustEvents();
  await rustEventInitialization;
}

function getLogsScroller(): HTMLElement | null {
  return logsContent.closest<HTMLElement>('.logs-container') ?? logsContent.parentElement;
}

let headerMenus: HeaderOverflowMenusController | null = null;
let shellToastTimer: number | null = null;

function showShellToast(message: string) {
  let toast = document.getElementById('app-shell-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'app-shell-toast';
    toast.className = 'app-shell-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add('is-visible');
  if (shellToastTimer !== null) {
    window.clearTimeout(shellToastTimer);
  }
  shellToastTimer = window.setTimeout(() => {
    toast?.classList.remove('is-visible');
    shellToastTimer = null;
  }, 2200);
}

const virtualLogs = new VirtualLogsController({
});

function syncLogHeaderIndicators(summary: VirtualLogsStateSummary = virtualLogs.getStateSummary()) {
  headerMenus?.setLogFilterValues({
    session: summary.activeSession,
    level: summary.activeLevel,
    activeModule: summary.activeModule,
  });
  headerMenus?.syncLogHeaderState({
    query: summary.activeQuery,
    session: summary.activeSession,
    level: summary.activeLevel,
    activeModule: summary.activeModule,
  });
  setOverflowTriggerActiveDot('btn-logs-more', summary.hasActiveFilter);
  const searchToggle = document.getElementById('btn-toggle-log-search');
  if (searchToggle) {
    const searchActive = summary.hasActiveSearch || Boolean(summary.activeModule);
    searchToggle.classList.toggle('is-active', Boolean(headerMenus?.isLogSearchOpen()) || searchActive);
    setOverflowTriggerActiveDot(searchToggle, !headerMenus?.isLogSearchOpen() && searchActive);
  }
}

function customAlert(text: string, title = '提示'): Promise<void> {
  return new Promise(resolve => {
    const modal = document.getElementById('alert-modal');
    if (!modal) { alert(text); resolve(); return; }
    document.getElementById('alert-modal-title')!.textContent = title;
    document.getElementById('alert-modal-text')!.textContent = text;
    const btnOk = document.getElementById('btn-alert-ok')!;
    const cleanup = () => {
      modal.classList.add('hidden');
      btnOk.removeEventListener('click', onOk);
    };
    const onOk = () => { cleanup(); resolve(); };
    btnOk.addEventListener('click', onOk);
    modal.classList.remove('hidden');
  });
}
function customConfirm(
  text: string,
  title = '确认',
  confirmLabel = '确定',
  cancelLabel = '取消',
): Promise<boolean> {
  return new Promise(resolve => {
    const modal = document.getElementById('confirm-modal');
    if (!modal) { resolve(confirm(text)); return; }
    document.getElementById('confirm-modal-title')!.textContent = title;
    document.getElementById('confirm-modal-text')!.textContent = text;
    const btnOk = document.getElementById('btn-confirm-ok')!;
    const btnCancel = document.getElementById('btn-confirm-cancel')!;
    btnOk.textContent = confirmLabel;
    btnCancel.textContent = cancelLabel;
    const cleanup = () => {
      modal.classList.add('hidden');
      btnOk.removeEventListener('click', onOk);
      btnCancel.removeEventListener('click', onCancel);
    };
    const onOk = () => { cleanup(); resolve(true); };
    const onCancel = () => { cleanup(); resolve(false); };
    btnOk.addEventListener('click', onOk);
    btnCancel.addEventListener('click', onCancel);
    modal.classList.remove('hidden');
  });
}

function chooseSwitchAccount(currentUser: string | null): Promise<number | null> {
  return new Promise(resolve => {
    const modal = document.getElementById('switch-account-modal');
    const options = document.getElementById('switch-account-options');
    const cancel = document.getElementById('btn-switch-account-cancel');
    if (!modal || !options || !cancel) {
      resolve(null);
      return;
    }
    const candidates = getAccounts()
      .map((account, index) => ({ account, index }))
      .filter(({ account }) => account.hasPassword && account.user !== currentUser);
    options.replaceChildren();
    candidates.forEach(({ account, index }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn-secondary switch-account-option';
      button.dataset.accountIndex = String(index);
      const user = document.createElement('span');
      user.textContent = account.user;
      const detail = document.createElement('small');
      detail.textContent = account.isDisabled ? '已关闭自动登录' : account.isDefault ? '默认账号' : '已保存';
      button.append(user, detail);
      options.appendChild(button);
    });
    if (candidates.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'diagnostic-empty';
      empty.textContent = '没有其他已保存密码的账号';
      options.appendChild(empty);
    }
    const cleanup = () => {
      modal.classList.add('hidden');
      options.removeEventListener('click', onChoose);
      cancel.removeEventListener('click', onCancel);
    };
    const onChoose = (event: Event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-account-index]');
      if (!button) return;
      const index = Number(button.dataset.accountIndex);
      cleanup();
      resolve(Number.isInteger(index) ? index : null);
    };
    const onCancel = () => {
      cleanup();
      resolve(null);
    };
    options.addEventListener('click', onChoose);
    cancel.addEventListener('click', onCancel);
    modal.classList.remove('hidden');
  });
}

enum NetworkState {
  Checking,
  Online,
  BjutCampus,
  Offline
}

enum LoginType {
  BjutSushe = 'bjut-sushe',
  BjutWifi = 'bjut_wifi',
  LgnWired = 'lgn',
  Unknown = '未识别'
}

// UI Elements
const navItems = document.querySelectorAll('.nav-item');
const navPageLinks = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-nav-page-target]'));
const pages = document.querySelectorAll<HTMLElement>('.page');
if (IS_ANDROID) {
  pages.forEach(page => {
    if (page.classList.contains('active')) {
      page.removeAttribute('aria-hidden');
    } else {
      page.setAttribute('aria-hidden', 'true');
    }
  });
  document.getElementById('main-content')?.addEventListener('focusin', event => {
    const target = event.target instanceof HTMLElement ? event.target : null;
    const page = target?.closest<HTMLElement>('.page');
    if (page && !page.classList.contains('active')) {
      target?.blur();
    }
  }, true);
}
const networkStatus = document.getElementById('network-status')!;
const networkDetail = document.getElementById('network-detail')!;
const networkIcon = document.getElementById('network-icon')!;
const btnLogin = document.getElementById('btn-login') as HTMLButtonElement;
const btnSwitchAccount = document.getElementById('btn-switch-account') as HTMLButtonElement;
const btnLogoutCurrent = document.getElementById('btn-logout-current') as HTMLButtonElement;
const infoAccount = document.getElementById('info-account')!;
const infoAccountLabel = document.getElementById('info-account-label')!;
const infoBalance = document.getElementById('info-balance')!;
const infoFlow = document.getElementById('info-flow')!;
const infoFlowCard = document.getElementById('dashboard-flow-card')!;
const infoFlowLabel = document.getElementById('info-flow-label')!;
const infoFlowSub = document.getElementById('info-flow-sub')!;
const trafficGaugeCard = document.getElementById('dashboard-traffic-gauge-card');
const trafficGaugeOuterArc = document.getElementById('traffic-gauge-outer-arc') as SVGCircleElement | null;
const trafficGaugeInnerArc = document.getElementById('traffic-gauge-inner-arc') as SVGCircleElement | null;
const trafficGaugeCenterValue = document.getElementById('traffic-gauge-center-value');
const trafficGaugeCenterLabel = document.getElementById('traffic-gauge-center-label');
const trafficGaugePlanMeta = document.getElementById('traffic-gauge-plan-meta');
const trafficGaugeBalanceMeta = document.getElementById('traffic-gauge-balance-meta');
const trafficGaugePackageBadge = document.getElementById('traffic-gauge-package-badge');
const btnOpenBilling = document.getElementById('btn-open-billing') as HTMLButtonElement;
const btnCloseBilling = document.getElementById('btn-close-billing') as HTMLButtonElement;
const btnRefreshBillingCenter = document.getElementById('btn-refresh-billing-center') as HTMLButtonElement;
const billingRefreshLabel = document.getElementById('billing-refresh-label')!;
const btnToggleBillingMauth = document.getElementById('btn-toggle-billing-mauth') as HTMLButtonElement;
const billingCenterMessage = document.getElementById('billing-center-message')!;
const billingCenterSubtitle = document.getElementById('billing-center-subtitle');
const billingCenterAccount = document.getElementById('billing-center-account')!;
const billingCenterBalance = document.getElementById('billing-center-balance')!;
const billingCenterFlow = document.getElementById('billing-center-flow')!;
const billingCenterStatus = document.getElementById('billing-center-status')!;
const billingMauthBadge = document.getElementById('billing-mauth-badge')!;
const billingOnlineCount = document.getElementById('billing-online-count')!;
const billingOnlineList = document.getElementById('billing-online-list')!;
const billingHistoryCount = document.getElementById('billing-history-count')!;
const billingHistoryList = document.getElementById('billing-history-list')!;
const billingHistoryPanel = document.getElementById('billing-history-panel') as HTMLDetailsElement;
const billingRecordTotal = document.getElementById('billing-record-total')!;
const billingRecordRange = document.getElementById('billing-record-range')!;
const billingRecordSummary = document.getElementById('billing-record-summary')!;
const billingRecordsList = document.getElementById('billing-records-list')!;
const btnExportBillingRecords = document.getElementById('btn-export-billing-records') as HTMLButtonElement;
const btnExportAllBillingRecords = document.getElementById('btn-export-all-billing-records') as HTMLButtonElement;
const billingRecordDateFilter = document.getElementById('billing-record-date-filter')!;
const billingRecordYearFilter = document.getElementById('billing-record-year-filter')!;
const billingRecordStartDate = document.getElementById('billing-record-start-date') as HTMLInputElement;
const billingRecordEndDate = document.getElementById('billing-record-end-date') as HTMLInputElement;
const btnQueryBillingRecords = document.getElementById('btn-query-billing-records') as HTMLButtonElement;
const btnBillingRecordPrev = document.getElementById('btn-billing-record-prev') as HTMLButtonElement;
const btnBillingRecordNext = document.getElementById('btn-billing-record-next') as HTMLButtonElement;
const billingRecordPageLabel = document.getElementById('billing-record-page-label')!;
const billingServiceStatusBadge = document.getElementById('billing-service-status-badge')!;
const billingServiceReason = document.getElementById('billing-service-reason')!;
const billingServicePackage = document.getElementById('billing-service-package')!;
const billingServiceSettlement = document.getElementById('billing-service-settlement')!;
const billingServiceSpend = document.getElementById('billing-service-spend')!;
const billingServiceLimit = document.getElementById('billing-service-limit')!;
const btnBillingStopNow = document.getElementById('btn-billing-stop-now') as HTMLButtonElement;
const btnBillingReopenNow = document.getElementById('btn-billing-reopen-now') as HTMLButtonElement;
const billingPackageOptions = document.getElementById('billing-package-options')!;
const btnBillingPackage = document.getElementById('btn-billing-package') as HTMLButtonElement;
const btnBillingCancelPackage = document.getElementById('btn-billing-cancel-package') as HTMLButtonElement;
const billingConsumeLimit = document.getElementById('billing-consume-limit') as HTMLInputElement;
const btnBillingConsumeLimit = document.getElementById('btn-billing-consume-limit') as HTMLButtonElement;
const billingDeviceCount = document.getElementById('billing-device-count')!;
const billingDeviceList = document.getElementById('billing-device-list')!;
const billingRechargeState = document.getElementById('billing-recharge-state')!;
const billingRechargeMethodTitle = document.getElementById('billing-recharge-method-title')!;
const billingRechargeMethodDescription = document.getElementById('billing-recharge-method-description')!;
const billingRechargeForm = document.getElementById('billing-recharge-form') as HTMLFormElement;
const billingRechargeAccount = document.getElementById('billing-recharge-account') as HTMLInputElement;
const billingRechargeCustomTarget = document.getElementById('billing-recharge-custom-target')!;
const billingRechargeAmount = document.getElementById('billing-recharge-amount') as HTMLInputElement;
const btnBillingTopUpPackage = document.getElementById('btn-billing-top-up-package') as HTMLButtonElement;
const btnBillingRecharge = document.getElementById('btn-billing-recharge') as HTMLButtonElement;
const billingRechargeProgress = document.getElementById('billing-recharge-progress')!;
const billingRechargeProgressText = document.getElementById('billing-recharge-progress-text')!;
const billingRechargeProgressPercent = document.getElementById('billing-recharge-progress-percent')!;
const billingRechargeProgressBar = document.getElementById('billing-recharge-progress-bar')!;
const billingRechargePreview = document.getElementById('billing-recharge-preview')!;
const billingRechargePayer = document.getElementById('billing-recharge-payer')!;
const billingRechargeCardBalance = document.getElementById('billing-recharge-card-balance')!;
const billingRechargeTargetStatus = document.getElementById('billing-recharge-target-status')!;
const billingRechargeTargetBalance = document.getElementById('billing-recharge-target-balance')!;
type RechargeMethod = 'campus-card' | 'alipay' | 'wechat';
const billingRechargeMethodButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>('[data-recharge-method-target]'),
);
const btnBillingAlipayShowPayment = document.getElementById('btn-billing-alipay-show-payment') as HTMLButtonElement;
const btnBillingAlipayTransfer = document.getElementById('btn-billing-alipay-transfer') as HTMLButtonElement;
const btnBillingWechatContinue = document.getElementById('btn-billing-wechat-continue') as HTMLButtonElement;
const btnBillingWechatShowPayment = document.getElementById('btn-billing-wechat-show-payment') as HTMLButtonElement;
const alipayPaymentModal = document.getElementById('alipay-payment-modal')!;
const alipayPaymentQr = document.getElementById('alipay-payment-qr') as HTMLCanvasElement;
const alipayPaymentQrShell = document.getElementById('alipay-payment-qr-shell')!;
const alipayPaymentQrFallback = document.getElementById('alipay-payment-qr-fallback')!;
const alipayPaymentPayer = document.getElementById('alipay-payment-payer')!;
const alipayPaymentAmount = document.getElementById('alipay-payment-amount')!;
const alipayPaymentTarget = document.getElementById('alipay-payment-target')!;
const alipayPaymentModalStatus = document.getElementById('alipay-payment-modal-status')!;
const btnAlipayPaymentClose = document.getElementById('btn-alipay-payment-close') as HTMLButtonElement;
const btnAlipayPaymentCloseIcon = document.getElementById('btn-alipay-payment-close-icon') as HTMLButtonElement;
const btnAlipayPaymentCopy = document.getElementById('btn-alipay-payment-copy') as HTMLButtonElement;
const btnAlipayPaymentOpen = document.getElementById('btn-alipay-payment-open') as HTMLButtonElement;
const btnAlipayPaymentComplete = document.getElementById('btn-alipay-payment-complete') as HTMLButtonElement;
const wechatPaymentModal = document.getElementById('wechat-payment-modal')!;
const wechatPaymentQr = document.getElementById('wechat-payment-qr') as HTMLCanvasElement;
const wechatPaymentQrShell = document.getElementById('wechat-payment-qr-shell')!;
const wechatPaymentQrFallback = document.getElementById('wechat-payment-qr-fallback')!;
const wechatPaymentPayer = document.getElementById('wechat-payment-payer')!;
const wechatPaymentAmount = document.getElementById('wechat-payment-amount')!;
const wechatPaymentTarget = document.getElementById('wechat-payment-target')!;
const wechatPaymentModalStatus = document.getElementById('wechat-payment-modal-status')!;
const btnWechatPaymentClose = document.getElementById('btn-wechat-payment-close') as HTMLButtonElement;
const btnWechatPaymentCloseIcon = document.getElementById('btn-wechat-payment-close-icon') as HTMLButtonElement;
const btnWechatPaymentCopy = document.getElementById('btn-wechat-payment-copy') as HTMLButtonElement;
const btnWechatPaymentOpen = document.getElementById('btn-wechat-payment-open') as HTMLButtonElement;
const btnWechatPaymentComplete = document.getElementById('btn-wechat-payment-complete') as HTMLButtonElement;
const billingBindMac = document.getElementById('billing-bind-mac') as HTMLInputElement;
const btnBillingBindMac = document.getElementById('btn-billing-bind-mac') as HTMLButtonElement;
const billingPasswordForm = document.getElementById('billing-password-form') as HTMLFormElement;
const billingPasswordPolicy = document.getElementById('billing-password-policy')!;
const billingOldPassword = document.getElementById('billing-old-password') as HTMLInputElement;
const billingNewPassword = document.getElementById('billing-new-password') as HTMLInputElement;
const billingConfirmPassword = document.getElementById('billing-confirm-password') as HTMLInputElement;
const btnBillingPassword = document.getElementById('btn-billing-password') as HTMLButtonElement;
const billingQuestionsForm = document.getElementById('billing-questions-form') as HTMLFormElement;
const billingQuestionPassword = document.getElementById('billing-question-password') as HTMLInputElement;
const btnBillingQuestions = document.getElementById('btn-billing-questions') as HTMLButtonElement;
type BillingWorkbenchSection = 'upstreams' | 'overview' | 'records' | 'services' | 'recharge' | 'devices';
const billingWorkbenchSections: BillingWorkbenchSection[] = ['upstreams', 'overview', 'records', 'services', 'recharge', 'devices'];
const billingWorkbenchSectionSubtitles: Record<BillingWorkbenchSection, string> = {
  upstreams: '各上游账号的余额与流量',
  overview: '账户状态、在线会话与近期上网记录',
  records: '用量、账单与各类业务办理记录',
  services: '停复机、消费保护与套餐预约',
  recharge: '校园卡转入、支付宝与微信充值',
  devices: '无感认证设备与统一认证安全设置',
};
const billingSectionNavButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>('[data-billing-section-target]'),
);
const billingSectionShortcuts = Array.from(
  document.querySelectorAll<HTMLButtonElement>('[data-billing-section-shortcut]'),
);
const billingSectionPanels = Array.from(
  document.querySelectorAll<HTMLElement>('[data-billing-section]'),
);
const accountsList = document.getElementById('accounts-list')!;
const addAccountForm = document.getElementById('add-account-form') as HTMLFormElement;
const logsContent = document.getElementById('logs-content')!;
const btnClearLogs = document.getElementById('btn-clear-logs')!;
const btnExportLogs = document.getElementById('btn-export-logs')!;
const btnScrollLogs = document.getElementById('btn-scroll-logs')!;
let adapterRefreshPending: Promise<void> | null = null;
async function refreshNetworkAdapters() {
  if (!window.__TAURI__) return;
  if (adapterRefreshPending) return adapterRefreshPending;
  adapterRefreshPending = invoke<AdapterInventory>('get_network_adapters').then(inventory => networkExperience.renderInventory(inventory)).finally(() => { adapterRefreshPending = null; });
  return adapterRefreshPending;
}
const networkExperience = new NetworkExperience(async id => {
  const operation = configSyncQueue.catch(() => {}).then(async () => {
    await invoke('set_preferred_interface', { id });
    localStorage.setItem('bjut_preferred_interface', id);
  });
  configSyncQueue = operation;
  await operation;
}, async () => {
  await refreshNetworkAdapters();
  networkProgressView.markManualTrigger();
  try {
    await invoke('trigger_manual_check');
  } catch (error) {
    networkProgressView.clearManualTrigger();
    throw error;
  }
});
const loginProgressView = new LoginProgressView(async operationId => {
  await invoke('cancel_manual_login', { operationId });
  const modal = document.getElementById('security-modal');
  if (modal && !modal.classList.contains('hidden')) document.getElementById('btn-sec-cancel')?.click();
}, (summary, success) => log('登录反馈', summary, success === true ? 'success' : success === false ? 'error' : 'info'));
const btnRunDiagnostics = document.getElementById('btn-run-diagnostics') as HTMLButtonElement;
const btnCopyDiagnostics = document.getElementById('btn-copy-diagnostics') as HTMLButtonElement;
const adapterRepairPanel = document.getElementById('diagnostic-adapter-repair')!;
const adapterRepairMessage = document.getElementById('diagnostic-adapter-repair-message')!;
const btnRestartLgnAdapter = document.getElementById('btn-restart-lgn-adapter') as HTMLButtonElement;
const btnResetAllHealth = document.getElementById('btn-reset-all-health') as HTMLButtonElement;
const accountHealthList = document.getElementById('account-health-list')!;
const diagnosticProgress = document.getElementById('diagnostic-progress')!;
const diagnosticProgressVisibility = new AnimatedVisibility(diagnosticProgress);
const diagnosticProgressText = document.getElementById('diagnostic-progress-text')!;
const diagnosticProgressPercent = document.getElementById('diagnostic-progress-percent')!;
const diagnosticProgressBar = document.getElementById('diagnostic-progress-bar')!;
const logSearch = document.getElementById('log-search') as HTMLInputElement;
const logFilterCount = document.getElementById('log-filter-count')!;
const btnDiagnosticBundle = document.getElementById('btn-diagnostic-bundle') as HTMLButtonElement;
const networkProfilesList = document.getElementById('network-profiles-list')!;
const networkProfileModal = document.getElementById('network-profile-modal')!;
const networkProfileForm = document.getElementById('network-profile-form') as HTMLFormElement;
const settingUsageAlerts = document.getElementById('setting-usage-alerts') as HTMLInputElement;
const settingBalanceThreshold = document.getElementById('setting-balance-threshold') as HTMLInputElement;
const settingFlowThreshold = document.getElementById('setting-flow-threshold') as HTMLInputElement;
const settingAndroidNotifyNetworkStatus = document.getElementById('setting-android-notify-network-status') as HTMLInputElement;
const settingAndroidNotifyLoginResults = document.getElementById('setting-android-notify-login-results') as HTMLInputElement;
const settingAndroidNotifyUsageAlerts = document.getElementById('setting-android-notify-usage-alerts') as HTMLInputElement;
const settingAndroidNotifyBackgroundErrors = document.getElementById('setting-android-notify-background-errors') as HTMLInputElement;
const androidNotificationModeDescription = document.getElementById('android-notification-mode-description')!;
const permissionHealthGroup = document.getElementById('permission-health-group')!;
const permissionHealthList = document.getElementById('permission-health-list')!;
const permissionHealthSummary = document.getElementById('permission-health-summary')!;
const btnTogglePermissions = document.getElementById('btn-toggle-permissions') as HTMLButtonElement;
const permissionHealthToggleLabel = document.getElementById('permission-health-toggle-label')!;
const btnRefreshPermissions = document.getElementById('btn-refresh-permissions') as HTMLButtonElement;
const settingAutoLogin = document.getElementById('setting-auto-login') as HTMLInputElement;
const settingWifiChangeDetect = document.getElementById('setting-wifi-change-detect') as HTMLInputElement;
const settingAutostart = document.getElementById('setting-autostart') as HTMLInputElement;
const settingCheckInterval = document.getElementById('setting-check-interval') as HTMLInputElement;
let settingLogLevel: CustomSelect;
let settingTheme: CustomSelect;
let settingAccentColor: CustomSelect;
let settingColorMode: CustomSelect;
let overrideAccountSelect: CustomSelect;
let overrideMethodSelect: CustomSelect;
let settingUpdateChannel: CustomSelect;
let settingUpdateCheckInterval: CustomSelect | null = null;
const settingAutoCheckUpdates = document.getElementById('setting-auto-check-updates') as HTMLInputElement | null;
let settingVpnCompatibility: CustomSelect;
let settingAuthStack: CustomSelect;
let settingAndroidNotificationMode: CustomSelect;
let routerLogsAvailable = false;
let networkProfileProtocolSelect: CustomSelect;
let networkProfileAccountSelect: CustomSelect;
let billingAccountSelect: CustomSelect;
let billingRechargeCardAccountSelect: CustomSelect;
let billingRechargeTargetAccountSelect: CustomSelect;
let billingRecordKindSelect: CustomSelect;
let billingRecordYearSelect: CustomSelect;
let billingRecordPageSizeSelect: CustomSelect;
let billingQuestionSelects: CustomSelect[] = [];
const BILLING_PAGE_SIZE_OPTIONS = [10, 20, 25, 50, 100].map(value => ({ value: String(value), text: `每页 ${value} 条` }));
let billingCenterData: BillingCenterData | null = null;
let activeRechargeMethod: RechargeMethod = 'campus-card';
let activeAlipayPayment: ActiveAlipayPayment | null = null;
let activeWechatPayment: ActiveWechatPayment | null = null;
let activeWechatRelaySession: WechatRelaySession | null = null;
let activeWechatRelaySessionPromise: Promise<WechatRelaySession> | null = null;
let alipayPaymentModalReturnFocus: HTMLElement | null = null;
let wechatPaymentModalReturnFocus: HTMLElement | null = null;
let alipayCompletionBusy = false;
let alipayExternalHandoffAt = 0;
let alipayAutomaticCheckTimer: number | null = null;
let alipayAutomaticCheckCount = 0;
let alipayTransferPreparationRetryCount = 0;
let alipayArrivalReady = false;
let alipayReturnPromptShown = false;
let wechatCompletionBusy = false;
let wechatExternalHandoffAt = 0;
let wechatLastAutomaticCheckAt = 0;
let wechatAutomaticCheckTimer: number | null = null;
let wechatAutomaticCheckCount = 0;
let wechatReturnPromptShown = false;
let billingRecordQueryStates: Partial<Record<BillingRecordKind, BillingRecordQueryState>> = {};
let billingRecordQueryBusy = false;
let billingCenterLoading = false;
let billingViewGeneration = 0;
let selectedBillingPackageId = '';
let effectiveNextBillingPackageId = '';
let hasDistinctBillingPackageReservation = false;
let billingAccountFollowsDefault = true;
let rechargePayerFollowsBilling = true;
let rechargeTargetFollowsPayer = true;
let portalUserInfoCache: UserInfo | null = null;
let dashboardLayout: DashboardLayoutController | null = null;
let flowCardModeOverride: FlowCardDisplayMode | null = null;
let activeBillingWorkbenchSection: BillingWorkbenchSection = 'overview';
let campusAccountDiscoveryPromise: Promise<void> | null = null;
const discovery = new AccountDiscovery();
const FIRST_LAUNCH_ACCOUNT_DISCOVERY_KEY = 'bjut_first_launch_account_discovery_pending';
const DISMISSED_DISCOVERED_ACCOUNT_KEY = 'bjut_dismissed_discovered_account';
const UNIFIED_AUTH_PASSWORD_POLICY: BillingPasswordPolicy = {
  minLength: 12,
  maxLength: 16,
  requireUppercase: true,
  requireLowercase: true,
  requireDigit: true,
  requireSpecial: true,
};

// Add Modal
const addModal = document.getElementById('add-modal')!;
const btnShowAdd = document.getElementById('btn-show-add')!;
const btnCancelAdd = document.getElementById('btn-cancel-add')!;
const addAccPassword = document.getElementById('acc-password') as HTMLInputElement;

// Edit Modal
const editModal = document.getElementById('edit-modal')!;
const editAccountForm = document.getElementById('edit-account-form') as HTMLFormElement;
const btnCancelEdit = document.getElementById('btn-cancel-edit')!;
const editAccIndex = document.getElementById('edit-acc-index') as HTMLInputElement;
const editAccUsername = document.getElementById('edit-acc-username') as HTMLInputElement;
const editAccPassword = document.getElementById('edit-acc-password') as HTMLInputElement;

// State

let currentNetworkState = NetworkState.Checking;
let currentLoginType = LoginType.Unknown;
let autoLoginEnabled = localStorage.getItem('bjut_auto_login') === 'true';
let checkInterval = parseInt(localStorage.getItem('bjut_check_interval') || '15', 10);
let isLoggingIn = false;
let isChecking = false;
let accountHealthCache = new Map<string, AccountHealth>();
let lastDiagnosticReport: DiagnosticReport | null = null;
let networkProfilesCache: NetworkProfile[] = [];
let routerWorkbench: RouterWorkbench | undefined;
let networkEventDebounce: number | null = null;
let userInfoRequestId = 0;
let userInfoLoading = false;
let userInfoRefreshPending = false;
let userInfoRefreshForce = false;

// New state for split check loops
let lastKnownIp = '';
let wifiChangeTimer: number | null = null;
let wifiChangeDetectEnabled = localStorage.getItem('bjut_wifi_change_detect') !== 'false';
let connectivityTimer: number | null = null;
let secondsToNextCheck = 0;
let countdownInterval: number | null = null;
let isLoopSuspended = false;

async function restoreRecoverableRecharges() {
  if (!window.__TAURI__) return;
  const transactions = await invoke<RecoverableRecharge[]>('get_recoverable_recharges');
  const alipay = transactions.find(item => item.method === 'alipay'
    && ['orderCreated', 'handedOff', 'paymentConfirmed'].includes(item.stage)
    && isTrustedAlipayPaymentUrl(item.paymentUrl));
  if (alipay) {
    rememberActiveAlipayPayment({
      recoveryId: alipay.id,
      paymentUrl: alipay.paymentUrl,
      payerAccount: alipay.payerAccount,
      targetAccount: alipay.targetAccount,
      amount: alipay.amount,
      cardBalanceBefore: alipay.cardBalanceBefore,
    });
    restoreRechargeForm(alipay, 'alipay');
    if (alipay.stage === 'paymentConfirmed') {
      setAlipayArrivalReady(true);
      scheduleAlipayAutomaticCompletionCheck(800);
    }
  }
  const wechat = transactions.find(item => item.method === 'wechat'
    && ['orderCreated', 'handedOff', 'paymentConfirmed'].includes(item.stage)
    && item.paymentId
    && isTrustedWechatLaunchUrl(item.paymentUrl));
  if (wechat) {
    rememberActiveWechatPayment({
      paymentId: wechat.paymentId,
      launchUrl: wechat.paymentUrl,
      payerAccount: wechat.payerAccount,
      targetAccount: wechat.targetAccount,
      amount: wechat.amount,
      cardBalanceBefore: wechat.cardBalanceBefore,
    });
    restoreRechargeForm(wechat, 'wechat');
  }
  const uncertain = transactions.find(item => item.stage === 'unknown' || item.stage === 'transferSubmitted');
  if (uncertain) {
    billingRechargeState.textContent = `检测到一笔结果待核对的充值：${uncertain.payerAccount} → ${uncertain.targetAccount}，${uncertain.amount} 元。请先查询余额和记录，不要创建重复订单。`;
    log('计费', `已恢复待核对充值 ${uncertain.id}：${uncertain.note || uncertain.stage}`, 'error');
  } else if (alipay || wechat) {
    billingRechargeState.textContent = '已从安全存储恢复未完成的支付订单，可继续原订单或核对到账。';
    log('计费', '已恢复未完成的充值订单', 'info');
  }
}

function restoreRechargeForm(transaction: RecoverableRecharge, method: RechargeMethod) {
  const payerExists = availableBillingAccounts().some(account => account.user === transaction.payerAccount);
  if (payerExists) {
    billingRechargeCardAccountSelect.setValue(transaction.payerAccount);
  }
  rechargePayerFollowsBilling = transaction.payerAccount === selectedBillingAccountUser();
  const targetExists = availableBillingAccounts().some(account => account.user === transaction.targetAccount);
  billingRechargeTargetAccountSelect.setValue(targetExists ? transaction.targetAccount : '__custom__');
  rechargeTargetFollowsPayer = transaction.targetAccount === transaction.payerAccount;
  syncRechargeTargetAccountInput();
  billingRechargeAccount.value = transaction.targetAccount;
  billingRechargeAmount.value = transaction.amount;
  activateRechargeMethod(method);
  updateTopUpPackageAction();
}

// Initialize
async function init() {
  applyConfiguredUiText();

  // Instantiate Custom Selects
  overrideAccountSelect = new CustomSelect('override-account');
  overrideMethodSelect = new CustomSelect('override-method');
  settingTheme = new CustomSelect('setting-theme');
  settingAccentColor = new CustomSelect('setting-accent-color');
  settingColorMode = new CustomSelect('setting-color-mode');
  settingUpdateChannel = new CustomSelect('setting-update-channel');
  settingUpdateCheckInterval = document.getElementById('setting-update-check-interval')
    ? new CustomSelect('setting-update-check-interval')
    : null;
  settingLogLevel = new CustomSelect('setting-log-level');
  settingLogLevel.setOptions([...LOG_LEVELS]);
  settingVpnCompatibility = new CustomSelect('setting-vpn-compatibility');
  settingAuthStack = new CustomSelect('setting-auth-stack');
  settingAndroidNotificationMode = new CustomSelect('setting-android-notification-mode');
  networkProfileProtocolSelect = new CustomSelect('network-profile-protocol');
  networkProfileAccountSelect = new CustomSelect('network-profile-account');
  billingAccountSelect = new CustomSelect('billing-account-select');
  billingRechargeCardAccountSelect = new CustomSelect('billing-recharge-card-account');
  billingRechargeTargetAccountSelect = new CustomSelect('billing-recharge-target-account');
  billingRecordKindSelect = new CustomSelect('billing-record-kind');
  billingRecordYearSelect = new CustomSelect('billing-record-year-filter');
  billingRecordPageSizeSelect = new CustomSelect('billing-record-page-size');
  billingQuestionSelects = [1, 2, 3].map(index => new CustomSelect(`billing-question-${index}`));
  const currentYear = new Date().getFullYear();
  billingRecordYearSelect.setOptions(Array.from({ length: 10 }, (_, index) => {
    const year = String(currentYear - index);
    return { value: year, text: `${year} 年` };
  }));
  billingRecordYearSelect.setValue(String(currentYear));
  billingRecordKindSelect.addEventListener('change', () => {
    syncBillingRecordControls();
    renderBillingRecords();
  });
  billingRecordPageSizeSelect.addEventListener('change', () => {
    if (!billingCenterData) return;
    const state = currentBillingRecordQueryState();
    state.pageSize = Number.parseInt(billingRecordPageSizeSelect.value || '10', 10);
    if (state.queried) void queryBillingRecords(1);
    else renderBillingRecords();
  });
  billingAccountSelect.addEventListener('change', () => {
    const generation = ++billingViewGeneration;
    if (getBillingSource() === 'router') {
      billingCenterData = null;
      billingRecordQueryStates = {};
      currentBillingSessionUser = '';
      resetBillingCenterForSelectedAccount();
      const bridge = getRouterBillingBridge();
      if (bridge) {
        billingCenterLoading = true;
        btnRefreshBillingCenter.disabled = true;
        billingAccountSelect.setDisabled(true);
        setBillingRecordQueryBusy(true);
        updateBillingRefreshProgress(2, true);
        let completed = false;
        void bridge.selectAccount(billingAccountSelect.value)
          .then(() => { if (generation === billingViewGeneration) completed = true; })
          .catch(error => {
            if (generation !== billingViewGeneration) return;
            billingCenterMessage.textContent = `路由器计费数据读取失败：${String(error)}`;
            syncBillingCenterMessageVisibility();
          })
          .finally(() => {
            if (generation !== billingViewGeneration) return;
            btnRefreshBillingCenter.disabled = false;
            billingAccountSelect.setDisabled(false);
            if (completed) finishBillingRefreshProgress();
            else updateBillingRefreshProgress(0, false);
            setBillingRecordQueryBusy(false);
            billingCenterLoading = false;
          });
      }
      return;
    }
    billingAccountFollowsDefault = billingSelectionKey() === defaultBillingAccountUser();
    currentBillingSessionUser = '';
    billingCenterData = null;
    billingRecordQueryStates = {};
    if (rechargePayerFollowsBilling) {
      const user = selectedBillingAccountUser();
      const account = availableBillingAccounts().some(account => account.user === user) ? user : defaultBillingAccountUser();
      billingRechargeCardAccountSelect.setValue(account);
      if (rechargeTargetFollowsPayer) {
        billingRechargeTargetAccountSelect.setValue(account || '__custom__');
        syncRechargeTargetAccountInput();
      }
    }
    resetBillingCenterForSelectedAccount();
    syncStandaloneBillingSecurity();
    updateTopUpPackageAction();
    void refreshBillingCenterData();
  });
  billingRechargeCardAccountSelect.addEventListener('change', () => {
    const payerAccount = selectedRechargePayerAccount();
    rechargePayerFollowsBilling = payerAccount === selectedBillingAccountUser();
    rechargeTargetFollowsPayer = true;
    billingRechargeTargetAccountSelect.setValue(payerAccount || '__custom__');
    syncRechargeTargetAccountInput();
    setVisible(billingRechargePreview, false);
    billingRechargeState.textContent = payerAccount
      ? `校园卡与默认网费目标均已切换为 ${payerAccount}；如需为他人充值，可再修改目标账户。`
      : '当前没有可用的校园卡账户。';
    updateTopUpPackageAction();
  });
  billingRechargeTargetAccountSelect.addEventListener('change', () => {
    rechargeTargetFollowsPayer = billingRechargeTargetAccountSelect.value === selectedRechargePayerAccount();
    syncRechargeTargetAccountInput();
    setVisible(billingRechargePreview, false);
    updateTopUpPackageAction();
  });
  billingRechargeAccount.addEventListener('input', updateTopUpPackageAction);
  syncStandaloneBillingSecurity();

  renderIcons();
  headerMenus = setupHeaderOverflowMenus({
    renderIcons,
    onLogSearchToggle: open => {
      if (open) {
        virtualLogs.setActive(true);
      }
      syncLogHeaderIndicators(virtualLogs.getStateSummary());
    },
    onLogSessionChange: session => {
      virtualLogs.setSession(session);
    },
    onLogLevelChange: level => {
      virtualLogs.setLevel(level);
    },
  });
  virtualLogs.setup({
    logsContent,
    scroller: getLogsScroller(),
    scrollButton: btnScrollLogs,
    scrubberTrack: document.getElementById('logs-scrubber-track'),
    scrubberThumb: document.getElementById('logs-scrubber-thumb'),
    scrubberTooltip: document.getElementById('logs-scrubber-tooltip'),
    searchInput: logSearch,
    filterCountElement: logFilterCount,
    loadHistory: () => (window.__TAURI__ ? invoke<AppLogEntry[]>('get_logs') : Promise.resolve([])),
    onStateChange: summary => {
      syncLogHeaderIndicators(summary);
    },
    onModuleFilter: moduleName => {
      headerMenus?.setLogSearchOpen(Boolean(moduleName), false);
    },
    onSourceChange: source => {
      headerMenus?.setLogSourceMode(source, routerLogsAvailable);
    },
    isAnimationBusy: isLiquidNavAnimating,
    whenAnimationIdle: whenLiquidNavSettled,
  });
  document.getElementById('btn-clear-log-module')?.addEventListener('click', () => {
    const activeMod = virtualLogs.getStateSummary().activeModule;
    if (activeMod && logSearch.value.trim() === activeMod) {
      logSearch.value = '';
    }
    virtualLogs.filterByModule('');
    headerMenus?.syncLogHeaderState();
  });
  document.getElementById('btn-logs-source-toggle')?.addEventListener('click', () => {
    if (!routerLogsAvailable) return;
    const next = virtualLogs.getSourceMode() === 'router' ? 'local' : 'router';
    virtualLogs.setSourceMode(next);
    headerMenus?.setLogSourceMode(next, routerLogsAvailable);
    if (next === 'router') {
      void routerWorkbench?.refreshLogs();
    }
  });
  syncLogHeaderIndicators(virtualLogs.getStateSummary());
  setupNativeShellGuard({
    onFindShortcut: () => {
      const logsPage = document.getElementById('logs');
      if (!logsPage?.classList.contains('active')) {
        return false;
      }
      headerMenus?.setLogSearchOpen(true, true);
      return true;
    },
  });
  setupDesktopContextMenu({
    getActivePage: () => document.querySelector('#main-content > .page.active')?.id || 'dashboard',
    triggerNetworkCheck: () => {
      document.getElementById('btn-manual-update')?.click();
    },
    openPage: pageId => activatePage(pageId),
    openLogs: () => activatePage('logs'),
    exportLogs: () => btnExportLogs.click(),
    openSearchLogs: () => {
      activatePage('logs');
      headerMenus?.setLogSearchOpen(true, true);
    },
    runDiagnostics: () => {
      activatePage('diagnostics');
      void runDiagnostics();
    },
    copyDiagnosticReport: () => btnCopyDiagnostics.click(),
    hasDiagnosticReport: () => Boolean(lastDiagnosticReport),
    openBillingCenter: () => {
      activatePage('billing-center', 'dashboard');
      if (!billingCenterData) void refreshBillingCenterData();
    },
    openAddAccount: () => {
      activatePage('accounts');
      resetSensitivePasswordInput(addAccPassword);
      addModal.classList.remove('hidden');
    },
    runPrimaryPageAction: pageId => {
      if (pageId === 'dashboard') {
        document.getElementById('btn-manual-update')?.click();
        return;
      }
      if (pageId === 'billing-center') {
        btnRefreshBillingCenter.click();
        return;
      }
      if (pageId === 'accounts') {
        btnShowAdd.click();
        return;
      }
      if (pageId === 'diagnostics') {
        btnRunDiagnostics.click();
        return;
      }
      if (pageId === 'logs') {
        btnExportLogs.click();
        return;
      }
      if (pageId === 'settings') {
        document.getElementById('btn-check-update')?.click();
      }
    },
    getLogEntryByIndex: index => virtualLogs.getEntryByIndex(index),
    filterLogsByModule: moduleName => {
      activatePage('logs');
      headerMenus?.setLogSearchOpen(true, false);
      virtualLogs.filterByModule(moduleName);
    },
    copyAllFilteredLogs: async () => {
      await virtualLogs.ensureLoaded();
      const text = virtualLogs.formatFilteredLogsText();
      if (!text.trim()) {
        showShellToast('当前没有可复制的日志');
        return;
      }
      await writeTextToClipboard(text);
      showShellToast('已复制全部筛选日志');
    },
    writeClipboard: writeTextToClipboard,
    readClipboard: async () => (await readTextFromClipboard()) ?? '',
    notify: message => showShellToast(message),
  });
  settingAutoLogin.checked = autoLoginEnabled;
  settingWifiChangeDetect.checked = wifiChangeDetectEnabled;
  settingCheckInterval.value = checkInterval.toString();
  if (settingBalanceThreshold && localStorage.getItem('bjut_balance_alert_threshold') !== null) {
    settingBalanceThreshold.value = String(Math.max(0, parseFloat(localStorage.getItem('bjut_balance_alert_threshold') || '10') || 0));
  }
  if (settingFlowThreshold && localStorage.getItem('bjut_flow_alert_threshold') !== null) {
    settingFlowThreshold.value = String(Math.max(0, parseFloat(localStorage.getItem('bjut_flow_alert_threshold') || '5') || 0));
  }
  syncSettingInputDisplays();

  // Handle autostart and quit element visibility and status
  if (!window.__TAURI__) {
    document.getElementById('setting-autostart-item')?.style.setProperty('display', 'none');
    document.getElementById('setting-quit-item')?.style.setProperty('display', 'none');
  } else {
    if (IS_ANDROID) {
      document.getElementById('setting-autostart-item')?.style.setProperty('display', 'none');
    } else {
      import('@tauri-apps/plugin-autostart').then(async ({ isEnabled }) => {
        try {
          settingAutostart.checked = await isEnabled();
        } catch (e) {
          console.warn('Failed to query autostart status:', e);
        }
      });
    }
  }

  // Initialize selectors values
  settingTheme.value = normalizeAppTheme(localStorage.getItem('bjut_theme'));
  settingAccentColor.value = normalizeAccentColor(localStorage.getItem('bjut_accent_color'));
  settingColorMode.value = normalizeAppearanceColorMode(localStorage.getItem('bjut_color_mode'));
  settingLogLevel.value = recognizedLogLevel(localStorage.getItem('bjut_log_level')) ?? 'info';
  settingAuthStack.value = localStorage.getItem('bjut_auth_stack') || 'auto';
  settingVpnCompatibility.value = localStorage.getItem('bjut_vpn_compatibility') || 'high';
  settingUpdateChannel.value = localStorage.getItem('bjut_update_channel') || 'release';
  if (settingAutoCheckUpdates) {
    settingAutoCheckUpdates.checked = localStorage.getItem('bjut_auto_check_updates') !== 'false';
  }
  if (settingUpdateCheckInterval) {
    settingUpdateCheckInterval.value = normalizeUpdateCheckInterval(localStorage.getItem('bjut_update_check_interval'));
  }
  syncSettingsOverviewSummaries();
  if (window.__TAURI__) {
    void invoke<UpdateTarget>('get_update_target')
      .then(target => {
        const versionLabel = document.getElementById('app-version');
        if (versionLabel) versionLabel.textContent = `v${target.currentVersion}`;
        const buildTime = document.querySelector<HTMLTimeElement>('#app-build-time');
        if (buildTime && isBuildTimestamp(target.currentBuildTimestamp)) {
          buildTime.dateTime = new Date(target.currentBuildTimestamp * 1000).toISOString();
          buildTime.textContent = formatBuildTimestamp(target.currentBuildTimestamp);
        }
        syncSettingsOverviewSummaries();
      })
      .catch(error => console.warn('Failed to query application version:', error));
  }
  
  setupNavigation();
  setupPageHeaders();
  setupBasicModals();
  setupPressFeedback();
  setupScrollLayout();
  overscrollBounce = setupOverscrollBounce();
  setupDisclosureMotion();
  setupSwitchDrag();
  dashboardLayout = setupDashboardLayout({
    onHiddenChange: (id, hidden) => {
      if (id === 'override-options') {
        const enabled = !hidden;
        localStorage.setItem('bjut_more_options', String(enabled));
        const settingMore = document.getElementById('setting-more-options') as HTMLInputElement | null;
        if (settingMore) settingMore.checked = enabled;
      }
    },
  });
  renderDashboardTrafficCards();
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && dashboardLayout?.exitEditMode()) {
      event.preventDefault();
    }
  });
  onBillingSourceChange(source => applyBillingSource(source));
  setRouterBillingProgressListener((percent,message)=>{
    if(getBillingSource()!=='router' || !billingCenterLoading)return;
    updateBillingRefreshProgress(percent,true);billingCenterMessage.textContent=message;syncBillingCenterMessageVisibility();
  });
  setRouterBillingDataListener(data => {
    if (getBillingSource() === 'router') renderBillingCenterData(data);
  });
  routerWorkbench = setupRouterControl(
    () => accountsCache,
    message => log('路由协作', message),
    customConfirm,
    {
      onLogsAvailabilityChange: available => {
        routerLogsAvailable = available;
        if (!available && virtualLogs.getSourceMode() === 'router') {
          virtualLogs.setSourceMode('local');
        }
        headerMenus?.setLogSourceMode(virtualLogs.getSourceMode(), available);
      },
      onRouterLogsUpdated: (text, err) => {
        const entries = err
          ? [{
            time: new Date().toLocaleTimeString(),
            module: '路由器',
            message: err,
            type: 'error' as const,
          }]
          : parseRouterLogLines(text);
        virtualLogs.setRouterEntries(entries);
      },
      onDashboardWidgetAvailabilityChange: (id, available) => {
        dashboardLayout?.setWidgetAvailable(id, available);
      },
      onLocalHeadingVisibilityChange: visible => {
        dashboardLayout?.setLocalHeadingVisible(visible);
      },
    },
  );
  setupEventListeners();
  setupTrayPreferences(syncConfigToRust);
  setupDeviceUsage(syncConfigToRust);
  setupAdvancedDiagnostics();
  setupQuickActions(activatePage);
  document.getElementById('setting-prefer-flow')!.addEventListener('change',async event=>{const input=event.target as HTMLInputElement;const previous=localStorage.getItem('bjut_prefer_remaining_flow');input.disabled=true;localStorage.setItem('bjut_prefer_remaining_flow',String(input.checked));try{await syncConfigToRust();}catch{localStorage.setItem('bjut_prefer_remaining_flow',previous||'false');input.checked=previous==='true';}finally{input.disabled=false;}});
  window.addEventListener('usage-preferences', updateUsagePreferences);
  updateUsagePreferences();
  document.getElementById('setting-traffic-monitor')!.addEventListener('change',async event=>{
    const input=event.target as HTMLInputElement, previous=localStorage.getItem('bjut_traffic_monitor_enabled'); input.disabled=true;
    localStorage.setItem('bjut_traffic_monitor_enabled',String(input.checked));
    try{await syncConfigToRust();window.dispatchEvent(new Event('usage-preferences'));}
    catch{localStorage.setItem('bjut_traffic_monitor_enabled',previous||'false');input.checked=previous==='true';}
    finally{input.disabled=false;}
  });
  document.querySelectorAll<HTMLInputElement>('input[name="setting-traffic-scope"]').forEach(input=>input.addEventListener('change',async()=>{
    const previous=localStorage.getItem('bjut_traffic_monitor_scope')||'local';
    localStorage.setItem('bjut_traffic_monitor_scope',input.value);
    try{await syncConfigToRust();window.dispatchEvent(new Event('usage-preferences'));}
    catch{localStorage.setItem('bjut_traffic_monitor_scope',previous);updateUsagePreferences();}
  }));
  document.querySelectorAll<HTMLInputElement>('[data-usage-retention]').forEach(input=>input.addEventListener('change',async()=>{
    const numeric = Number(input.value);
    if(!Number.isFinite(numeric) || !input.checkValidity()){updateUsagePreferences();return;}
    const previous=getUsageRetention(),next={...previous,[input.dataset.usageRetention!]:numeric};
    localStorage.setItem('bjut_traffic_retention',JSON.stringify(next));
    try{await syncConfigToRust();window.dispatchEvent(new Event('usage-preferences'));}catch{localStorage.setItem('bjut_traffic_retention',JSON.stringify(previous));}updateUsagePreferences();
  }));
  setupSettingsRowInteractions();
  const onboarding=setupOnboarding({accounts:()=>accountsCache.length,navigate:(page,opts)=>activatePage(page,undefined,opts),android:IS_ANDROID,desktop:!IS_ANDROID});
  setupEventDrivenNetworkDetection();
  renderAccounts();
  renderNetworkProfiles();

  // Register triggerAutoLogin globally for eval call from Rust
  window.triggerAutoLogin = () => {
    log('系统', '收到系统底层网络连通事件触发 (Eval)');
    if (autoLoginEnabled && !isLoggingIn) {
      manualLogin();
    }
  };

  const startupFailures: string[] = [];
  const runStartupTask = async (label: string, task: () => Promise<unknown>) => {
    try {
      await task();
    } catch (error) {
      const detail = `${label}失败：${String(error)}`;
      startupFailures.push(detail);
      console.error(detail, error);
      log('启动', detail, 'error');
    }
  };
  const loadStartupConfig = async () => {
    if (!await loadConfigFromRust()) throw new Error('无法读取安全存储或应用配置');
  };
  const showStartupFailures = async () => {
    if (startupFailures.length === 0) return;
    const detail = startupFailures.splice(0).join('\n');
    await customAlert(
      `应用已启动，但部分初始化任务未完成。网络事件监听与其他任务已分别尝试，不会因单项失败全部停用。\n\n${detail}`,
      '启动未完全成功',
    );
  };

  await revealAppWindow();
  const tosAccepted = localStorage.getItem('bjut_tos_accepted') === 'true';
  if (!tosAccepted) {
    const tosModal = document.getElementById('tos-modal')!;
    tosModal.classList.remove('hidden');
    
    document.getElementById('btn-tos-agree')!.addEventListener('click', async () => {
      localStorage.setItem('bjut_tos_accepted', 'true');
      localStorage.setItem(FIRST_LAUNCH_ACCOUNT_DISCOVERY_KEY, 'true');
      tosModal.classList.add('hidden');
      log('系统', '已同意用户协议与隐私政策');
      
      // Request foreground permissions
      if (window.__TAURI__) {
        // Event channels are registered before storage and recovery work, and
        // each startup task is isolated so one failure cannot suppress another.
        await runStartupTask('事件监听注册', listenToRustEvents);
        await runStartupTask('前台权限申请', async () => {
          if (IS_ANDROID && window.AndroidBridge) {
            window.AndroidBridge.requestForegroundPermissions();
          } else if (IS_ANDROID) {
            await invoke('request_foreground_permissions');
          }
          if (IS_ANDROID) log('系统', '已申请前台网络定位相关权限');
        });
        // Load the secure backend configuration before the first sync so accepting the
        // terms cannot overwrite an existing account set with the empty WebView cache.
        await runStartupTask('安全配置加载', loadStartupConfig);
        await runStartupTask('充值恢复', restoreRecoverableRecharges);
        if (window.AndroidBridge && autoLoginEnabled) {
          window.AndroidBridge.startKeepAliveService();
        }
        log('系统', '应用启动');
        await showStartupFailures();
        onboarding.start();
        scheduleAutoUpdateCheck();
      } else {
        startWifiChangeCheckLoop();
        startConnectivityCheckLoop();
        log('系统', '应用启动');
        onboarding.start();
      }
    });
    
    document.getElementById('btn-tos-disagree')!.addEventListener('click', async () => {
      if (window.__TAURI__) {
        try {
          await invoke('exit_app');
        } catch (error) {
          console.error('Failed to exit after declining the terms:', error);
          await customAlert(`无法完全退出应用：${String(error)}`, '退出失败');
        }
      } else {
        window.close();
      }
    });
  } else {
    // Already accepted
    if (window.__TAURI__) {
      await runStartupTask('事件监听注册', listenToRustEvents);
      if (IS_ANDROID) {
        await runStartupTask('前台权限申请', async () => {
          if (window.AndroidBridge) {
            window.AndroidBridge.requestForegroundPermissions();
          } else {
            await invoke('request_foreground_permissions');
          }
        });
      }
      await runStartupTask('安全配置加载', loadStartupConfig);
      await runStartupTask('充值恢复', restoreRecoverableRecharges);
      log('系统', '应用启动');
      if (window.AndroidBridge) {
        if (autoLoginEnabled) {
          window.AndroidBridge.startKeepAliveService();
          log('系统', '后台保活服务已启动');
        } else {
          window.AndroidBridge.stopKeepAliveService();
        }
      }
      scheduleAutoUpdateCheck();
    } else {
      startWifiChangeCheckLoop();
      startConnectivityCheckLoop();
      log('系统', '应用启动');
    }
  }
  await finishAppLaunch();
  if (window.__TAURI__) {
    const warmUpLogs = () => {
      void virtualLogs.ensureLoaded();
    };
    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout?: number }) => number;
    };
    if (typeof idleWindow.requestIdleCallback === 'function') {
      idleWindow.requestIdleCallback(warmUpLogs, { timeout: 1800 });
    } else {
      window.setTimeout(warmUpLogs, 1500);
    }
  }
  await showStartupFailures();
  if(tosAccepted)onboarding.start();
}

function formatHealthTime(value: string | null): string {
  if (!value) return '暂无记录';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function formatCooldown(seconds: number): string {
  if (seconds <= 0) return '可正常尝试';
  if (seconds < 60) return `${seconds} 秒后重试`;
  const minutes = Math.ceil(seconds / 60);
  return minutes < 60 ? `${minutes} 分钟后重试` : `${Math.ceil(minutes / 60)} 小时后重试`;
}

function accountHealthLabel(status: AccountHealth['status']): string {
  if (status === 'needs_attention') return '需处理';
  if (status === 'cooling_down') return '冷却中';
  if (status === 'degraded') return '待观察';
  return '正常';
}

function setAccountHealth(items: AccountHealth[]) {
  accountHealthCache = new Map(items.map(item => [item.user, item]));
  updateAccountHealthBadges();
  renderAccountHealthPanel();
}

function updateAccountHealthBadges() {
  accountsList.querySelectorAll<HTMLElement>('.account-item').forEach(item => {
    const user = item.querySelector('.account-user h4')?.textContent || '';
    const health = accountHealthCache.get(user);
    const badge = item.querySelector<HTMLElement>('.account-health-badge');
    const detail = item.querySelector<HTMLElement>('.account-health-inline small');
    if (!badge || !detail) return;
    if (!health) {
      badge.className = 'account-health-badge healthy';
      badge.textContent = '正常';
      detail.textContent = '暂无失败记录';
      detail.title = '';
      return;
    }
    badge.className = `account-health-badge ${health.status}`;
    badge.textContent = accountHealthLabel(health.status);
    detail.textContent = health.consecutiveFailures > 0
      ? `${formatCooldown(health.cooldownSeconds)} · 失败 ${health.consecutiveFailures} 次`
      : '暂无失败记录';
    detail.title = health.lastFailureReason || '';
  });
}

let previousUnhealthyAccounts: string | null = null;

function renderAccountHealthPanel() {
  accountHealthList.innerHTML = '';
  const items = Array.from(accountHealthCache.values());
  const unhealthy = items.filter(item => item.status !== 'healthy');
  const signature = unhealthy.map(item => `${item.user}:${item.status}`).sort().join('|');
  const panel = document.getElementById('account-health-panel') as HTMLDetailsElement;
  if (signature !== previousUnhealthyAccounts) panel.open = unhealthy.length > 0;
  previousUnhealthyAccounts = signature;
  document.getElementById('account-health-summary')!.textContent = unhealthy.length
    ? `${unhealthy.length} 个账号需关注` : items.length ? `${items.length} 个账号正常` : '暂无账号';
  if (items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'diagnostic-empty';
    empty.textContent = '暂无账号';
    accountHealthList.appendChild(empty);
    return;
  }
  items.forEach(item => {
    const row = document.createElement('div');
    row.className = 'account-health-row';
    const info = document.createElement('div');
    info.className = 'account-health-info';
    const title = document.createElement('div');
    title.className = 'account-health-title';
    const user = document.createElement('strong');
    user.textContent = item.user;
    const badge = document.createElement('span');
    badge.className = `account-health-badge ${item.status}`;
    badge.textContent = accountHealthLabel(item.status);
    title.append(user, badge);
    const metaRow = document.createElement('div');
    metaRow.className = 'meta-chip-row';
    for (const chipText of [
      formatCooldown(item.cooldownSeconds),
      `连续失败 ${item.consecutiveFailures} 次`,
    ]) {
      const chip = document.createElement('span');
      chip.className = 'meta-chip';
      chip.textContent = chipText;
      metaRow.append(chip);
    }
    info.append(title, metaRow);
    if (item.lastFailureReason) {
      const reason = document.createElement('small');
      reason.className = 'account-health-reason';
      reason.textContent = `最近失败：${item.lastFailureReason}`;
      info.append(reason);
    }
    info.title = `最近成功：${formatHealthTime(item.lastSuccess)}；最近失败：${formatHealthTime(item.lastFailure)}`;
    const reset = document.createElement('button');
    reset.className = 'btn btn-secondary btn-sm action-reset-health';
    reset.dataset.user = item.user;
    reset.textContent = '解除';
    reset.disabled = item.status === 'healthy' && item.consecutiveFailures === 0;
    row.append(info, reset);
    accountHealthList.appendChild(row);
  });
}

async function refreshAccountHealth() {
  if (!window.__TAURI__) return;
  try {
    setAccountHealth(await invoke<AccountHealth[]>('get_account_health'));
  } catch (error) {
    console.error('Failed to load account health:', error);
  }
}

async function refreshCredentialStorageHealth() {
  if (!window.__TAURI__) return;
  const backend = document.getElementById('credential-health-backend')!;
  const badge = document.getElementById('credential-health-badge')!;
  const message = document.getElementById('credential-health-message')!;
  const saved = document.getElementById('credential-saved-count')!;
  const missing = document.getElementById('credential-missing-count')!;
  const users = document.getElementById('credential-missing-users')!;
  try {
    const health = await invoke<CredentialStorageHealth>('get_credential_storage_health');
    backend.textContent = `${health.backend} · ${health.persistent ? '持久化存储' : '临时存储'}`;
    badge.className = `health-badge ${health.status === 'available' ? 'success' : health.status === 'missing' ? 'warning' : 'error'}`;
    badge.textContent = health.status === 'available' ? '正常' : health.status === 'missing' ? '需补录' : '异常';
    message.textContent = health.message;
    saved.textContent = String(health.savedAccounts);
    missing.textContent = String(health.missingPasswordAccounts.length);
    users.textContent = health.missingPasswordAccounts.length
      ? `需要补录密码：${health.missingPasswordAccounts.join('、')}`
      : '';
    setVisible(users, health.missingPasswordAccounts.length > 0);
  } catch (error) {
    backend.textContent = '无法读取安全存储状态';
    badge.className = 'health-badge error';
    badge.textContent = '异常';
    message.textContent = String(error);
  }
}

function renderDiagnosticReport(report: DiagnosticReport) {
  renderDiagnosticReportView(report, { busy: diagnosticRunActive || adapterRestartActive, formatTime: formatHealthTime, renderIcons });
}

let diagnosticRunActive = false;
let diagnosticRunId = '';
let adapterRestartActive = false;
let diagnosticProgressHideTimer: number | null = null;
let diagnosticProgressValue = 0;

function updateDiagnosticProgress(percent: number, label: string, visible: boolean) {
  if (diagnosticProgressHideTimer !== null) {
    window.clearTimeout(diagnosticProgressHideTimer);
    diagnosticProgressHideTimer = null;
  }
  const normalized = Math.max(diagnosticProgressValue, Math.min(100, Math.round(Number.isFinite(percent) ? percent : 0)));
  diagnosticProgressValue = normalized;
  diagnosticProgress.style.setProperty('--diagnostic-progress', `${normalized}%`);
  diagnosticProgressBar.style.width = `${normalized}%`;
  diagnosticProgressText.textContent = label;
  diagnosticProgressPercent.textContent = `${normalized}%`;
  diagnosticProgress.setAttribute('aria-valuenow', String(normalized));
  diagnosticProgressVisibility.setVisible(visible);
  if (visible) {
    document.getElementById('diagnostic-summary-title')!.textContent = label;
  }
}

function finishDiagnosticProgress() {
  updateDiagnosticProgress(100, '网络链路诊断完成', true);
  diagnosticProgressHideTimer = window.setTimeout(() => {
    diagnosticProgressHideTimer = null;
    diagnosticProgressVisibility.setVisible(false);
  }, 700);
}

function diagnosticReportText(report: DiagnosticReport): string { return formatDiagnosticReport(report, formatHealthTime); }

async function runDiagnostics() {
  if (!window.__TAURI__) {
    await customAlert('网络诊断仅在桌面或移动应用中可用。');
    return;
  }
  const setDiagnosticsButtonLabel = (label: string) => {
    const span = btnRunDiagnostics.querySelector('span');
    if (span) {
      span.textContent = label;
    } else {
      btnRunDiagnostics.innerHTML = `<i data-lucide="activity"></i><span>${label}</span>`;
      renderIcons(btnRunDiagnostics);
    }
  };
  btnRunDiagnostics.disabled = true;
  btnCopyDiagnostics.disabled = true;
  setDiagnosticsButtonLabel('诊断中…');
  diagnosticRunActive = true;
  diagnosticRunId = crypto.randomUUID();
  document.getElementById('diagnostic-steps')!.replaceChildren();
  document.getElementById('diagnostic-summary-badge')!.textContent = '诊断中';
  setVisible(adapterRepairPanel, false);
  btnRestartLgnAdapter.disabled = true;
  diagnosticProgressValue = 0;
  updateDiagnosticProgress(0, '正在检查网络链路…', true);
  try {
    lastDiagnosticReport = await invoke<DiagnosticReport>('run_network_diagnostics', { runId: diagnosticRunId });
    finishDiagnosticProgress();
    renderDiagnosticReport(lastDiagnosticReport);
    void Promise.allSettled([refreshAccountHealth(), refreshCredentialStorageHealth()]);
  } catch (error) {
    document.getElementById('diagnostic-summary-title')!.textContent = `诊断失败：${String(error)}`;
    diagnosticProgressVisibility.setVisible(false);
  } finally {
    diagnosticRunActive = false;
    btnRestartLgnAdapter.disabled = adapterRestartActive;
    btnRunDiagnostics.disabled = false;
    setDiagnosticsButtonLabel('开始诊断');
  }
}

async function restartDiagnosticAdapter() {
  const target = lastDiagnosticReport?.adapterRestart;
  if (!target || diagnosticRunActive || adapterRestartActive || !window.__TAURI__) return;
  adapterRestartActive = true;
  btnRestartLgnAdapter.disabled = true;
  btnRunDiagnostics.disabled = true;
  btnRestartLgnAdapter.textContent = '正在恢复…';
  adapterRepairMessage.textContent = `正在复核 ${target.interfaceName}。若异常仍存在，将请求系统授权重启此有线适配器。`;
  try {
    const message = await invoke<string>('restart_lgn_adapter', { target });
    adapterRepairMessage.textContent = message;
    log('网络', message, 'success');
    await runDiagnostics();
  } catch (error) {
    adapterRepairMessage.textContent = String(error);
    log('网络', `有线适配器恢复未完成：${String(error)}`, 'error');
  } finally {
    adapterRestartActive = false;
    btnRestartLgnAdapter.disabled = diagnosticRunActive;
    btnRunDiagnostics.disabled = diagnosticRunActive;
    btnRestartLgnAdapter.innerHTML = '<i data-lucide="refresh-cw"></i> 重启有线适配器';
    renderIcons(btnRestartLgnAdapter);
  }
}

function renderNetworkProfiles() {
  networkProfilesList.innerHTML = '';
  if (networkProfilesCache.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'diagnostic-empty';
    empty.textContent = '暂无网络档案，将使用全局设置';
    networkProfilesList.appendChild(empty);
    return;
  }
  networkProfilesCache.forEach((profile, index) => {
    const row = document.createElement('div');
    row.className = `network-profile-row${profile.enabled ? '' : ' disabled'}`;
    const info = document.createElement('div');
    info.className = 'network-profile-info';
    const title = document.createElement('strong');
    title.textContent = profile.name;
    const metaRow = document.createElement('div');
    metaRow.className = 'meta-chip-row';
    const account = profile.account_order[0] || '沿用全局账号顺序';
    const network = profile.ssid || '校园有线';
    const typePolicy = profile.auto_login_types || {};
    const legacyAutoLogin = profile.auto_login !== false;
    const enabledTypes = [
      (typePolicy.type1 ?? legacyAutoLogin) ? 'bjut-sushe' : '',
      (typePolicy.type2 ?? legacyAutoLogin) ? 'bjut_wifi' : '',
      (typePolicy.type3 ?? legacyAutoLogin) ? 'lgn 有线' : '',
    ].filter(Boolean).join('/');
    for (const chipText of [
      network,
      profile.login_type === 'auto' ? '自动协议' : profile.login_type,
      `自动登录 ${enabledTypes || '全关'}`,
      account,
    ]) {
      const chip = document.createElement('span');
      chip.className = 'meta-chip';
      chip.textContent = chipText;
      metaRow.append(chip);
    }
    info.append(title, metaRow);
    const actions = document.createElement('div');
    actions.className = 'network-profile-actions';
    const toggle = document.createElement('button');
    toggle.className = 'btn btn-secondary btn-sm action-toggle-profile';
    toggle.dataset.index = String(index);
    toggle.textContent = profile.enabled ? '停用' : '启用';
    const edit = document.createElement('button');
    edit.className = 'btn btn-secondary btn-sm action-edit-profile';
    edit.dataset.index = String(index);
    edit.textContent = '编辑';
    const remove = document.createElement('button');
    remove.className = 'btn btn-log-danger btn-sm action-delete-profile';
    remove.dataset.index = String(index);
    remove.textContent = '删除';
    actions.append(toggle, edit, remove);
    row.append(info, actions);
    networkProfilesList.appendChild(row);
  });
}

function openNetworkProfileModal(index = -1) {
  const profile = index >= 0 ? networkProfilesCache[index] : null;
  (document.getElementById('network-profile-index') as HTMLInputElement).value = String(index);
  (document.getElementById('network-profile-name') as HTMLInputElement).value = profile?.name || '';
  (document.getElementById('network-profile-ssid') as HTMLInputElement).value = profile?.ssid
    || (document.getElementById('more-ssid')?.textContent?.replace(/^--$/, '') ?? '');
  (document.getElementById('network-profile-bssid') as HTMLInputElement).value = profile?.bssid || '';
  networkProfileProtocolSelect.value = profile?.login_type || 'auto';
  (document.getElementById('network-profile-interval') as HTMLInputElement).value = profile?.check_interval?.toString() || '';
  (document.getElementById('network-profile-interval-bg') as HTMLInputElement).value = profile?.check_interval_bg?.toString() || '';
  const legacyAutoLogin = profile?.auto_login !== false;
  const typePolicy = profile?.auto_login_types || {};
  (document.getElementById('network-profile-auto-type1') as HTMLInputElement).checked = typePolicy.type1 ?? legacyAutoLogin;
  (document.getElementById('network-profile-auto-type2') as HTMLInputElement).checked = typePolicy.type2 ?? legacyAutoLogin;
  (document.getElementById('network-profile-auto-type3') as HTMLInputElement).checked = typePolicy.type3 ?? legacyAutoLogin;
  networkProfileAccountSelect.setOptions([
    { value: '', text: '沿用全局顺序' },
    ...getAccounts().filter(account => !account.isDisabled).map(account => ({ value: account.user, text: account.user })),
  ]);
  networkProfileAccountSelect.value = profile?.account_order[0] || '';
  document.getElementById('network-profile-modal-title')!.textContent = profile ? '编辑网络档案' : '添加网络档案';
  networkProfileModal.classList.remove('hidden');
}

async function persistNetworkProfiles() {
  renderNetworkProfiles();
  await syncConfigToRust();
}

function setupEventDrivenNetworkDetection() {
  const notify = (source: string) => {
    if (!window.__TAURI__) return;
    if (networkEventDebounce !== null) window.clearTimeout(networkEventDebounce);
    networkEventDebounce = window.setTimeout(() => {
      networkEventDebounce = null;
      void invoke('notify_network_change', { source });
    }, 500);
  };
  const browserEvent = (source: string) => {
    if (window.AndroidBridge?.observeNetworkChange) window.AndroidBridge.observeNetworkChange();
    else notify(source);
  };
  window.addEventListener('online', () => browserEvent('浏览器 online'));
  window.addEventListener('offline', () => browserEvent('浏览器 offline'));
  if (!IS_ANDROID) navigator.connection?.addEventListener?.('change', () => notify('系统连接属性'));
  window.__nativeNetworkChanged = (source = 'Android NetworkCallback') => {
    if (window.__TAURI__) void invoke('notify_network_change', { source, addressSettled: true });
  };
  window.__nativeNotificationAction = async (action: 'check' | 'pause' | 'resume') => {
    if (!window.__TAURI__) return;
    if (action === 'check') {
      await invoke('trigger_manual_check');
    } else {
      await invoke('set_auto_login_pause', { minutes: action === 'pause' ? 60 : 0 });
    }
  };
  const pausedUntil = Number(window.AndroidBridge?.getAutoLoginPausedUntil?.() || 0);
  if (pausedUntil > Date.now()) {
    const remainingMinutes = Math.max(1, Math.ceil((pausedUntil - Date.now()) / 60000));
    void invoke('set_auto_login_pause', { minutes: remainingMinutes });
  }
}

async function readPermissionHealth(): Promise<PermissionHealthItem[]> {
  const androidBridge = window.AndroidBridge;
  if (androidBridge?.getPermissionHealth) {
    const raw = androidBridge.getPermissionHealth();
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  }
  const items: PermissionHealthItem[] = [];
  if (IS_WINDOWS) {
    items.push({
      id: 'notifications',
      label: '系统通知',
      granted: true,
      required: false,
      detail: 'Windows 桌面通知无需运行时授权；可在系统“通知”设置中统一管理',
    });
  } else {
    try {
      const notification = await import('@tauri-apps/plugin-notification');
      items.push({
        id: 'notifications',
        label: '系统通知',
        granted: await notification.isPermissionGranted(),
        required: false,
        detail: '用于登录结果和用量提醒',
      });
    } catch {
      items.push({ id: 'notifications', label: '系统通知', granted: false, required: false });
    }
  }
  try {
    const storage = await invoke<CredentialStorageHealth>('get_credential_storage_health');
    items.push({
      id: 'credentialStorage',
      label: '安全凭据存储',
      granted: storage.status === 'available' || storage.status === 'missing',
      required: true,
      detail: storage.backend,
    });
  } catch {
    items.push({ id: 'credentialStorage', label: '安全凭据存储', granted: false, required: true });
  }
  return items;
}

function setPermissionHealthCollapsed(collapsed: boolean) {
  permissionHealthGroup.classList.toggle('is-collapsed', collapsed);
  btnTogglePermissions.setAttribute('aria-expanded', String(!collapsed));
  permissionHealthList.setAttribute('aria-hidden', String(collapsed));
  permissionHealthToggleLabel.textContent = collapsed ? '展开详情' : '收起详情';
  setVisible(permissionHealthList, !collapsed);
}

async function refreshPermissionHealth() {
  btnRefreshPermissions.disabled = true;
  permissionHealthSummary.textContent = '正在检查系统权限…';
  try {
    const items = await readPermissionHealth();
    permissionHealthList.innerHTML = '';
    const missingRequired = items.filter(item => item.required && !item.granted).length;
    const missingOptional = items.filter(item => !item.required && !item.granted).length;
    const allGranted = items.length > 0 && missingRequired === 0 && missingOptional === 0;
    permissionHealthSummary.className = `permission-health-summary ${missingRequired ? 'error' : missingOptional || !items.length ? 'warning' : 'success'}`;
    permissionHealthSummary.textContent = !items.length
      ? '未获取到权限状态，请重新检查'
      : missingRequired
        ? `${missingRequired} 项必要权限需要处理`
        : missingOptional
          ? `必要权限正常，${missingOptional} 项增强权限未开启`
          : '所有权限状态正常';
    items.forEach(item => {
      const row = document.createElement('div');
      row.className = 'permission-health-row';
      const info = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = item.label;
      const detail = document.createElement('small');
      detail.textContent = item.detail || (item.required ? '应用核心功能需要此权限' : '可选增强权限');
      info.append(title, detail);
      const actions = document.createElement('div');
      actions.className = 'permission-health-actions';
      const badge = document.createElement('span');
      badge.className = `health-badge ${item.granted ? 'success' : item.required ? 'error' : 'warning'}`;
      badge.textContent = item.granted ? '正常' : item.required ? '缺失' : '未开启';
      actions.appendChild(badge);
      if (!item.granted && item.id !== 'credentialStorage') {
        const button = document.createElement('button');
        button.className = 'btn btn-secondary btn-sm action-permission-settings';
        button.dataset.permission = item.id;
        button.textContent = '处理';
        actions.appendChild(button);
      }
      row.append(info, actions);
      permissionHealthList.appendChild(row);
    });
    setPermissionHealthCollapsed(allGranted);
  } catch (error) {
    permissionHealthSummary.className = 'permission-health-summary error';
    permissionHealthSummary.textContent = `权限检查失败：${String(error)}`;
    setPermissionHealthCollapsed(false);
  } finally {
    btnRefreshPermissions.disabled = false;
  }
}

// Navigation
let billingSectionAnimationTimer: number | null = null;

function syncBillingCenterMessageVisibility() {
  setVisible(billingCenterMessage, activeBillingWorkbenchSection !== 'recharge' && !!billingCenterMessage.textContent?.trim());
}

function activateBillingWorkbenchSection(section: string, resetScroll = false) {
  if(section==='upstreams' && getBillingSource()!=='router')section='overview';
  if (!billingWorkbenchSections.includes(section as BillingWorkbenchSection)) return;
  const prevSection = activeBillingWorkbenchSection;
  const changed = prevSection !== section;
  if (changed && !resetScroll && document.getElementById('billing-center')?.classList.contains('active')) {
    saveViewScrollPosition(`billing-center:${prevSection}`);
  }
  overscrollBounce.reset();
  activeBillingWorkbenchSection = section as BillingWorkbenchSection;
  document.getElementById('billing-center')!.classList.toggle('is-uplink-summary',section==='upstreams');
  if(changed && section==='upstreams') {
    const generation=++billingViewGeneration;getRouterBillingBridge()?.invalidate();billingCenterData=null;billingCenterLoading=false;setBillingRecordQueryBusy(false);billingAccountSelect.setDisabled(false);btnRefreshBillingCenter.disabled=false;updateBillingRefreshProgress(0,false);
    billingCenterMessage.textContent='';
    void getRouterBillingBridge()?.refreshSummary().catch(error=>{if(generation!==billingViewGeneration || getBillingSource()!=='router')return;billingCenterMessage.textContent=String(error);syncBillingCenterMessageVisibility();});
  }
  if (billingCenterSubtitle) {
    billingCenterSubtitle.textContent = getBillingSource() === 'router' && activeBillingWorkbenchSection === 'recharge'
      ? '路由器计费不包含充值'
      : billingWorkbenchSectionSubtitles[activeBillingWorkbenchSection];
  }
  if (activeBillingWorkbenchSection === 'recharge' && rechargePayerFollowsBilling) {
    const user = selectedBillingAccountUser();
    const account = availableBillingAccounts().some(account => account.user === user) ? user : defaultBillingAccountUser();
    billingRechargeCardAccountSelect.setValue(account);
    if (rechargeTargetFollowsPayer) {
      billingRechargeTargetAccountSelect.setValue(account || '__custom__');
      syncRechargeTargetAccountInput();
    }
    updateTopUpPackageAction();
  }
  animateResize(document.querySelector<HTMLElement>('.billing-workbench')!,()=>billingSectionPanels.forEach(panel => {
    const active = panel.dataset.billingSection === activeBillingWorkbenchSection;
    panel.hidden = !active;
    panel.classList.remove('billing-section-enter');
    if (active && changed) {
      void panel.offsetWidth;
      panel.classList.add('billing-section-enter');
    }
  }));
  billingSectionNavButtons.forEach(button => {
    const active = button.dataset.billingSectionTarget === activeBillingWorkbenchSection;
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', String(active));
  });
  syncLiquidNav({ animate: changed });
  syncBillingCenterMessageVisibility();
  rechargeHours.setActive(document.getElementById('billing-center')!.classList.contains('active')
    && activeBillingWorkbenchSection === 'recharge');
  if (billingSectionAnimationTimer !== null) window.clearTimeout(billingSectionAnimationTimer);
  if (changed) {
    billingSectionAnimationTimer = window.setTimeout(() => {
      billingSectionPanels.forEach(panel => panel.classList.remove('billing-section-enter'));
      billingSectionAnimationTimer = null;
    }, 260);
  }
  if (resetScroll) {
    const mainEl = document.querySelector<HTMLElement>('main');
    mainEl?.scrollTo({ top: 0, behavior: 'auto' });
    mainEl?.classList.remove('is-scrolled');
    viewScrollPositions.set(`billing-center:${activeBillingWorkbenchSection}`, 0);
  } else if (changed && document.getElementById('billing-center')?.classList.contains('active')) {
    restoreViewScrollPosition(`billing-center:${activeBillingWorkbenchSection}`);
  }
}

const SETTINGS_SUBPAGE_META: Record<string, { title: string; description: string }> = {
  appearance: {
    title: '外观',
    description: '',
  },
  automation: {
    title: '自动化',
    description: '',
  },
  security: {
    title: '安全与权限',
    description: '',
  },
  'notifications-usage': {
    title: '通知与统计',
    description: '',
  },
  router: {
    title: '路由协作',
    description: '',
  },
  advanced: {
    title: '数据与维护',
    description: '',
  },
  about: {
    title: '关于',
    description: '',
  },
};

const THEME_SUMMARY_LABELS: Record<string, string> = {
  basic: 'Basic',
  apple27: 'Apple OS 27',
  winui: 'WinUI',
};

const COLOR_MODE_SUMMARY_LABELS: Record<string, string> = {
  system: '跟随系统',
  dark: '深色',
  light: '浅色',
};

const VPN_SUMMARY_LABELS: Record<string, string> = {
  minimum: '最低兼容',
  low: '较低兼容',
  high: '高兼容',
  maximum: '明文临时',
};

let activeSettingsSubpage: string | null = null;
let lastDesktopSettingsTab = 'appearance';
let settingsSubpageInitialized = false;
let settingsMotionTimer: number | null = null;

function isDesktopSettingsTabsMode(): boolean {
  return !IS_ANDROID && document.body.classList.contains('is-desktop');
}

function setSettingsSummaryText(id: string, text: string) {
  const node = document.getElementById(id);
  if (node) node.textContent = text;
}

function syncSettingsOverviewSummaries() {
  const theme = normalizeAppTheme(localStorage.getItem('bjut_theme'));
  const colorMode = normalizeAppearanceColorMode(localStorage.getItem('bjut_color_mode'));
  setSettingsSummaryText(
    'settings-summary-appearance',
    `${THEME_SUMMARY_LABELS[theme] || 'Basic'} · ${COLOR_MODE_SUMMARY_LABELS[colorMode] || '跟随系统'}`,
  );
  setSettingsSummaryText(
    'settings-summary-automation',
    autoLoginEnabled ? '自动登录开启' : '仅手动登录',
  );
  const vpn = localStorage.getItem('bjut_vpn_compatibility') || 'high';
  setSettingsSummaryText('settings-summary-security', VPN_SUMMARY_LABELS[vpn] || '高兼容');
  const routerForm = document.getElementById('router-settings-form');
  const routerConnected = routerForm ? !routerForm.hidden : false;
  setSettingsSummaryText('settings-summary-router', routerConnected ? '已连接' : '未连接');
  const alertsOn = settingUsageAlerts?.checked ?? (localStorage.getItem('bjut_usage_alerts') !== 'false');
  const trafficOn = localStorage.getItem('bjut_traffic_monitor_enabled') === 'true';
  setSettingsSummaryText(
    'settings-summary-usage',
    `${alertsOn ? '提醒开启' : '提醒关闭'}${trafficOn ? ' · 统计开启' : ''}`,
  );
  const logLevelLabels: Record<string, string> = {
    debug: '调试',
    info: '信息',
    warn: '警告',
    error: '错误',
  };
  const logLevel = recognizedLogLevel(localStorage.getItem('bjut_log_level')) ?? 'info';
  setSettingsSummaryText('settings-summary-advanced', `日志${logLevelLabels[logLevel] || '信息'}`);
  const channel = localStorage.getItem('bjut_update_channel') === 'prerelease' ? '预览版' : '正式版';
  const versionText = document.getElementById('app-version')?.textContent?.trim() || 'v0.1.6';
  setSettingsSummaryText(
    'settings-summary-about',
    pendingDiscoveredUpdate ? `发现新版本 ${pendingDiscoveredUpdate.release.tag_name}` : `${versionText} · ${channel}`,
  );
}

const viewScrollPositions = new Map<string, number>();

function getViewScrollKey(pageId: string): string {
  if (pageId === 'settings') {
    if (isDesktopSettingsTabsMode()) {
      return `settings:${activeSettingsSubpage ?? lastDesktopSettingsTab}`;
    }
    return activeSettingsSubpage ? `settings:${activeSettingsSubpage}` : 'settings:home';
  }
  if (pageId === 'billing-center') {
    return `billing-center:${activeBillingWorkbenchSection}`;
  }
  return pageId;
}

function saveViewScrollPosition(key: string): number {
  const mainEl = document.getElementById('main-content');
  if (!mainEl || !key) return 0;
  const top = Math.max(0, mainEl.scrollTop);
  viewScrollPositions.set(key, top);
  return top;
}

function restoreViewScrollPosition(key: string, currentScrollTop?: number): number {
  const mainEl = document.getElementById('main-content');
  if (!mainEl) return 0;
  const saved = viewScrollPositions.get(key) ?? 0;
  if (saved === 0 && currentScrollTop === 0) {
    if (mainEl.classList.contains('is-scrolled')) mainEl.classList.remove('is-scrolled');
    return 0;
  }
  const activeTop = currentScrollTop ?? mainEl.scrollTop;
  if (Math.abs(activeTop - saved) >= 1) {
    mainEl.scrollTo({ top: saved, behavior: 'auto' });
  }
  mainEl.classList.toggle('is-scrolled', saved > 4);
  return saved;
}

function openSettingsSubpage(
  subpage: string | null,
  options: { animate?: boolean; resetScroll?: boolean; restoreScroll?: boolean; skipSave?: boolean; deferSummaries?: boolean; skipCloseSelect?: boolean } = {},
) {
  if (!options.skipCloseSelect) CustomSelect.closeOpen();
  const desktopTabs = isDesktopSettingsTabsMode();
  const prevSubpage = activeSettingsSubpage;
  const requestedMeta = subpage ? SETTINGS_SUBPAGE_META[subpage] : undefined;
  const resolvedSubpage = requestedMeta ? subpage : (desktopTabs ? lastDesktopSettingsTab : null);
  if (desktopTabs && resolvedSubpage) {
    lastDesktopSettingsTab = resolvedSubpage;
  }
  const meta = resolvedSubpage ? SETTINGS_SUBPAGE_META[resolvedSubpage] : undefined;
  const nextSubpage = meta ? resolvedSubpage : null;
  const changed = prevSubpage !== nextSubpage;
  overscrollBounce.reset();
  if (changed && !options.skipSave && document.getElementById('settings')?.classList.contains('active')) {
    const prevKey = prevSubpage ? `settings:${prevSubpage}` : (desktopTabs ? `settings:${lastDesktopSettingsTab}` : 'settings:home');
    saveViewScrollPosition(prevKey);
  }
  activeSettingsSubpage = nextSubpage;

  const backBtn = document.getElementById('btn-settings-back');
  const titleEl = document.getElementById('settings-page-title');
  const homeEl = document.getElementById('settings-home');
  const subpageEls = document.querySelectorAll<HTMLElement>('.settings-subpage[data-settings-subpage]');

  let visiblePanel: HTMLElement | null = null;
  if (changed || !settingsSubpageInitialized) {
    settingsSubpageInitialized = true;
    if (backBtn) backBtn.hidden = desktopTabs || !nextSubpage;
    if (titleEl) titleEl.textContent = (!desktopTabs && meta) ? meta.title : SETTINGS_COPY.pageTitle;
    if (homeEl) {
      homeEl.hidden = !desktopTabs && Boolean(nextSubpage);
      homeEl.querySelectorAll<HTMLElement>('[data-settings-target]').forEach(tab => {
        const isTabActive = desktopTabs && tab.dataset.settingsTarget === nextSubpage;
        tab.classList.toggle('is-active', isTabActive);
        if (desktopTabs) {
          tab.setAttribute('aria-selected', String(isTabActive));
        } else {
          tab.removeAttribute('aria-selected');
        }
      });
    }

    visiblePanel = nextSubpage ? null : homeEl;
    subpageEls.forEach(panel => {
      const isMatch = panel.dataset.settingsSubpage === nextSubpage;
      panel.hidden = !isMatch;
      panel.classList.remove('settings-subpage-enter');
      if (isMatch) visiblePanel = panel;
    });
    homeEl?.classList.remove('settings-home-enter');
  }

  if (!nextSubpage) {
    if (!options.deferSummaries) syncSettingsOverviewSummaries();
  } else if (nextSubpage === 'security') {
    void refreshPermissionHealth();
  }

  const scrollKey = nextSubpage ? `settings:${nextSubpage}` : 'settings:home';
  if (options.resetScroll === true) {
    const mainEl = document.getElementById('main-content');
    if (mainEl) {
      mainEl.scrollTo({ top: 0, behavior: 'auto' });
      mainEl.classList.remove('is-scrolled');
    }
    viewScrollPositions.set(scrollKey, 0);
  } else if (options.restoreScroll !== false) {
    restoreViewScrollPosition(scrollKey);
  }

  if (settingsMotionTimer !== null) {
    window.clearTimeout(settingsMotionTimer);
    settingsMotionTimer = null;
  }

  const shouldAnimate = options.animate !== false
    && changed
    && (!desktopTabs || nextSubpage !== null)
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (visiblePanel && shouldAnimate) {
    const enterClass = nextSubpage ? 'settings-subpage-enter' : 'settings-home-enter';
    void visiblePanel.offsetWidth;
    visiblePanel.classList.add(enterClass);
    settingsMotionTimer = window.setTimeout(() => {
      visiblePanel?.classList.remove(enterClass);
      settingsMotionTimer = null;
    }, 240);
  }
}

let settingsRowInteractionsInitialized = false;
let activeSettingInputCleanup: (() => void) | null = null;

function syncSettingInputDisplays() {
  document.querySelectorAll<HTMLElement>('#settings .setting-item[data-setting-input-unit]').forEach(row => {
    const input = row.querySelector<HTMLInputElement>('input[type="number"]');
    const valueText = row.querySelector<HTMLElement>('.setting-value-text');
    if (!input || !valueText) return;
    const unit = row.dataset.settingInputUnit || '';
    const raw = input.value.trim();
    valueText.textContent = raw ? (unit ? `${raw} ${unit}` : raw) : '—';
  });
}

function openSettingInputSheet(sourceInput: HTMLInputElement, title: string, unit: string) {
  const modal = document.getElementById('setting-input-modal');
  const form = document.getElementById('setting-input-form') as HTMLFormElement | null;
  const titleEl = document.getElementById('setting-input-modal-title');
  const labelEl = document.getElementById('setting-input-modal-label');
  const fieldEl = document.getElementById('setting-input-modal-field') as HTMLInputElement | null;
  const hintEl = document.getElementById('setting-input-modal-hint');
  const cancelBtn = document.getElementById('btn-setting-input-cancel') as HTMLButtonElement | null;
  if (!modal || !form || !fieldEl) return;

  activeSettingInputCleanup?.();
  const returnFocusEl = (sourceInput.closest('.setting-item') as HTMLElement | null) || (document.activeElement as HTMLElement | null);
  const cleanTitle = title.replace(/（[^）]*）\s*$/, '').trim() || '修改设置';
  if (titleEl) titleEl.textContent = cleanTitle;
  if (labelEl) labelEl.textContent = unit ? `${cleanTitle}（${unit}）` : cleanTitle;
  fieldEl.min = sourceInput.min;
  fieldEl.max = sourceInput.max;
  fieldEl.step = sourceInput.step || '1';
  fieldEl.value = sourceInput.value;

  if (hintEl) {
    const min = sourceInput.min.trim();
    const max = sourceInput.max.trim();
    const unitSuffix = unit ? ` ${unit}` : '';
    if (min && max) {
      hintEl.textContent = `可设置范围：${min} – ${max}${unitSuffix}`;
      hintEl.hidden = false;
    } else if (min) {
      hintEl.textContent = `最小值：${min}${unitSuffix}`;
      hintEl.hidden = false;
    } else {
      hintEl.hidden = true;
    }
  }

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    form.removeEventListener('submit', onSubmit);
    cancelBtn?.removeEventListener('click', close);
    modal.removeEventListener('click', onBackdropClick);
    document.removeEventListener('keydown', onKeyDown);
    if (activeSettingInputCleanup === close) {
      activeSettingInputCleanup = null;
    }
    modal.classList.add('hidden');
    returnFocusEl?.focus?.();
  };

  const onSubmit = (event: Event) => {
    event.preventDefault();
    if (!fieldEl.reportValidity()) return;
    sourceInput.value = fieldEl.value.trim();
    sourceInput.dispatchEvent(new Event('change', { bubbles: true }));
    syncSettingInputDisplays();
    close();
  };

  const onBackdropClick = (event: MouseEvent) => {
    if (event.target === modal) close();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && !modal.classList.contains('hidden')) {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  };

  activeSettingInputCleanup = close;
  form.addEventListener('submit', onSubmit);
  cancelBtn?.addEventListener('click', close);
  modal.addEventListener('click', onBackdropClick);
  document.addEventListener('keydown', onKeyDown);
  modal.classList.remove('hidden');
  window.requestAnimationFrame(() => {
    fieldEl.focus();
    fieldEl.select();
  });
}

function setupSettingsRowInteractions() {
  const settingsRoot = document.getElementById('settings');
  if (!settingsRoot) return;

  settingsRoot.querySelectorAll<HTMLElement>('.settings-card > .setting-item').forEach(row => {
    if (row.querySelector('.traffic-scope')) {
      row.classList.remove('is-row-interactive');
      return;
    }
    const buttons = row.querySelectorAll('button');
    const interactive = Boolean(
      row.matches('[data-setting-input-unit]')
      || row.querySelector('label.switch input[type="checkbox"]')
      || row.querySelector('.custom-select')
      || buttons.length === 1,
    );
    row.classList.toggle('is-row-interactive', interactive);
  });

  if (settingsRowInteractionsInitialized) return;
  settingsRowInteractionsInitialized = true;

  settingsRoot.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.closest('button, a, input, select, textarea, label.switch, .custom-select, .custom-select-options, [role="button"]')) {
      return;
    }
    const row = target.closest<HTMLElement>('.setting-item');
    if (!row || !settingsRoot.contains(row) || row.querySelector('.traffic-scope')) return;

    const switchInput = row.querySelector<HTMLInputElement>('label.switch input[type="checkbox"]');
    if (switchInput) {
      if (!switchInput.disabled) switchInput.click();
      return;
    }

    const customSelect = row.querySelector<HTMLElement>('.custom-select');
    if (customSelect) {
      if (!customSelect.classList.contains('disabled')) {
        // Stop bubbling so CustomSelect's document-level outside-click handler
        // does not immediately close the menu opened by the synthetic trigger click.
        event.preventDefault();
        event.stopPropagation();
        customSelect.querySelector<HTMLElement>('.custom-select-trigger')?.click();
      }
      return;
    }

    if (row.matches('[data-setting-input-unit]')) {
      const unitInput = row.querySelector<HTMLInputElement>('input[type="number"]');
      if (unitInput && !unitInput.disabled) {
        const title = row.querySelector<HTMLElement>('.setting-info h4')?.textContent?.trim() || '修改设置';
        openSettingInputSheet(unitInput, title, row.dataset.settingInputUnit || '');
      }
      return;
    }

    const buttons = Array.from(row.querySelectorAll<HTMLButtonElement>('button')).filter(btn => !btn.hidden);
    if (buttons.length === 1 && !buttons[0].disabled) {
      buttons[0].click();
    }
  });
}

const NAV_PAGE_ORDER: Record<string, number> = {
  dashboard: 0,
  'billing-center': 0.5,
  accounts: 1,
  diagnostics: 2,
  logs: 3,
  settings: 4,
};
interface MainContentBoxCache {
  top: number;
  left: number;
  width: number;
  vw: number;
  vh: number;
}
interface StagedNavPage {
  id: string;
  el: HTMLElement;
  headerEl: HTMLElement | null;
  forward: boolean;
  prevScrollTop: number;
  targetScrollTop: number;
}
interface ActiveOverlaySlide {
  enteringEl: HTMLElement;
  leavingEl: HTMLElement;
  headerEl: HTMLElement | null;
  targetId: string;
  targetScrollTop: number;
  cleanupScrollIntent: () => void;
}

let cachedMainContentBox: MainContentBoxCache | null = null;
let stagedNavPage: StagedNavPage | null = null;
let activeOverlaySlide: ActiveOverlaySlide | null = null;
let cancelPageSlide: (() => void) | null = null;
let activeLeavingPage: HTMLElement | null = null;
let activeLeavingHeader: HTMLElement | null = null;
let pageTransitionSeq = 0;
let pendingPageTransitionTasks: Array<{ seq: number; run: () => void }> = [];

let deferredTaskFlushTimer: number | null = null;
let navSettlingCleanup: (() => void) | null = null;

function measureNormalMainBox(mainEl: HTMLElement): MainContentBoxCache | null {
  if (
    document.getElementById('logs')?.classList.contains('active')
    || mainEl.classList.contains('is-overlay-slide')
    || activeOverlaySlide
  ) {
    return null;
  }
  const style = getComputedStyle(mainEl);
  const padTop = Number.parseFloat(style.paddingTop) || 0;
  const padLeft = Number.parseFloat(style.paddingLeft) || 0;
  const padRight = Number.parseFloat(style.paddingRight) || 0;
  const scrollInset = Number.parseFloat(style.getPropertyValue('--scroll-inset')) || 0;
  const width = mainEl.clientWidth - padLeft - padRight;
  if (width <= 0) return null;
  cachedMainContentBox = {
    top: padTop,
    left: padLeft + scrollInset / 2,
    width,
    vw: window.innerWidth,
    vh: window.innerHeight,
  };
  return cachedMainContentBox;
}

function clearStagedNavPage() {
  if (!stagedNavPage) return;
  const { el, headerEl } = stagedNavPage;
  stagedNavPage = null;
  el.classList.remove('page-nav-stage', 'page-nav-stage-right', 'page-nav-stage-left');
  el.style.top = '';
  el.style.left = '';
  el.style.width = '';
  el.style.height = '';
  if (headerEl) headerEl.style.top = '';
}

function invalidateMainBoxAndStage() {
  cachedMainContentBox = null;
  clearStagedNavPage();
  const mainEl = document.getElementById('main-content');
  if (mainEl) {
    window.requestAnimationFrame(() => {
      const curMain = document.getElementById('main-content');
      if (curMain) measureNormalMainBox(curMain);
    });
  }
}

function commitOverlaySlide() {
  if (!activeOverlaySlide) return;
  const slide = activeOverlaySlide;
  activeOverlaySlide = null;
  slide.cleanupScrollIntent();

  const mainEl = document.getElementById('main-content');
  mainEl?.classList.remove('is-overlay-slide');

  slide.enteringEl.classList.remove('page-slide-overlay', 'page-slide-from-right', 'page-slide-from-left');
  slide.enteringEl.style.top = '';
  slide.enteringEl.style.left = '';
  slide.enteringEl.style.width = '';
  slide.enteringEl.style.height = '';
  if (slide.headerEl) slide.headerEl.style.top = '';

  slide.leavingEl.classList.remove('page-slide-leave-in-flow', 'page-slide-leave-left', 'page-slide-leave-right');
  slide.leavingEl.style.top = '';
  slide.leavingEl.style.left = '';
  slide.leavingEl.style.width = '';
  slide.leavingEl.style.height = '';

  if (mainEl) {
    if (slide.targetId === 'logs') {
      if (mainEl.scrollTop >= 1) mainEl.scrollTo({ top: 0, behavior: 'auto' });
      const logsTop = document.querySelector<HTMLElement>('#logs .logs-container')?.scrollTop ?? 0;
      mainEl.classList.toggle('is-scrolled', logsTop > 4);
    } else {
      if (Math.abs(mainEl.scrollTop - slide.targetScrollTop) >= 1) {
        mainEl.scrollTo({ top: slide.targetScrollTop, behavior: 'auto' });
      }
      mainEl.classList.toggle('is-scrolled', slide.targetScrollTop > 4);
      if (
        !cachedMainContentBox
        || cachedMainContentBox.vw !== window.innerWidth
        || cachedMainContentBox.vh !== window.innerHeight
      ) {
        measureNormalMainBox(mainEl);
      }
    }
  }
}

function clearNavSettlingState() {
  if (navSettlingCleanup) {
    const cleanup = navSettlingCleanup;
    navSettlingCleanup = null;
    cleanup();
  }
  document.getElementById('main-content')?.classList.remove('is-nav-settling');
}

function cleanupLeavingPage() {
  commitOverlaySlide();
  if (activeLeavingHeader) {
    activeLeavingHeader.style.transform = '';
    activeLeavingHeader = null;
  }
  if (activeLeavingPage) {
    activeLeavingPage.classList.remove('page-slide-leave-left', 'page-slide-leave-right', 'page-slide-leave-in-flow');
    activeLeavingPage.style.top = '';
    activeLeavingPage.style.left = '';
    activeLeavingPage.style.width = '';
    activeLeavingPage.style.height = '';
    activeLeavingPage = null;
  }
}

function settlePendingSlideNow() {
  clearNavSettlingState();
  cancelPageSlide?.();
  cancelPageSlide = null;
  if (deferredTaskFlushTimer !== null) {
    window.clearTimeout(deferredTaskFlushTimer);
    deferredTaskFlushTimer = null;
  }
  const mainEl = document.getElementById('main-content');
  mainEl?.classList.remove('is-page-sliding', 'is-page-slide-prep');
  pages.forEach(page => {
    page.classList.remove('page-slide-from-right', 'page-slide-from-left');
  });
  cleanupLeavingPage();
  flushPageTransitionTasks();
}

function stageNavTargetPage(targetId: string) {
  if (
    !IS_ANDROID
    || window.innerWidth > 768
    || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return;
  }
  const mainEl = document.getElementById('main-content');
  if (!mainEl) return;
  if (activeOverlaySlide || mainEl.classList.contains('is-page-sliding') || mainEl.classList.contains('is-nav-settling')) {
    settlePendingSlideNow();
  }
  const prevPageEl = document.querySelector<HTMLElement>('.page.active');
  const nextPageEl = document.getElementById(targetId);
  if (
    !prevPageEl
    || !nextPageEl
    || prevPageEl === nextPageEl
    || targetId === 'billing-center'
    || prevPageEl.id === 'billing-center'
    || (targetId === 'settings' && activeSettingsSubpage !== null)
    || (targetId === 'logs' && !warmedPageIds.has('logs'))
  ) {
    clearStagedNavPage();
    return;
  }
  if (stagedNavPage?.id === targetId && stagedNavPage.el === nextPageEl) return;
  clearStagedNavPage();

  let box = cachedMainContentBox;
  if (!box || box.vw !== window.innerWidth || box.vh !== window.innerHeight) {
    box = measureNormalMainBox(mainEl);
  }
  if (!box && targetId !== 'logs') return;

  const prevScrollTop = Math.max(0, mainEl.scrollTop);
  const targetScrollTop = targetId === 'logs'
    ? 0
    : (viewScrollPositions.get(getViewScrollKey(targetId)) ?? 0);
  const forward = (NAV_PAGE_ORDER[targetId] ?? 0) >= (NAV_PAGE_ORDER[prevPageEl.id] ?? 0);

  let headerEl: HTMLElement | null = null;
  if (targetId === 'logs') {
    nextPageEl.style.top = `${prevScrollTop}px`;
    nextPageEl.style.left = '0px';
    nextPageEl.style.width = '100%';
    nextPageEl.style.height = '100%';
  } else if (box) {
    nextPageEl.style.top = `${prevScrollTop - targetScrollTop + box.top}px`;
    nextPageEl.style.left = `${box.left}px`;
    nextPageEl.style.width = `${box.width}px`;
    nextPageEl.style.height = '';
    if (prevPageEl.id === 'logs') {
      headerEl = nextPageEl.querySelector<HTMLElement>(':scope > .page-header');
      if (headerEl) headerEl.style.top = `${box.top}px`;
    }
  }
  if (nextPageEl.classList.contains('page-prewarm')) {
    nextPageEl.classList.remove('page-prewarm');
  }
  nextPageEl.classList.add('page-nav-stage', forward ? 'page-nav-stage-right' : 'page-nav-stage-left');
  stagedNavPage = { id: targetId, el: nextPageEl, headerEl, forward, prevScrollTop, targetScrollTop };
}

function flushPageTransitionTasks() {
  if (deferredTaskFlushTimer !== null) {
    window.clearTimeout(deferredTaskFlushTimer);
    deferredTaskFlushTimer = null;
  }
  const tasks = pendingPageTransitionTasks;
  pendingPageTransitionTasks = [];
  for (const task of tasks) {
    if (task.seq === pageTransitionSeq) task.run();
  }
}

function clearPageSlideState(flushTasks = false) {
  clearNavSettlingState();
  cancelPageSlide?.();
  cancelPageSlide = null;
  if (deferredTaskFlushTimer !== null) {
    window.clearTimeout(deferredTaskFlushTimer);
    deferredTaskFlushTimer = null;
  }
  const mainEl = document.getElementById('main-content');
  mainEl?.classList.remove('is-page-sliding', 'is-page-slide-prep');
  pages.forEach(page => {
    page.classList.remove('page-slide-from-right', 'page-slide-from-left');
  });
  if (flushTasks) {
    if (IS_ANDROID && isLiquidNavAnimating()) {
      const seq = pageTransitionSeq;
      if (mainEl) {
        mainEl.classList.add('is-nav-settling');
        const onScrollIntent = () => {
          if (activeOverlaySlide) settlePendingSlideNow();
          else clearNavSettlingState();
        };
        mainEl.addEventListener('touchstart', onScrollIntent, { passive: true, once: true });
        mainEl.addEventListener('wheel', onScrollIntent, { passive: true, once: true });
        navSettlingCleanup = () => {
          mainEl.removeEventListener('touchstart', onScrollIntent);
          mainEl.removeEventListener('wheel', onScrollIntent);
        };
      }
      const runIfCurrent = () => {
        if (seq !== pageTransitionSeq) return;
        clearNavSettlingState();
        cleanupLeavingPage();
        if (pendingPageTransitionTasks.length) {
          flushPageTransitionTasks();
        }
      };
      whenLiquidNavSettled(runIfCurrent);
      deferredTaskFlushTimer = window.setTimeout(runIfCurrent, 560);
    } else {
      cleanupLeavingPage();
      flushPageTransitionTasks();
    }
  } else {
    cleanupLeavingPage();
    pages.forEach(page => {
      page.classList.remove('page-slide-leave-left', 'page-slide-leave-right', 'page-slide-leave-in-flow');
    });
    pendingPageTransitionTasks = [];
  }
}

function activatePage(target: string, navTarget = target, navOptions?: { instant?: boolean }) {
  const instant = navOptions?.instant === true;
  let resolvedTarget = target;
  let resolvedNavTarget = navTarget;
  let requestedSettingsSubpage: string | null | undefined;
  if (resolvedTarget.startsWith('settings:')) {
    requestedSettingsSubpage = resolvedTarget.slice('settings:'.length);
    resolvedTarget = 'settings';
    resolvedNavTarget = 'settings';
  }
  const prevPageEl = document.querySelector<HTMLElement>('.page.active');
  const prevPageId = prevPageEl?.id || 'dashboard';
  const nextPageEl = document.getElementById(resolvedTarget);
  const pageChanged = Boolean(nextPageEl && prevPageEl !== nextPageEl);
  const mainEl = document.getElementById('main-content');
  const shouldSlide = Boolean(
    !instant
    && pageChanged
    && prevPageEl
    && nextPageEl
    && mainEl
    && IS_ANDROID
    && window.innerWidth <= 768
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  if (!pageChanged || !shouldSlide) {
    CustomSelect.closeOpen(pageChanged && !shouldSlide);
  }

  let matchedStage: StagedNavPage | null = null;
  if (
    shouldSlide
    && stagedNavPage
    && stagedNavPage.id === resolvedTarget
    && stagedNavPage.el === nextPageEl
    && prevPageId !== 'billing-center'
    && resolvedTarget !== 'billing-center'
    && requestedSettingsSubpage === undefined
    && !(resolvedTarget === 'settings' && activeSettingsSubpage !== null)
  ) {
    matchedStage = stagedNavPage;
    stagedNavPage = null;
  } else {
    clearStagedNavPage();
  }

  let mainRectTop = 0;
  let prevRectTop = 0;
  let leaveLeft = 0;
  let leaveWidth = 0;
  let leaveHeight = 0;
  let leaveHeaderOffset = 0;
  if (shouldSlide && !matchedStage && prevPageEl && mainEl) {
    const mainRect = mainEl.getBoundingClientRect();
    const prevRect = prevPageEl.getBoundingClientRect();
    const prevHeaderRect = prevPageEl.querySelector<HTMLElement>(':scope > .page-header')?.getBoundingClientRect();
    mainRectTop = mainRect.top;
    prevRectTop = prevRect.top;
    leaveLeft = prevRect.left - mainRect.left;
    leaveWidth = prevRect.width;
    leaveHeight = prevRect.height;
    leaveHeaderOffset = prevHeaderRect ? Math.max(0, prevHeaderRect.top - prevRect.top) : 0;
  }
  const nextLogsScrollTop = resolvedTarget === 'logs'
    ? (document.querySelector<HTMLElement>('#logs .logs-container')?.scrollTop ?? 0)
    : 0;

  let prevScrollTop = 0;
  if (pageChanged) {
    if (prevPageId === 'dashboard') {
      dashboardLayout?.exitEditMode();
    }
    headerMenus?.closeAll(true);
    pageTransitionSeq += 1;
    clearPageSlideState();
    prevScrollTop = saveViewScrollPosition(getViewScrollKey(prevPageId));
    overscrollBounce.reset();
    if (resolvedTarget !== 'logs') {
      virtualLogs.setActive(false);
    }
  }
  const activeTransitionSeq = pageTransitionSeq;

  const consoleExpanded = resolvedTarget === 'dashboard' || resolvedTarget === 'billing-center';
  const billingExpanded = resolvedTarget === 'billing-center';
  const isAndroidMobile = IS_ANDROID && window.innerWidth <= 768;
  document.body.classList.toggle('billing-center-active', !document.body.classList.contains('is-desktop') && billingExpanded);
  navItems.forEach(item => {
    const itemTarget = item.getAttribute('data-target');
    const active = itemTarget === resolvedNavTarget
      || (itemTarget === 'dashboard' && resolvedTarget === 'billing-center');
    item.classList.toggle('active', active);
  });
  if (!isAndroidMobile) {
    navPageLinks.forEach(link => {
      link.classList.toggle('active', link.dataset.navPageTarget === resolvedTarget);
    });
    const nav = document.getElementById('nav');
    nav?.classList.toggle('dashboard-expanded', consoleExpanded);
    nav?.classList.toggle('billing-active', billingExpanded);
    nav?.querySelector<HTMLElement>('.nav-dashboard-parent')
      ?.setAttribute('aria-expanded', String(consoleExpanded));
    nav?.querySelector<HTMLElement>('[data-nav-page-target="billing-center"]')
      ?.setAttribute('aria-expanded', String(billingExpanded));
    nav?.querySelector<HTMLElement>('.nav-dashboard-children')
      ?.setAttribute('aria-hidden', String(!consoleExpanded));
    nav?.querySelector<HTMLElement>('.nav-billing-tree')
      ?.setAttribute('aria-hidden', String(!billingExpanded));
  }

  // Sync mobile dock before dirtying destination page DOM so positionPill avoids forced full-page layout.
  const syncNavEarly = resolvedTarget !== 'billing-center' && prevPageId !== 'billing-center';
  if (syncNavEarly) {
    syncLiquidNav({ animate: !instant });
  }

  const prevOrder = NAV_PAGE_ORDER[prevPageId] ?? 0;
  const nextOrder = NAV_PAGE_ORDER[resolvedTarget] ?? 0;
  const forward = nextOrder >= prevOrder;
  const wasTargetWarmed = warmedPageIds.has(resolvedTarget);
  warmedPageIds.add(resolvedTarget);

  pages.forEach(page => {
    const active = page.id === resolvedTarget;
    if (page.classList.contains('page-prewarm')) page.classList.remove('page-prewarm');
    if (page.classList.contains('active') !== active) page.classList.toggle('active', active);
    if (IS_ANDROID) {
      if (active) {
        if (page.hasAttribute('aria-hidden')) page.removeAttribute('aria-hidden');
      } else if (page.getAttribute('aria-hidden') !== 'true') {
        page.setAttribute('aria-hidden', 'true');
      }
    }
  });

  if (resolvedTarget === 'settings') {
    const desktopTabs = isDesktopSettingsTabsMode();
    if (requestedSettingsSubpage !== undefined) {
      openSettingsSubpage(
        requestedSettingsSubpage,
        pageChanged
          ? { animate: !instant, resetScroll: true, skipSave: true, restoreScroll: false, skipCloseSelect: shouldSlide }
          : { animate: !instant, resetScroll: true },
      );
    } else if (pageChanged) {
      if (desktopTabs) {
        if (!settingsSubpageInitialized || activeSettingsSubpage !== lastDesktopSettingsTab) {
          openSettingsSubpage(lastDesktopSettingsTab, {
            animate: false,
            resetScroll: false,
            skipSave: true,
            restoreScroll: false,
            deferSummaries: true,
            skipCloseSelect: shouldSlide,
          });
        }
      } else if (activeSettingsSubpage !== null || !settingsSubpageInitialized) {
        openSettingsSubpage(null, {
          animate: false,
          resetScroll: false,
          skipSave: true,
          restoreScroll: false,
          deferSummaries: shouldSlide,
          skipCloseSelect: shouldSlide,
        });
      }
    } else if (!desktopTabs) {
      syncSettingsOverviewSummaries();
    }
  }

  let restoredScrollTop = 0;
  if (matchedStage && shouldSlide && prevPageEl && nextPageEl && mainEl) {
    if (Math.abs(prevScrollTop - matchedStage.prevScrollTop) >= 1) {
      const boxTop = resolvedTarget === 'logs' ? 0 : (cachedMainContentBox?.top ?? 0);
      nextPageEl.style.top = `${prevScrollTop - matchedStage.targetScrollTop + boxTop}px`;
    }
    mainEl.classList.add('is-page-sliding', 'is-overlay-slide');
    nextPageEl.classList.remove('page-nav-stage', 'page-nav-stage-right', 'page-nav-stage-left');
    nextPageEl.classList.add('page-slide-overlay', forward ? 'page-slide-from-right' : 'page-slide-from-left');
    prevPageEl.classList.add('page-slide-leave-in-flow', forward ? 'page-slide-leave-left' : 'page-slide-leave-right');
    activeLeavingPage = prevPageEl;
    activeLeavingHeader = null;
    const onScrollIntent = () => settlePendingSlideNow();
    mainEl.addEventListener('touchstart', onScrollIntent, { passive: true, once: true });
    mainEl.addEventListener('wheel', onScrollIntent, { passive: true, once: true });
    activeOverlaySlide = {
      enteringEl: nextPageEl,
      leavingEl: prevPageEl,
      headerEl: matchedStage.headerEl,
      targetId: resolvedTarget,
      targetScrollTop: matchedStage.targetScrollTop,
      cleanupScrollIntent: () => {
        mainEl.removeEventListener('touchstart', onScrollIntent);
        mainEl.removeEventListener('wheel', onScrollIntent);
      },
    };
    const nextActiveScrollTop = resolvedTarget === 'logs' ? nextLogsScrollTop : matchedStage.targetScrollTop;
    mainEl.classList.toggle('is-scrolled', nextActiveScrollTop > 4);
  } else {
    if (shouldSlide && prevPageEl && nextPageEl && mainEl) {
      const targetScrollTop = resolvedTarget === 'settings' && requestedSettingsSubpage !== undefined
        ? 0
        : (viewScrollPositions.get(getViewScrollKey(resolvedTarget)) ?? 0);
      const leaveTop = (prevRectTop - mainRectTop) + targetScrollTop;
      mainEl.classList.add('is-page-sliding');
      if (!wasTargetWarmed) mainEl.classList.add('is-page-slide-prep');
      prevPageEl.style.top = `${leaveTop}px`;
      prevPageEl.style.left = `${leaveLeft}px`;
      prevPageEl.style.width = `${leaveWidth}px`;
      if (prevPageId === 'logs') {
        prevPageEl.style.height = `${leaveHeight}px`;
      } else if (prevPageEl.style.height) {
        prevPageEl.style.height = '';
      }
      const prevHeaderEl = prevPageEl.querySelector<HTMLElement>(':scope > .page-header');
      if (prevHeaderEl && leaveHeaderOffset > 0.5) {
        prevHeaderEl.style.transform = `translate3d(0, ${leaveHeaderOffset}px, 0)`;
        activeLeavingHeader = prevHeaderEl;
      } else {
        activeLeavingHeader = null;
      }
      prevPageEl.classList.add(forward ? 'page-slide-leave-left' : 'page-slide-leave-right');
      nextPageEl.classList.add(forward ? 'page-slide-from-right' : 'page-slide-from-left');
      activeLeavingPage = prevPageEl;
    }

    if (pageChanged && mainEl) {
      if (resolvedTarget === 'settings' && requestedSettingsSubpage !== undefined) {
        if (prevScrollTop >= 1) mainEl.scrollTo({ top: 0, behavior: 'auto' });
        mainEl.classList.remove('is-scrolled');
        viewScrollPositions.set(getViewScrollKey('settings'), 0);
      } else {
        restoredScrollTop = restoreViewScrollPosition(getViewScrollKey(resolvedTarget), prevScrollTop);
        const nextActiveScrollTop = resolvedTarget === 'logs' ? nextLogsScrollTop : restoredScrollTop;
        mainEl.classList.toggle('is-scrolled', nextActiveScrollTop > 4);
      }
      if (!shouldSlide) {
        window.dispatchEvent(new Event('bjut-page-scroll-sync'));
      }
    }
  }

  if (shouldSlide && prevPageEl && nextPageEl && mainEl) {
    // Close any open dropdown AFTER prevPageEl receives leaving geometry and slide classes
    // so the closing morph tracks the sliding/scrolled trigger seamlessly.
    CustomSelect.closeOpen();
    const animTarget = (resolvedTarget === 'billing-center'
      ? nextPageEl.querySelector<HTMLElement>(':scope > .page-header')
      : nextPageEl) || nextPageEl;
    let timer: number | null = null;
    let rafId = 0;
    const onAnimEnd = (event: AnimationEvent) => {
      if (event.target !== animTarget) return;
      if (event.animationName !== 'pageSlideFromRight' && event.animationName !== 'pageSlideFromLeft') return;
      clearPageSlideState(true);
    };
    const releasePrep = () => {
      rafId = 0;
      if (activeTransitionSeq !== pageTransitionSeq) return;
      mainEl.classList.remove('is-page-slide-prep');
      animTarget.addEventListener('animationend', onAnimEnd);
      timer = window.setTimeout(() => clearPageSlideState(true), 260);
    };
    if (matchedStage || wasTargetWarmed) {
      releasePrep();
    } else {
      rafId = window.requestAnimationFrame(() => {
        if (activeTransitionSeq !== pageTransitionSeq) return;
        releasePrep();
      });
    }
    cancelPageSlide = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (timer !== null) window.clearTimeout(timer);
      animTarget.removeEventListener('animationend', onAnimEnd);
    };
  }

  const runAfterPageSlide = (task: () => void) => {
    if (shouldSlide) {
      pendingPageTransitionTasks.push({ seq: activeTransitionSeq, run: task });
    } else {
      task();
    }
  };

  if (pageChanged && shouldSlide) {
    runAfterPageSlide(() => {
      window.dispatchEvent(new Event('bjut-page-scroll-sync'));
    });
  }

  if (resolvedTarget === 'settings' && requestedSettingsSubpage === undefined && pageChanged && shouldSlide) {
    runAfterPageSlide(() => {
      if (!activeSettingsSubpage) syncSettingsOverviewSummaries();
    });
  }

  runAfterPageSlide(() => {
    routerWorkbench?.onPage(resolvedTarget);
  });
  rechargeHours.setActive(resolvedTarget === 'billing-center' && activeBillingWorkbenchSection === 'recharge');
  if (resolvedTarget === 'diagnostics') {
    runAfterPageSlide(() => {
      void Promise.all([refreshAccountHealth(), refreshCredentialStorageHealth()]);
    });
  }
  if (resolvedTarget === 'logs') {
    if (shouldSlide) {
      runAfterPageSlide(() => {
        if (document.getElementById('logs')?.classList.contains('active')) {
          virtualLogs.setActive(true);
          virtualLogs.syncScrollButton(true);
          virtualLogs.syncScrubber();
        }
      });
    } else {
      virtualLogs.setActive(true);
    }
  } else {
    virtualLogs.setActive(false);
  }
  if (resolvedTarget === 'settings') {
    runAfterPageSlide(() => {
      void refreshPermissionHealth();
    });
  }
  if (resolvedTarget === 'billing-center') {
    activateBillingWorkbenchSection(activeBillingWorkbenchSection);
    const slideBillingGen = billingViewGeneration;
    const slideBillingData = billingCenterData;
    runAfterPageSlide(() => {
      if (
        billingViewGeneration !== slideBillingGen
        || billingCenterLoading
        || billingCenterData !== slideBillingData
        || Boolean(billingCenterMessage.textContent?.trim())
      ) {
        return;
      }
      renderBillingCenter(billingCenterData ? billingOverviewToUserInfo(billingCenterData.overview) : null);
    });
  }
  if (!syncNavEarly) {
    syncLiquidNav({ animate: !instant });
  }
}

function handleAndroidBack() {
  if (CustomSelect.closeOpen()) {
    return true;
  }
  if (headerMenus?.handleBack()) {
    return true;
  }
  if (document.querySelector('#onboarding-dialog:not(.hidden) form')) {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    return true;
  }
  const visibleModal = findTopmostVisibleOverlay();
  if (visibleModal) {
    if (visibleModal.id === 'tos-modal') {
      return true;
    }
    const dismiss = visibleModal.querySelector<HTMLElement>([
      '.basic-sheet-icon-btn.is-close',
      '.config-qr-close',
      '[data-cancel]',
      '.modal-close-btn',
      '.config-transfer-dialog [data-cancel]',
      '.image-captcha-overlay:not(.hidden) [data-cancel]',
      '#billing-webvpn-modal [data-cancel]',
      '.diagnostic-details-actions .btn-primary',
      '#btn-confirm-cancel',
      '#btn-alert-ok',
      '#btn-alipay-payment-close-icon',
      '#btn-wechat-payment-close-icon',
      '#btn-password-prompt-cancel',
      '#btn-router-connect-cancel',
      '#btn-cancel-network-profile',
      '#btn-switch-account-cancel',
      '#btn-list-manage-close',
      '#router-admin-editor [data-cancel]',
      '#btn-cancel-add',
      '#btn-cancel-edit',
      '#btn-setting-input-cancel',
      '#btn-cancel-delete',
      '#btn-sec-cancel',
      '#btn-update-cancel',
      '#btn-update-later',
    ].join(','));
    if (dismiss && !dismiss.hasAttribute('disabled')) {
      dismiss.click();
      return true;
    }
  }
  if (headerMenus?.isLogSearchOpen()) {
    headerMenus.setLogSearchOpen(false);
    return true;
  }
  const activePage = document.querySelector<HTMLElement>('.page.active')?.id;
  if (activePage === 'settings' && activeSettingsSubpage) {
    openSettingsSubpage(null);
    return true;
  }
  if (activePage && activePage !== 'dashboard') {
    activatePage('dashboard');
    return true;
  }
  if (activePage === 'dashboard' && dashboardLayout?.exitEditMode()) {
    return true;
  }
  return false;
}

if (IS_ANDROID) {
  window.__handleAndroidBack = handleAndroidBack;
  const predictiveBack = setupPredictiveBack({
    handleBack: handleAndroidBack,
    getActiveSettingsSubpage: () => activeSettingsSubpage,
    isLogSearchOpen: () => Boolean(headerMenus?.isLogSearchOpen()),
    isDashboardEditMode: () => Boolean(dashboardLayout?.isEditing()),
  });
  window.__predictiveBackStart = predictiveBack.start;
  window.__predictiveBackProgress = predictiveBack.progress;
  window.__predictiveBackCancel = predictiveBack.cancel;
  window.__predictiveBackCommit = predictiveBack.commit;
}

function setupNavigation() {
  navItems.forEach(item => {
    item.addEventListener('click', () => {
      const target = item.getAttribute('data-target');
      if (!target) return;
      if (
        target === 'settings'
        && !isDesktopSettingsTabsMode()
        && document.getElementById('settings')?.classList.contains('active')
        && activeSettingsSubpage
      ) {
        openSettingsSubpage(null);
        return;
      }
      activatePage(target);
    });
  });
  navPageLinks.forEach(link => {
    link.addEventListener('click', () => {
      const target = link.dataset.navPageTarget;
      if (!target) return;
      if (target === 'billing-center') {
        activateBillingWorkbenchSection('overview', false);
        activatePage(target, 'dashboard');
        if (!billingCenterData) void refreshBillingCenterData();
      } else {
        activatePage(target);
      }
    });
  });
  document.getElementById('btn-settings-back')?.addEventListener('click', () => {
    openSettingsSubpage(null);
  });
  document.getElementById('settings-home')?.addEventListener('click', (event) => {
    const item = (event.target as HTMLElement).closest<HTMLElement>('[data-settings-target]');
    const target = item?.dataset.settingsTarget;
    if (target) {
      openSettingsSubpage(target, {
        resetScroll: isDesktopSettingsTabsMode(),
        restoreScroll: !isDesktopSettingsTabsMode(),
      });
    }
  });
  if (isDesktopSettingsTabsMode()) {
    openSettingsSubpage(lastDesktopSettingsTab, {
      animate: false,
      resetScroll: false,
      skipSave: true,
      restoreScroll: false,
      deferSummaries: true,
    });
  }
  setLiquidNavStageHandler({
    stage: stageNavTargetPage,
    clear: clearStagedNavPage,
  });
  setupLiquidNav();
}

// Event Listeners
function setupEventListeners() {
  document.getElementById('setting-adaptive-network')!.addEventListener('change', async event => {
    const input = event.target as HTMLInputElement;
    const previous = localStorage.getItem('bjut_adaptive_network_checks');
    input.disabled = true;
    try {
      localStorage.setItem('bjut_adaptive_network_checks', String(input.checked));
      await syncConfigToRust();
      networkProgressView.markManualTrigger();
      await invoke('trigger_manual_check');
    } catch (error) {
      networkProgressView.clearManualTrigger();
      localStorage.setItem('bjut_adaptive_network_checks', previous || 'true'); input.checked = previous !== 'false';
      log('网络', `保存自适应检测设置失败：${String(error)}`, 'error');
    } finally { input.disabled = false; }
  });
  document.getElementById('btn-discovered-account-accept')!
    .addEventListener('click', () => void acceptDiscoveredCampusAccount());
  document.getElementById('btn-discovered-account-dismiss')!
    .addEventListener('click', () => void dismissDiscoveredCampusAccount());
  btnLogin.addEventListener('click', () => void manualLogin(false));
  btnSwitchAccount.addEventListener('click', () => void manualLogin(true));
  btnLogoutCurrent.addEventListener('click', () => void logoutCurrentCampusSession());
  btnRefreshBillingCenter.addEventListener('click', () => void refreshBillingCenterData());
  document.getElementById('btn-billing-webvpn')!.addEventListener('click', async () => {
    if (billingCenterLoading || billingRecordQueryBusy) return;
    const button = document.getElementById('btn-billing-webvpn') as HTMLButtonElement;
    button.disabled = true;
    try {
      const accounts = availableBillingAccounts().map(account => ({user:account.user,label:account.user}));
      if (!accounts.length) {
        await customAlert('请先在账号管理中保存统一认证账号和密码。');
        return;
      }
      const user = await loginBillingWebVpn(accounts, selectedBillingAccountUser());
      if (!user) return;
      setBillingWebVpnMode(true, user);
      await refreshBillingCenterData();
    } finally { button.disabled = false; }
  });
  document.getElementById('btn-billing-direct')!.addEventListener('click', () => {
    if (billingCenterLoading || billingRecordQueryBusy) return;
    setBillingWebVpnMode(false);
    void refreshBillingCenterData();
  });
  btnOpenBilling.addEventListener('click', () => {
    activatePage('billing-center', 'dashboard');
    if (!billingCenterData) void refreshBillingCenterData();
  });
  btnCloseBilling.addEventListener('click', () => activatePage('dashboard'));
  billingSectionNavButtons.forEach(button => {
    button.addEventListener('click', () => {
      if (button.closest('.nav-billing-tree')) {
        activatePage('billing-center', 'dashboard');
      }
      activateBillingWorkbenchSection(button.dataset.billingSectionTarget || '', false);
      if(!billingCenterData && button.dataset.billingSectionTarget!=='upstreams')void refreshBillingCenterData();
    });
    button.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      const group = button.closest('.nav-billing-tree, .billing-mobile-nav');
      const groupButtons = Array.from(
        group?.querySelectorAll<HTMLButtonElement>('[data-billing-section-target]') || [],
      ).filter(button=>!button.hidden);
      const index = groupButtons.indexOf(button);
      if (index < 0 || groupButtons.length === 0) return;
      const backwards = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
      const nextIndex = (index + (backwards ? -1 : 1) + groupButtons.length) % groupButtons.length;
      const nextButton = groupButtons[nextIndex];
      nextButton.focus();
      activateBillingWorkbenchSection(nextButton.dataset.billingSectionTarget || '', false);
    });
  });
  billingSectionShortcuts.forEach(button => {
    button.addEventListener('click', () => {
      const section = button.dataset.billingSectionShortcut || '';
      activateBillingWorkbenchSection(section, false);
      billingSectionNavButtons.find(item => (
        item.dataset.billingSectionTarget === section && item.offsetParent !== null
      ))?.focus();
    });
  });
  btnToggleBillingMauth.addEventListener('click', () => void toggleBillingMauth());
  btnExportBillingRecords.addEventListener('click', () => void exportBillingRecords(false));
  btnExportAllBillingRecords.addEventListener('click', () => void exportBillingRecords(true));
  btnQueryBillingRecords.addEventListener('click', () => void queryBillingRecords(1));
  btnBillingRecordPrev.addEventListener('click', () => {
    const state = currentBillingRecordQueryState();
    if (state.page > 1) void queryBillingRecords(state.page - 1);
  });
  btnBillingRecordNext.addEventListener('click', () => {
    const state = currentBillingRecordQueryState();
    void queryBillingRecords(state.page + 1);
  });
  billingPackageOptions.addEventListener('click', event => {
    const option = (event.target as HTMLElement).closest<HTMLButtonElement>('.billing-package-option[data-package-id]');
    if (!option) return;
    selectedBillingPackageId = option.dataset.packageId || '';
    billingPackageOptions.querySelectorAll('.billing-package-option').forEach(element => {
      element.classList.toggle('selected', element === option);
      element.setAttribute('aria-pressed', String(element === option));
    });
    updateBillingPackageActionButton();
  });
  btnBillingStopNow.addEventListener('click', () => void performConfirmedBillingAction(
    { action: 'stopNow' },
    '立即停机',
    '停机后该账号将无法继续使用校园网，并停止计费。确定立即停机吗？',
    btnBillingStopNow,
  ));
  btnBillingReopenNow.addEventListener('click', () => void performConfirmedBillingAction(
    { action: 'reopenNow' },
    '立即复通',
    '复通成功后账号将恢复校园网使用并继续计费；余额不足时可能失败。确定继续吗？',
    btnBillingReopenNow,
  ));
  btnBillingPackage.addEventListener('click', () => {
    const option = billingCenterData?.service.packageOptions.find(item => item.id === selectedBillingPackageId);
    if (!option) {
      void customAlert('请先选择一个可预约套餐。');
      return;
    }
    const selectsCurrentPackage = billingPackageOptionIsCurrent(option, billingCenterData!.service);
    const restoresCurrentPackage = hasDistinctBillingPackageReservation && selectsCurrentPackage;
    void performConfirmedBillingAction(
      restoresCurrentPackage
        ? { action: 'cancelPackage' }
        : { action: 'schedulePackage', packageId: option.id },
      restoresCurrentPackage ? '下一周期沿用当前套餐' : '预约套餐',
      restoresCurrentPackage
        ? `确定取消“${billingCenterData?.service.scheduledPackage || '已预约套餐'}”，让下一周期继续使用“${option.name}”吗？`
        : `确定将下一周期套餐调整为“${option.name}”吗？新套餐通常在下一计费周期生效。`,
      btnBillingPackage,
    );
  });
  btnBillingCancelPackage.addEventListener('click', () => void performConfirmedBillingAction(
    { action: 'cancelPackage' }, '取消套餐预约', '确定取消当前套餐预约吗？', btnBillingCancelPackage,
  ));
  btnBillingConsumeLimit.addEventListener('click', () => {
    const value = billingConsumeLimit.value.trim();
    if (!/^\d+(?:\.\d{1,2})?$/.test(value) || Number(value) > 999999) {
      void customAlert('消费限额必须是 0–999999 的非负数字，最多两位小数。');
      return;
    }
    void performConfirmedBillingAction(
      { action: 'setConsumeLimit', consumeLimit: value },
      '修改消费保护',
      value === '999999' ? '确定取消消费限额吗？' : `确定将本周期消费限额调整为 ${value} 元吗？`,
      btnBillingConsumeLimit,
    );
  });
  btnBillingBindMac.addEventListener('click', () => {
    const mac = normalizeBillingMac(billingBindMac.value);
    if (!/^[0-9A-F]{12}$/.test(mac)) {
      void customAlert('请输入由 12 位十六进制字符组成的 MAC 地址。');
      return;
    }
    void performConfirmedBillingAction(
      { action: 'bindMac', mac }, '绑定设备', `确定将 MAC ${mac.match(/.{2}/g)?.join('-')} 绑定到当前账号吗？`, btnBillingBindMac,
    );
  });
  billingDeviceList.addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('.action-billing-unbind-mac');
    if (!button?.dataset.mac) return;
    void performConfirmedBillingAction(
      { action: 'unbindMac', mac: button.dataset.mac },
      '解除设备绑定',
      `解除 ${button.dataset.mac} 后，无感认证可能不再识别该设备。确定继续吗？`,
      button,
    );
  });
  billingPasswordForm.addEventListener('submit', event => {
    event.preventDefault();
    const oldPassword = billingOldPassword.value;
    const newPassword = billingNewPassword.value;
    if (!oldPassword || !newPassword || newPassword !== billingConfirmPassword.value) {
      void customAlert('请填写当前密码，并确保两次输入的新密码一致。');
      return;
    }
    void performConfirmedBillingAction(
      { action: 'changePassword', oldPassword, newPassword },
      '修改统一认证密码',
      '修改成功后旧密码会立即失效，校园网登录和统一认证均会使用新密码；App 会同步更新安全存储。确定继续吗？',
      btnBillingPassword,
    );
  });
  billingRechargeForm.addEventListener('submit', event => {
    event.preventDefault();
    if (activeRechargeMethod === 'alipay') void prepareAndOpenAlipayRecharge();
    else if (activeRechargeMethod === 'wechat') void prepareAndOpenWechatRecharge();
    else void prepareAndConfirmNetworkRecharge();
  });
  btnBillingTopUpPackage.addEventListener('click', () => {
    const suggestion = topUpPackageSuggestion();
    if (!suggestion || suggestion.alreadyCovered) return;
    billingRechargeAmount.value = suggestion.amount;
    setVisible(billingRechargePreview, false);
    billingRechargeState.textContent =
      `已按${suggestion.packageName}和校园网返回的当前余额，向上取整补足 ${suggestion.amount} 元；提交前仍会再次核对账户。`;
  });
  billingRechargeMethodButtons.forEach(button => {
    button.addEventListener('click', () => {
      activateRechargeMethod((button.dataset.rechargeMethodTarget || '') as RechargeMethod);
    });
  });
  btnBillingAlipayShowPayment.addEventListener('click', () => {
    void showAlipayPaymentModal(btnBillingAlipayShowPayment);
  });
  btnBillingAlipayTransfer.addEventListener('click', () => {
    void completeAlipayNetworkRecharge(false, true);
  });
  btnAlipayPaymentOpen.addEventListener('click', () => void openActiveAlipayPayment());
  btnAlipayPaymentCopy.addEventListener('click', () => void copyActiveAlipayPayment());
  btnAlipayPaymentComplete.addEventListener('click', () => {
    void completeAlipayNetworkRecharge(false, alipayArrivalReady);
  });
  btnAlipayPaymentClose.addEventListener('click', closeAlipayPaymentModal);
  btnAlipayPaymentCloseIcon.addEventListener('click', closeAlipayPaymentModal);
  alipayPaymentModal.addEventListener('click', event => {
    if (event.target === alipayPaymentModal) closeAlipayPaymentModal();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !alipayPaymentModal.classList.contains('hidden')) {
      event.preventDefault();
      closeAlipayPaymentModal();
    }
  });
  window.addEventListener('focus', () => scheduleAlipayAutomaticCompletionCheck());
  window.addEventListener('focus', scheduleWechatAutomaticCompletionCheck);
  btnBillingWechatContinue.addEventListener('click', () => void completeWechatNetworkRecharge(false));
  btnBillingWechatShowPayment.addEventListener('click', () => {
    void showWechatPaymentModal(btnBillingWechatShowPayment);
  });
  btnWechatPaymentOpen.addEventListener('click', () => void openActiveWechatPayment());
  btnWechatPaymentCopy.addEventListener('click', () => void copyActiveWechatPaymentRelay());
  btnWechatPaymentComplete.addEventListener('click', () => void completeWechatNetworkRecharge(false));
  btnWechatPaymentClose.addEventListener('click', closeWechatPaymentModal);
  btnWechatPaymentCloseIcon.addEventListener('click', closeWechatPaymentModal);
  wechatPaymentModal.addEventListener('click', event => {
    if (event.target === wechatPaymentModal) closeWechatPaymentModal();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !wechatPaymentModal.classList.contains('hidden')) {
      event.preventDefault();
      closeWechatPaymentModal();
    }
  });
  billingQuestionsForm.addEventListener('submit', event => {
    event.preventDefault();
    if (!billingQuestionPassword.value) {
      void customAlert('请输入当前密码。');
      return;
    }
    const questions = billingQuestionAnswers();
    if (!questions) return;
    void performConfirmedBillingAction(
      { action: 'updateQuestions', oldPassword: billingQuestionPassword.value, questions },
      '更新密码保护',
      '密码保护答案遗失后可能无法找回，请确认已经记录。确定更新吗？',
      btnBillingQuestions,
    );
  });
  billingOnlineList.addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('.action-billing-disconnect');
    if (button) void disconnectBillingSession(button);
  });

  btnTogglePermissions.addEventListener('click', () => {
    setPermissionHealthCollapsed(!permissionHealthGroup.classList.contains('is-collapsed'));
  });
  btnRefreshPermissions.addEventListener('click', () => void refreshPermissionHealth());
  permissionHealthList.addEventListener('click', async event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('.action-permission-settings');
    const permission = button?.dataset.permission;
    if (!permission) return;
    const androidBridge = window.AndroidBridge;
    if (androidBridge?.openPermissionSettings) {
      androidBridge.openPermissionSettings(permission);
      return;
    }
    if (permission === 'notifications') {
      try {
        const notification = await import('@tauri-apps/plugin-notification');
        await notification.requestPermission();
      } finally {
        await refreshPermissionHealth();
      }
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && document.getElementById('settings')?.classList.contains('active')) {
      window.setTimeout(() => void refreshPermissionHealth(), 250);
    }
  });

  btnRunDiagnostics.addEventListener('click', () => void runDiagnostics());
  btnRestartLgnAdapter.addEventListener('click', () => void restartDiagnosticAdapter());
  btnCopyDiagnostics.addEventListener('click', async () => {
    if (!lastDiagnosticReport) return;
    try {
      await writeTextToClipboard(diagnosticReportText(lastDiagnosticReport));
      await customAlert('诊断报告已复制到剪贴板。');
    } catch (error) {
      await customAlert(`复制诊断报告失败：${String(error)}`);
    }
  });
  btnResetAllHealth.addEventListener('click', async () => {
    if (!window.__TAURI__) return;
    btnResetAllHealth.setAttribute('disabled', '');
    try {
      await invoke('reset_account_health', { user: null });
      await refreshAccountHealth();
      log('账号管理', '已解除全部账号的失败熔断');
    } finally {
      btnResetAllHealth.removeAttribute('disabled');
    }
  });
  accountHealthList.addEventListener('click', async event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('.action-reset-health');
    if (!button?.dataset.user || !window.__TAURI__) return;
    button.disabled = true;
    try {
      await invoke('reset_account_health', { user: button.dataset.user });
      await refreshAccountHealth();
      log('账号管理', `已解除账号 ${button.dataset.user} 的失败熔断`);
    } catch (error) {
      await customAlert(`解除失败：${String(error)}`);
      button.disabled = false;
    }
  });

  document.getElementById('btn-add-network-profile')!.addEventListener('click', () => openNetworkProfileModal());
  document.getElementById('btn-cancel-network-profile')!.addEventListener('click', () => {
    networkProfileModal.classList.add('hidden');
    networkProfileForm.reset();
  });
  networkProfileForm.addEventListener('submit', async event => {
    event.preventDefault();
    const index = parseInt((document.getElementById('network-profile-index') as HTMLInputElement).value, 10);
    const selectedAccount = networkProfileAccountSelect.value;
    const intervalValue = (document.getElementById('network-profile-interval') as HTMLInputElement).value;
    const intervalBgValue = (document.getElementById('network-profile-interval-bg') as HTMLInputElement).value;
    const autoLoginTypes = {
      type1: (document.getElementById('network-profile-auto-type1') as HTMLInputElement).checked,
      type2: (document.getElementById('network-profile-auto-type2') as HTMLInputElement).checked,
      type3: (document.getElementById('network-profile-auto-type3') as HTMLInputElement).checked,
    };
    const profile: NetworkProfile = {
      id: index >= 0 ? networkProfilesCache[index].id : `profile-${Date.now()}`,
      name: (document.getElementById('network-profile-name') as HTMLInputElement).value.trim(),
      enabled: index >= 0 ? networkProfilesCache[index].enabled : true,
      ssid: (document.getElementById('network-profile-ssid') as HTMLInputElement).value.trim(),
      bssid: (document.getElementById('network-profile-bssid') as HTMLInputElement).value.trim(),
      login_type: networkProfileProtocolSelect.value,
      account_order: selectedAccount ? [selectedAccount] : [],
      auto_login: Object.values(autoLoginTypes).some(Boolean),
      auto_login_types: autoLoginTypes,
      check_interval: intervalValue ? Math.max(5, parseInt(intervalValue, 10)) : null,
      check_interval_bg: intervalBgValue ? Math.max(5, parseInt(intervalBgValue, 10)) : null,
    };
    if (!profile.name || (!profile.ssid && profile.login_type !== 'wired')) {
      await customAlert('请输入档案名称；SSID 留空时应选择“校园有线”协议。');
      return;
    }
    if (index >= 0) networkProfilesCache[index] = profile;
    else networkProfilesCache.push(profile);
    try {
      await persistNetworkProfiles();
      networkProfileModal.classList.add('hidden');
      networkProfileForm.reset();
      log('网络档案', `已保存档案：${profile.name}`);
    } catch (error) {
      await customAlert(`保存网络档案失败：${String(error)}`);
    }
  });
  networkProfilesList.addEventListener('click', async event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-index]');
    if (!button) return;
    const index = parseInt(button.dataset.index || '-1', 10);
    if (index < 0 || index >= networkProfilesCache.length) return;
    if (button.classList.contains('action-edit-profile')) {
      openNetworkProfileModal(index);
      return;
    }
    if (button.classList.contains('action-toggle-profile')) {
      networkProfilesCache[index].enabled = !networkProfilesCache[index].enabled;
    } else if (button.classList.contains('action-delete-profile')) {
      if (!await customConfirm(`确定删除网络档案“${networkProfilesCache[index].name}”吗？`)) return;
      networkProfilesCache.splice(index, 1);
    }
    await persistNetworkProfiles().catch(error => customAlert(`保存失败：${String(error)}`));
  });

  settingAndroidNotificationMode.addEventListener('change', () => {
    renderAndroidNotificationModeDescription();
    saveAndroidNotificationSetting(
      'bjut_android_notification_mode',
      settingAndroidNotificationMode.value === 'separate' ? 'separate' : 'combined',
    );
  });
  settingAndroidNotifyNetworkStatus.addEventListener('change', () => {
    saveAndroidNotificationSetting('bjut_android_notify_network_status', String(settingAndroidNotifyNetworkStatus.checked));
  });
  settingAndroidNotifyLoginResults.addEventListener('change', () => {
    saveAndroidNotificationSetting('bjut_android_notify_login_results', String(settingAndroidNotifyLoginResults.checked));
  });
  settingAndroidNotifyBackgroundErrors.addEventListener('change', () => {
    saveAndroidNotificationSetting('bjut_android_notify_background_errors', String(settingAndroidNotifyBackgroundErrors.checked));
  });
  settingUsageAlerts.addEventListener('change', () => saveUsageAlertSetting(settingUsageAlerts.checked));
  settingAndroidNotifyUsageAlerts.addEventListener('change', () => saveUsageAlertSetting(settingAndroidNotifyUsageAlerts.checked));
  settingAuthStack.addEventListener('change', async () => {
    const previous = localStorage.getItem('bjut_auth_stack') || 'auto';
    const next = settingAuthStack.value || 'auto';
    localStorage.setItem('bjut_auth_stack', next);
    try {
      await syncConfigToRust();
    } catch (error) {
      localStorage.setItem('bjut_auth_stack', previous);
      settingAuthStack.value = previous;
      void customAlert(`认证地址族保存失败：${String(error)}`);
    }
  });
  settingVpnCompatibility.addEventListener('change', async () => {
    const value = settingVpnCompatibility.value || 'high';
    const previous = localStorage.getItem('bjut_vpn_compatibility') || 'high';
    if (value === 'maximum') {
      const confirmed = await customConfirm(
        '最高兼容模式会通过 HTTP + IP 访问校园认证与计费系统，账号、密码和会话不受 TLS 加密保护。\n\n该模式仅临时启用 15 分钟，随后自动回退到 HTTPS 高兼容模式。是否继续？',
        '确认启用明文传输',
      );
      if (!confirmed) {
        settingVpnCompatibility.value = previous;
        return;
      }
      vpnMaximumUntil = Math.floor(Date.now() / 1000) + 15 * 60;
      scheduleVpnMaximumRollback();
    } else {
      vpnMaximumUntil = 0;
      if (vpnMaximumRollbackTimer !== null) window.clearTimeout(vpnMaximumRollbackTimer);
      vpnMaximumRollbackTimer = null;
    }
    saveSetting('bjut_vpn_compatibility', value);
    syncSettingsOverviewSummaries();
    const labels: Record<string, string> = {
      minimum: '最低兼容（HTTPS + 系统 DNS）',
      low: '较低兼容（HTTPS + 校园网 DNS）',
      high: '高兼容（HTTPS + 固定地址）',
      maximum: '最高兼容（HTTP + IP，账密明文传输）',
    };
    log('设置', `VPN 共存兼容等级已切换为${labels[value] || labels.high}`);
  });
  settingBalanceThreshold.addEventListener('change', () => {
    const value = Math.max(0, parseFloat(settingBalanceThreshold.value) || 0);
    settingBalanceThreshold.value = String(value);
    syncSettingInputDisplays();
    saveSetting('bjut_balance_alert_threshold', String(value));
  });
  settingFlowThreshold.addEventListener('change', () => {
    const value = Math.max(0, parseFloat(settingFlowThreshold.value) || 0);
    settingFlowThreshold.value = String(value);
    syncSettingInputDisplays();
    saveSetting('bjut_flow_alert_threshold', String(value));
  });
  
  // Add modal toggle
  btnShowAdd.addEventListener('click', () => {
    resetSensitivePasswordInput(addAccPassword);
    addModal.classList.remove('hidden');
  });
  btnCancelAdd.addEventListener('click', () => {
    resetSensitivePasswordInput(addAccPassword);
    addModal.classList.add('hidden');
    addAccountForm.reset();
  });

  addAccountForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const user = (document.getElementById('acc-username') as HTMLInputElement).value.trim();
    const pass = (document.getElementById('acc-password') as HTMLInputElement).value;
    
    if (user && pass) {
      const previousAccounts = getAccounts();
      if (previousAccounts.find(account => account.user === user)) {
        customAlert('该账号已存在');
        return;
      }
      const nextAccounts = [
        ...previousAccounts.map(account => ({ ...account })),
        { user, pass, hasPassword: true, isDefault: previousAccounts.length === 0, isDisabled: false },
      ];
      const submitButton = addAccountForm.querySelector<HTMLButtonElement>('button[type="submit"]');
      if (submitButton) submitButton.disabled = true;
      try {
        await saveAccounts(nextAccounts);
        renderAccounts();
        addAccountForm.reset();
        resetSensitivePasswordInput(addAccPassword);
        addModal.classList.add('hidden');
        log('账号管理', `已添加账号: ${user}`);
      } catch (error) {
        accountsCache = previousAccounts;
        renderAccounts();
        await customAlert(`添加账号失败，未保存任何更改：${String(error)}`);
      } finally {
        if (submitButton) submitButton.disabled = false;
      }
    }
  });

  btnClearLogs.addEventListener('click', () => {
    virtualLogs.clear();
    if (window.__TAURI__) {
      invoke('clear_all_logs').catch(e => console.error(e));
    }
    window.AndroidBridge?.clearServiceLogs?.();
  });

  btnDiagnosticBundle.addEventListener('click', async () => {
    if (!window.__TAURI__) return;
    btnDiagnosticBundle.disabled = true;
    try {
      const bundle = await invoke<string>('create_diagnostic_bundle');
      const data=JSON.parse(bundle);data.router=routerWorkbench?.diagnosticBundle() || null;
      await writeTextToClipboard(JSON.stringify(data,null,2));
      await customAlert('脱敏诊断包已复制到剪贴板。账号、密码、本地 IP 与 BSSID 不会包含在诊断包中。');
    } catch (error) {
      await customAlert(`生成诊断包失败：${String(error)}`);
    } finally {
      btnDiagnosticBundle.disabled = false;
    }
  });

  btnExportLogs.addEventListener('click', async () => {
    try {
      if (virtualLogs.getSourceMode() === 'router') {
        const routerText = (virtualLogs.formatFilteredLogsText() || routerWorkbench?.logText() || '').trim();
        if (!routerText) {
          await customAlert('当前没有可导出的路由器日志。');
          return;
        }
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const blob = new Blob([routerText], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `BJUT-AL-router-logs-${stamp}.log`;
        anchor.click();
        URL.revokeObjectURL(url);
        return;
      }
      const androidBridge = window.AndroidBridge;
      if (window.__TAURI__ && androidBridge?.exportLogs) {
        const launched = Boolean(androidBridge.exportLogs());
        if (!launched) await customAlert('当前没有可导出的日志，或系统分享窗口启动失败。');
        return;
      }
      if (window.__TAURI__) {
        const destination = await invoke<string>('export_logs');
        await customAlert(`完整日志已导出到：\n${destination}`);
        return;
      }
      await virtualLogs.ensureLoaded();
      const text = virtualLogs.formatFilteredLogsText();
      if (!text.trim()) {
        await customAlert('当前没有可导出的日志。');
        return;
      }
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `BJUT-AL-logs-${new Date().toISOString().replace(/[:.]/g, '-')}.log`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      await customAlert(`导出日志失败：${String(error)}`);
    }
  });

  // Floating scroll-to-bottom FAB is managed by VirtualLogsController.

  settingAutoLogin.addEventListener('change', async (e) => {
    autoLoginEnabled = (e.target as HTMLInputElement).checked;
    saveSetting('bjut_auto_login', autoLoginEnabled.toString());
    syncSettingsOverviewSummaries();
    log('设置', `自动登录已${autoLoginEnabled ? '开启' : '关闭'}`);
    
    if (window.__TAURI__) {
      if (autoLoginEnabled) {
        if (window.AndroidBridge) {
          await customAlert('开启后，App 会申请后台位置与通知权限，并启动前台服务，以便在界面关闭后继续检测校园网。系统还会询问是否忽略电池优化；你可以稍后在权限健康中心调整这些权限。', 'Android 后台自动登录');
          
          try {
            window.AndroidBridge.requestBackgroundPermissions();
            window.AndroidBridge.requestBatteryOptimizations();
            window.AndroidBridge.startKeepAliveService();
            log('系统', '已开启后台保活服务，并申请后台权限');
          } catch (e) {
            console.error('Failed to request background services:', e);
          }
        }
      } else {
        if (window.AndroidBridge) {
          try {
            window.AndroidBridge.stopKeepAliveService();
            log('系统', '已停止后台保活服务');
          } catch (e) {
            console.error('Failed to stop background service:', e);
          }
        }
      }
    }
  });

  settingCheckInterval.addEventListener('change', (e) => {
    const val = parseInt((e.target as HTMLInputElement).value, 10);
    if (val >= 5) {
      checkInterval = val;
      settingCheckInterval.value = String(val);
      syncSettingInputDisplays();
      saveSetting('bjut_check_interval', checkInterval.toString());
      log('设置', `前台检测间隔设置为 ${val} 秒`);
      startConnectivityCheckLoop();
    } else {
      settingCheckInterval.value = String(checkInterval);
      syncSettingInputDisplays();
    }
  });

  if (settingWifiChangeDetect) {
    settingWifiChangeDetect.addEventListener('change', (e) => {
      wifiChangeDetectEnabled = (e.target as HTMLInputElement).checked;
      saveSetting('bjut_wifi_change_detect', wifiChangeDetectEnabled.toString());
      log('设置', `Wi-Fi 变更检测已${wifiChangeDetectEnabled ? '开启' : '关闭'}`);
      if (wifiChangeDetectEnabled) {
        startWifiChangeCheckLoop();
      } else {
        if (wifiChangeTimer) {
          clearTimeout(wifiChangeTimer);
          wifiChangeTimer = null;
        }
      }
    });
  }

  if (settingAutostart) {
    settingAutostart.addEventListener('change', async (e) => {
      const enabled = (e.target as HTMLInputElement).checked;
      if (window.__TAURI__) {
        try {
          const { enable, disable } = await import('@tauri-apps/plugin-autostart');
          if (enabled) {
            await enable();
            log('设置', '已启用开机自启动');
          } else {
            await disable();
            log('设置', '已停用开机自启动');
          }
        } catch (err) {
          console.error('Failed to change autostart status:', err);
          log('设置', `设置开机自启动失败: ${String(err)}`);
          settingAutostart.checked = !enabled; // revert
        }
      }
    });
  }

  const settingCheckIntervalBg = document.getElementById('setting-check-interval-bg') as HTMLInputElement;
  if (settingCheckIntervalBg) {
    let checkIntervalBg = parseInt(localStorage.getItem('bjut_check_interval_bg') || '60', 10);
    settingCheckIntervalBg.value = checkIntervalBg.toString();
    syncSettingInputDisplays();
    settingCheckIntervalBg.addEventListener('change', (e) => {
      const val = parseInt((e.target as HTMLInputElement).value, 10);
      if (val >= 5) {
        checkIntervalBg = val;
        settingCheckIntervalBg.value = String(val);
        syncSettingInputDisplays();
        saveSetting('bjut_check_interval_bg', checkIntervalBg.toString());
        log('设置', `后台检测间隔设置为 ${val} 秒`);
        startConnectivityCheckLoop();
      } else {
        settingCheckIntervalBg.value = String(checkIntervalBg);
        syncSettingInputDisplays();
      }
    });
  }

  // Advanced Settings Events
  syncMacosOnlyVisibility();
  const settingMacosDock = document.getElementById('setting-macos-dock') as HTMLInputElement;
  if (settingMacosDock) {
    const dockEnabled = localStorage.getItem('bjut_macos_dock') !== 'false';
    const isMacos = document.body.classList.contains('is-macos') || navigator.userAgent.includes('Mac OS X');
    settingMacosDock.checked = dockEnabled;
    settingMacosDock.addEventListener('change', async (e) => {
      const enabled = (e.target as HTMLInputElement).checked;
      localStorage.setItem('bjut_macos_dock', enabled.toString());
      log('设置', `已${enabled ? '启用' : '关闭'}在程序坞显示图标`);
      if (window.__TAURI__ && isMacos) {
        try {
          await invoke('set_dock_visible', { visible: enabled });
        } catch (err) {
          console.error('Failed to toggle macOS dock icon:', err);
        }
      }
    });
  }

  const toggleDashboardFlowCard = () => {
    if (dashboardLayout?.isEditing()) return;
    const isTotal = infoFlowCard.classList.contains('is-total-mode');
    flowCardModeOverride = isTotal ? 'plan' : 'total';
    renderDashboardTrafficCards();
  };
  infoFlowCard.addEventListener('click', toggleDashboardFlowCard);
  infoFlowCard.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      toggleDashboardFlowCard();
    }
  });

  const settingMoreOptions = document.getElementById('setting-more-options') as HTMLInputElement;
  const dashboardOverrideOptions = document.getElementById('dashboard-override-options');
  
  if (settingMoreOptions && dashboardOverrideOptions) {
    const isMoreOptionsEnabled = dashboardLayout
      ? !dashboardLayout.isWidgetHidden('override-options')
      : localStorage.getItem('bjut_more_options') === 'true';
    localStorage.setItem('bjut_more_options', isMoreOptionsEnabled.toString());
    settingMoreOptions.checked = isMoreOptionsEnabled;
    if (!dashboardLayout) {
      dashboardOverrideOptions.hidden = !isMoreOptionsEnabled;
    }
    
    settingMoreOptions.addEventListener('change', (e) => {
      const enabled = (e.target as HTMLInputElement).checked;
      localStorage.setItem('bjut_more_options', enabled.toString());
      if (dashboardLayout) {
        dashboardLayout.setWidgetHidden('override-options', !enabled, { silent: true, animate: true });
      } else {
        setVisible(dashboardOverrideOptions, enabled);
      }
      log('设置', `更多控制台选项已${enabled ? '开启' : '关闭'}`);
    });
  }

  if (overrideAccountSelect) {
    overrideAccountSelect.addEventListener('change', (e) => {
      if (e.target.value === 'add') {
        overrideAccountSelect.value = 'auto'; // Reset
        addModal.classList.remove('hidden');
      }
    });
  }

  const persistAppearanceSelection = async (
    theme: ReturnType<typeof normalizeAppTheme>,
    accent: ReturnType<typeof normalizeAccentColor>,
    colorMode: ReturnType<typeof normalizeAppearanceColorMode>,
    previousTheme: ReturnType<typeof normalizeAppTheme>,
    previousAccent: ReturnType<typeof normalizeAccentColor>,
    previousColorMode: ReturnType<typeof normalizeAppearanceColorMode>,
    label: string,
  ) => {
    settingTheme.setDisabled(true);
    settingAccentColor.setDisabled(true);
    settingColorMode.setDisabled(true);
    localStorage.setItem('bjut_theme', theme);
    localStorage.setItem('bjut_accent_color', accent);
    localStorage.setItem('bjut_color_mode', colorMode);
    applyAppearance(theme, accent, colorMode);
    syncSettingsOverviewSummaries();
    try {
      await syncConfigToRust();
    } catch (error) {
      localStorage.setItem('bjut_theme', previousTheme);
      localStorage.setItem('bjut_accent_color', previousAccent);
      localStorage.setItem('bjut_color_mode', previousColorMode);
      settingTheme.value = previousTheme;
      settingAccentColor.value = previousAccent;
      settingColorMode.value = previousColorMode;
      applyAppearance(previousTheme, previousAccent, previousColorMode);
      console.error(`Failed to persist ${label}:`, error);
      await customAlert(`${label}保存失败，已恢复原设置：${String(error)}`);
    } finally {
      settingTheme.setDisabled(false);
      settingAccentColor.setDisabled(false);
      settingColorMode.setDisabled(false);
    }
  };

  settingTheme.addEventListener('change', event => {
    const previousTheme = normalizeAppTheme(localStorage.getItem('bjut_theme'));
    const previousAccent = normalizeAccentColor(localStorage.getItem('bjut_accent_color'));
    const previousColorMode = normalizeAppearanceColorMode(localStorage.getItem('bjut_color_mode'));
    void persistAppearanceSelection(
      normalizeAppTheme(event.target.value),
      previousAccent,
      previousColorMode,
      previousTheme,
      previousAccent,
      previousColorMode,
      '主题',
    );
  });

  settingAccentColor.addEventListener('change', event => {
    const previousTheme = normalizeAppTheme(localStorage.getItem('bjut_theme'));
    const previousAccent = normalizeAccentColor(localStorage.getItem('bjut_accent_color'));
    const previousColorMode = normalizeAppearanceColorMode(localStorage.getItem('bjut_color_mode'));
    void persistAppearanceSelection(
      previousTheme,
      normalizeAccentColor(event.target.value),
      previousColorMode,
      previousTheme,
      previousAccent,
      previousColorMode,
      '强调色',
    );
  });

  settingColorMode.addEventListener('change', event => {
    const previousTheme = normalizeAppTheme(localStorage.getItem('bjut_theme'));
    const previousAccent = normalizeAccentColor(localStorage.getItem('bjut_accent_color'));
    const previousColorMode = normalizeAppearanceColorMode(localStorage.getItem('bjut_color_mode'));
    void persistAppearanceSelection(
      previousTheme,
      previousAccent,
      normalizeAppearanceColorMode(event.target.value),
      previousTheme,
      previousAccent,
      previousColorMode,
      '明暗模式',
    );
  });

  if (settingLogLevel) {
    settingLogLevel.addEventListener('change', (e) => {
      const level = e.target.value;
      saveSetting('bjut_log_level', level);
      log('设置', `日志详细等级已设置为 ${level.toUpperCase()}`);
    });
  }

  const btnManualUpdate = document.getElementById('btn-manual-update');
  if (btnManualUpdate) {
    btnManualUpdate.addEventListener('click', async () => {
      if (isChecking) return;
      isChecking = true;
      const btnIcon = btnManualUpdate.querySelector('i');
      if (btnIcon) btnIcon.style.animation = 'spin 0.8s linear infinite';
      
      log('网络', '手动触发网络连通性检测...', 'info');
      
      const safetyTimeout = setTimeout(() => {
        isChecking = false;
        if (btnIcon) btnIcon.style.animation = '';
      }, 10000);

      if (window.__TAURI__) {
        try {
          networkProgressView.markManualTrigger();
          await invoke('trigger_manual_check');
        } catch (err) {
          networkProgressView.clearManualTrigger();
          console.error('Failed to trigger manual check in Rust:', err);
          isChecking = false;
          clearTimeout(safetyTimeout);
          if (btnIcon) btnIcon.style.animation = '';
        }
      } else {
        try {
          networkProgressView.markManualTrigger();
          await checkNetwork();
        } finally {
          networkProgressView.clearManualTrigger();
          isChecking = false;
          clearTimeout(safetyTimeout);
          if (btnIcon) btnIcon.style.animation = '';
        }
      }
    });
  }

  if (settingUpdateChannel) {
    settingUpdateChannel.addEventListener('change', (e) => {
      const channel = e.target.value === 'prerelease' ? 'prerelease' : 'release';
      saveSetting('bjut_update_channel', channel);
      syncSettingsOverviewSummaries();
      log('设置', `更新通道已设置为 ${channel === 'release' ? '正式版' : '预览版'}`);
    });
  }
  if (settingAutoCheckUpdates) {
    settingAutoCheckUpdates.addEventListener('change', () => {
      const enabled = settingAutoCheckUpdates.checked;
      saveSetting('bjut_auto_check_updates', String(enabled));
      log('设置', `自动检查更新已${enabled ? '开启' : '关闭'}`);
    });
  }
  if (settingUpdateCheckInterval) {
    settingUpdateCheckInterval.addEventListener('change', (e) => {
      const interval = normalizeUpdateCheckInterval(e.target.value);
      saveSetting('bjut_update_check_interval', interval);
      const label = interval === 'startup' ? '每次启动' : interval === 'weekly' ? '每周一次' : '每天一次';
      log('设置', `检查更新频率已设置为 ${label}`);
    });
  }
  document.getElementById('btn-cancel-update-check')?.addEventListener('click', () => {
    activeUpdateQueryController?.abort();
  });
  document.getElementById('btn-update-banner-dismiss')?.addEventListener('click', () => {
    if (pendingDiscoveredUpdate) {
      dismissedUpdateBannerKey = `${pendingDiscoveredUpdate.release.tag_name}:${pendingDiscoveredUpdate.update.buildTimestamp ?? ''}`;
    }
    const banner = document.getElementById('update-available-banner');
    if (banner) banner.hidden = true;
  });
  const handleOpenDiscoveredUpdate = async () => {
    if (!pendingDiscoveredUpdate) return;
    try {
      await openDiscoveredUpdateDialog(pendingDiscoveredUpdate);
    } catch (err) {
      if (String(err).includes('更新包下载已停止')) {
        document.getElementById('update-modal')?.classList.add('hidden');
        log('系统', '用户已停止更新包下载', 'info');
        return;
      }
      await customAlert(`检查或安装更新失败：${String(err)}`);
      log('系统', `更新安装失败: ${String(err)}`, 'error');
    }
  };
  document.getElementById('btn-update-banner-view')?.addEventListener('click', () => {
    void handleOpenDiscoveredUpdate();
  });
  document.getElementById('btn-about-open-update')?.addEventListener('click', () => {
    void handleOpenDiscoveredUpdate();
  });

  const btnQuitApp = document.getElementById('btn-quit-app');
  if (btnQuitApp) {
    btnQuitApp.addEventListener('click', async () => {
      if (await customConfirm(
        '完全退出会停止后台网络检测与 Android 常驻保活服务，直到你再次手动启动应用。',
        '完全退出应用',
        '停止服务并完全退出',
        '继续运行',
      )) {
        if (window.__TAURI__) {
          try {
            if (IS_ANDROID && window.AndroidBridge?.exitApplication) {
              window.AndroidBridge.exitApplication();
              return;
            }
            if (IS_ANDROID) {
              window.AndroidBridge?.stopKeepAliveService();
              await invoke('stop_keep_alive_service').catch(() => undefined);
            }
            await invoke('exit_app');
          } catch (e) {
            console.error('Failed to exit app:', e);
          }
        } else {
          window.close();
        }
      }
    });
  }

  document.getElementById('btn-open-project-home')?.addEventListener('click', () => {
    void openUrl('https://github.com/key-zhzr/BJUT-Auto-Login').catch(error => {
      void customAlert(`无法打开开源仓库：${String(error)}`, '关于 BJUT-AL');
    });
  });
  document.getElementById('btn-open-project-license')?.addEventListener('click', () => {
    void openUrl('https://github.com/key-zhzr/BJUT-Auto-Login/blob/main/LICENSE').catch(error => {
      void customAlert(`无法打开开源许可：${String(error)}`, '关于 BJUT-AL');
    });
  });

  const btnCheckUpdate = document.getElementById('btn-check-update') as HTMLButtonElement | null;
  if (btnCheckUpdate) {
    btnCheckUpdate.addEventListener('click', async () => {
      if (revealActiveUpdateDownload()) return;
      const channel = settingUpdateChannel.value === 'prerelease' ? 'prerelease' : 'release';
      hasCheckedUpdatesThisSession = true;
      btnCheckUpdate.disabled = true;
      const label = btnCheckUpdate.querySelector('span');
      if (label) label.textContent = '检查中…';

      try {
        if (!window.__TAURI__) {
          throw new Error('仅应用内支持自动更新');
        }
        const result = await runCancellableUpdateQuery('正在连接 GitHub 检查更新…', signal =>
          queryLatestCandidateForChannel(channel, signal, msg => log('系统', msg, 'info')),
        );
        localStorage.setItem('bjut_last_update_check_at', String(Math.floor(Date.now() / 1000)));
        void syncConfigToRust().catch(() => {});
        if ('candidate' in result && result.candidate === null) {
          pendingDiscoveredUpdate = null;
          renderDiscoveredUpdateBanner();
          await customAlert(`当前通道没有适用于此设备的更新。已安装 v${result.target.currentVersion}。`);
          return;
        }
        const discovered = result as DiscoveredUpdateInfo;
        pendingDiscoveredUpdate = discovered;
        dismissedUpdateBannerKey = '';
        renderDiscoveredUpdateBanner();
        await openDiscoveredUpdateDialog(discovered);
      } catch (err) {
        if (isUpdateCheckCancelledError(err)) {
          log('系统', '已取消检查更新', 'info');
          return;
        }
        if (String(err).includes('更新包下载已停止')) {
          document.getElementById('update-modal')?.classList.add('hidden');
          log('系统', '用户已停止更新包下载', 'info');
          return;
        }
        console.error('Update check failed:', err);
        await customAlert(`检查或安装更新失败：${String(err)}`);
        log('系统', `检查更新失败: ${String(err)}`, 'error');
      } finally {
        btnCheckUpdate.disabled = false;
        if (label) label.textContent = '检查更新';
      }
    });
  }

  const btnRedownloadPackage = document.getElementById('btn-redownload-package') as HTMLButtonElement | null;
  if (btnRedownloadPackage) {
    btnRedownloadPackage.addEventListener('click', async () => {
      if (revealActiveUpdateDownload()) return;
      const label = btnRedownloadPackage.querySelector('span');
      btnRedownloadPackage.disabled = true;
      if (label) label.textContent = '正在查找完整包…';
      try {
        if (!window.__TAURI__) throw new Error('仅应用内支持识别当前设备安装包');
        const { target, release, asset, manifest } = await runCancellableUpdateQuery('正在查询当前版本完整包…', async signal => {
          const target = await invoke<UpdateTarget>('get_update_target');
          const result = await findReinstallPackage(target, async () => {
            try {
              const tags = await invoke<string[]>('fetch_official_release_tags');
              if (tags.length) return tags;
            } catch (error) {
              if (signal.aborted || isUpdateCheckCancelledError(error)) throw new UpdateCheckCancelledError();
            }
            const { releases } = await loadGitHubReleases(20, { signal, timeoutMs: 6000 });
            return releases.filter(release => !release.draft).map(release => release.tag_name);
          }, url => invoke<OfficialUpdateManifest>('fetch_official_update_manifest', { url }), signal);
          return { target, ...result };
        });
        const signedManifest = release.assets.find(item => item.name === 'latest.json');
        const installAvailable = target.platform === 'android'
          || (target.platform !== 'ios' && Boolean(signedManifest));
        const choice = await showUpdateDialog(release, target, asset, {
          reinstall: true,
          installAvailable,
          buildTimestamp: manifest.build_timestamp,
        });
        if (!choice) return;
        if (choice === 'browser') {
          await openUrl(asset.browser_download_url);
          log('系统', `已在浏览器打开当前版本完整包：${asset.name}`, 'success');
          return;
        }
        await invoke('reinstall_current_version', {
          url: target.platform === 'android'
            ? asset.browser_download_url
            : signedManifest!.browser_download_url,
          fileName: asset.name,
        });
        const progressText = document.getElementById('update-progress-text');
        if (progressText) progressText.textContent = '系统安装程序已启动，请按系统提示完成重新安装。';
        log('系统', `当前版本 ${asset.name} 已验证并交由系统重新安装`, 'success');
        window.setTimeout(() => document.getElementById('update-modal')?.classList.add('hidden'), 2500);
      } catch (error) {
        updateDownloadInProgress = false;
        updateDownloadPaused = false;
        setUpdateDownloadControls(false);
        document.getElementById('update-modal')?.classList.add('hidden');
        if (isUpdateCheckCancelledError(error)) {
          log('系统', '已取消查找当前版本完整包', 'info');
          return;
        }
        if (String(error).includes('更新包下载已停止')) {
          log('系统', '用户已停止完整包下载', 'info');
          return;
        }
        await customAlert(`无法重新下载完整包：${String(error)}`, '重新下载完整包');
        log('系统', `重新下载完整包失败：${String(error)}`, 'error');
      } finally {
        btnRedownloadPackage.disabled = false;
        if (label) label.textContent = '重新下载完整包';
      }
    });
  }

  const btnManageWhitelist = document.getElementById('btn-manage-whitelist');
  if (btnManageWhitelist) {
    btnManageWhitelist.addEventListener('click', () => {
      showNetworkTrustListModal({
        trusted: true,
        whitelist: whitelistCache,
        blacklist: blacklistCache,
        onListsChanged: lists => {
          whitelistCache = lists.whitelist;
          blacklistCache = lists.blacklist;
        },
        renderIcons,
      });
    });
  }

  const btnManageBlacklist = document.getElementById('btn-manage-blacklist');
  if (btnManageBlacklist) {
    btnManageBlacklist.addEventListener('click', () => {
      showNetworkTrustListModal({
        trusted: false,
        whitelist: whitelistCache,
        blacklist: blacklistCache,
        onListsChanged: lists => {
          whitelistCache = lists.whitelist;
          blacklistCache = lists.blacklist;
        },
        renderIcons,
      });
    });
  }

  
  const btnExportConfig = document.getElementById('btn-export-config');
  const btnImportConfig = document.getElementById('btn-import-config');
  
  const exportBackup = async () => {
      try {
        const choice = await chooseConfigTransfer('export');
        if (!choice) return;
        const {scope, qr, passphrase} = choice;
        await syncConfigToRust();
        const backup = await invoke<ConfigBackupExport>('export_config_backup', {
          passphrase,
          uiPreferences: configBackupUiPreferences(),
          scope,
        });
        if (qr) { await showConfigQr(backup.payload); return; }
        await writeTextToClipboard(backup.payload);
        const missing = backup.missingPasswordAccounts.length
          ? `\n\n未包含密码的账号：${backup.missingPasswordAccounts.join('、')}`
          : '';
        await customAlert(
          `加密备份已复制。\n\n包含 ${backup.accountCount} 个账号、${backup.passwordCount} 个密码。${missing}`,
          '导出完成',
        );
      } catch (e) {
        console.error('Export config failed:', e);
        customAlert('导出失败：' + String(e));
      }
  };
  btnExportConfig?.addEventListener('click', () => void exportBackup());

  const importBackup = async () => {
      try {
        const choice = await chooseConfigTransfer('import');
        if (!choice) return;
        const {scope, qr, passphrase} = choice;
        const text = qr ? await scanConfigQr() : await readTextFromClipboard();
        if (qr && !text) return;

        if (!text) {
          customAlert('剪贴板为空');
          return;
        }
        const selected = [scope.settings ? '设置' : '', scope.accounts ? '账号密码' : ''].filter(Boolean).join('和');
        const confirmResult = await customConfirm(`导入将覆盖当前${selected}，是否继续？`);
        if (!confirmResult) return;
        
        const compact = text.trim().startsWith('BJUT4:');
        const envelope = compact ? { version: 4 } : JSON.parse(text.trim()) as { version?: unknown };
        if (envelope.version === 3 || envelope.version === 4) {
          const imported = await invoke<ConfigBackupImport>('import_config_backup', {
            payload: text.trim(),
            passphrase,
            scope,
          });
          applyConfigBackupUiPreferences(imported.uiPreferences);
          const missing = imported.missingPasswordAccounts.length
            ? `\n\n仍需补录密码：${imported.missingPasswordAccounts.join('、')}`
            : '';
          await customAlert(
            `${selected}已导入。${missing}`,
            '导入完成',
          );
          location.reload();
          return;
        }
        const config = await decryptExport(text.trim(), passphrase);
        if (scope.accounts && Array.isArray(config.accounts)) {
          const importedAccounts = config.accounts.flatMap((value): AccountView[] => {
            if (!value || typeof value !== 'object') return [];
            const account = value as Partial<AccountView>;
            if (typeof account.user !== 'string') return [];
            return [{
              user: account.user,
              pass: typeof account.pass === 'string' ? account.pass : '',
              hasPassword: account.hasPassword === true || Boolean(account.pass),
              isDefault: account.isDefault === true,
              isDisabled: account.isDisabled === true,
            }];
          });
          const unrecoverable = missingImportedCredentialUsers(importedAccounts, getAccounts());
          if (unrecoverable.length > 0) {
            throw new Error(
              `该旧版备份只记录了“已有密码”，但没有包含这些账号的密码明文：${unrecoverable.join('、')}。为防止覆盖安全存储，本次导入已取消。`,
            );
          }
          accountsCache = importedAccounts;
          config.accounts.forEach(value => {
            if (value && typeof value === 'object' && 'pass' in value) {
              (value as { pass?: unknown }).pass = '';
            }
          });
        }
        const restoreString = (source: string, destination: string) => {
          const value = config[source];
          if (typeof value === 'string') localStorage.setItem(destination, value);
        };
        if (scope.settings) {
        restoreString('autoLogin', 'bjut_auto_login');
        restoreString('checkInterval', 'bjut_check_interval');
        restoreString('checkIntervalBg', 'bjut_check_interval_bg');
        restoreString('theme', 'bjut_theme');
        restoreString('accentColor', 'bjut_accent_color');
        restoreString('colorMode', 'bjut_color_mode');
        restoreString('moreOptions', 'bjut_more_options');
        restoreString('usageAlerts', 'bjut_usage_alerts');
        restoreString('balanceAlertThreshold', 'bjut_balance_alert_threshold');
        restoreString('flowAlertThreshold', 'bjut_flow_alert_threshold');
        restoreString('vpnCompatibility', 'bjut_vpn_compatibility');
        restoreString('updateChannel', 'bjut_update_channel');
        restoreString('autoCheckUpdates', 'bjut_auto_check_updates');
        restoreString('updateCheckInterval', 'bjut_update_check_interval');
        restoreString('androidNotificationMode', 'bjut_android_notification_mode');
        restoreString('androidNotifyNetworkStatus', 'bjut_android_notify_network_status');
        restoreString('androidNotifyLoginResults', 'bjut_android_notify_login_results');
        restoreString('androidNotifyBackgroundErrors', 'bjut_android_notify_background_errors');
        if (typeof config.whitelist === 'string') {
          const values: unknown = JSON.parse(config.whitelist);
          if (Array.isArray(values)) whitelistCache = values.filter((item): item is string => typeof item === 'string');
        }
        if (typeof config.blacklist === 'string') {
          const values: unknown = JSON.parse(config.blacklist);
          if (Array.isArray(values)) blacklistCache = values.filter((item): item is string => typeof item === 'string');
        }
        if (Array.isArray(config.networkProfiles)) {
          networkProfilesCache = config.networkProfiles.filter((profile): profile is NetworkProfile => {
            if (!profile || typeof profile !== 'object') return false;
            const item = profile as Partial<NetworkProfile>;
            return typeof item.id === 'string' && typeof item.name === 'string'
              && typeof item.ssid === 'string' && typeof item.bssid === 'string'
              && typeof item.login_type === 'string' && Array.isArray(item.account_order);
          });
        }
        
        }
        const expectedPasswords = accountsCache
          .filter(account => account.hasPassword || Boolean(account.pass))
          .map(account => account.user);
        await syncConfigToRust();
        const persisted = await invoke<BackendConfig>('get_app_config');
        const persistedPasswords = new Set(
          (persisted.accounts || [])
            .filter(account => account.hasPassword === true)
            .map(account => String(account.user || '')),
        );
        const missingAfterSave = expectedPasswords.filter(user => !persistedPasswords.has(user));
        if (missingAfterSave.length > 0) {
          throw new Error(`这些账号的密码未能保存，请重试：${missingAfterSave.join('、')}`);
        }
        await customAlert('旧版备份已导入。', '导入成功');
        location.reload();
      } catch (e) {
        await customAlert('导入失败：' + String(e));
      }
  };
  btnImportConfig?.addEventListener('click', () => void importBackup());


  // Password visibility toggle
  document.querySelectorAll('.toggle-password').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const button = e.currentTarget as HTMLButtonElement;
      const targetId = button.getAttribute('data-target');
      const input = targetId ? document.getElementById(targetId) as HTMLInputElement | null : null;
      if (!input) return;
      const visible = input.type === 'password';
      input.type = visible ? 'text' : 'password';
      button.classList.toggle('hide-password', !visible);
      button.setAttribute('aria-pressed', String(visible));
      const currentLabel = button.getAttribute('aria-label') || '显示密码';
      const passwordLabel = currentLabel.replace(/^(显示|隐藏)/, '');
      button.setAttribute('aria-label', `${visible ? '隐藏' : '显示'}${passwordLabel}`);
      button.title = `${visible ? '隐藏' : '显示'}${passwordLabel}`;
    });
  });

  // Edit Modal events
  btnCancelEdit.addEventListener('click', () => {
    resetSensitivePasswordInput(editAccPassword);
    editModal.classList.add('hidden');
  });

  editAccountForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const index = parseInt(editAccIndex.value, 10);
    const user = editAccUsername.value.trim();
    const pass = editAccPassword.value;

    if (user && pass && !isNaN(index)) {
      const previousAccounts = getAccounts();
      if (!previousAccounts[index]) {
        await customAlert('要修改的账号不存在，请刷新后重试。');
        return;
      }
      if (previousAccounts.findIndex((account, accountIndex) => account.user === user && accountIndex !== index) !== -1) {
        customAlert('该账号名已存在');
        return;
      }
      const nextAccounts = previousAccounts.map((account, accountIndex) => accountIndex === index
        ? { ...account, user, pass, hasPassword: true }
        : { ...account });
      const submitButton = editAccountForm.querySelector<HTMLButtonElement>('button[type="submit"]');
      if (submitButton) submitButton.disabled = true;
      try {
        await saveAccounts(nextAccounts);
        resetSensitivePasswordInput(editAccPassword);
        renderAccounts();
        editModal.classList.add('hidden');
        log('账号管理', `已修改并保存账号: ${user}`);
      } catch (error) {
        accountsCache = previousAccounts;
        renderAccounts();
        await customAlert(`修改账号失败，未保存任何更改：${String(error)}`);
      } finally {
        if (submitButton) submitButton.disabled = false;
      }
    }
  });

  // Account List Event Delegation
  accountsList.addEventListener('click', async (e) => {
    const target = e.target as HTMLElement;
    
    // Toggle account disabled state
    const avatar = target.closest('.account-avatar');
    if (avatar) {
      const parent = avatar.closest('.account-item');
      if (parent) {
        const index = parseInt(parent.getAttribute('data-index') || '-1', 10);
        if (index !== -1) {
          const previousAccounts = getAccounts().map(account => ({ ...account }));
          const previousBillingAccount = selectedBillingAccountUser();
          if (!previousAccounts[index]) return;
          const willDisable = !previousAccounts[index].isDisabled;
          parent.classList.add(willDisable ? 'account-disabling' : 'account-enabling');
          avatar.classList.add('account-avatar-pressed');
          await new Promise(resolve => window.setTimeout(resolve, 190));
          const nextAccounts = previousAccounts.map((account, accountIndex) => accountIndex === index
            ? { ...account, isDisabled: !account.isDisabled }
            : { ...account });
          const updatedAccount = nextAccounts[index];
          const persistPromise = saveAccounts(nextAccounts);

          // saveAccounts updates the cache synchronously before awaiting Rust.
          // Rebuild every account-dependent selector now, so the billing page
          // never keeps a stale list while secure storage is being persisted.
          renderAccounts();
          try {
            await persistPromise;
            renderAccounts();
            const currentBillingAccount = selectedBillingAccountUser();
            log(
              '账号管理',
              `账号 ${updatedAccount.user}：${updatedAccount.isDisabled ? '已关闭自动登录，仍可手动使用' : '已启用自动登录'}`,
            );
            if (document.getElementById('billing-center')?.classList.contains('active')
              && currentBillingAccount
              && (previousBillingAccount !== currentBillingAccount || !billingCenterData)) {
              void refreshBillingCenterData();
            }
          } catch (error) {
            accountsCache = previousAccounts;
            renderAccounts();
            await customAlert(`账号状态保存失败，已恢复原状态：${String(error)}`);
          }
        }
      }
      return;
    }

    const btn = target.closest('button');
    if (!btn) return;
    
    const index = parseInt(btn.getAttribute('data-index') || '-1', 10);
    
    // Toggle password visibility
    if (btn.classList.contains('action-toggle-password')) {
      const parent = btn.closest('div');
      const textSpan = parent?.querySelector('.password-text') as HTMLElement;
      if (textSpan && index >= 0) {
        if (textSpan.textContent === '*************') {
          const account = getAccounts()[index];
          if (!account?.hasPassword) return;
          const password = await invoke<string>('get_account_password', { user: account.user });
          textSpan.textContent = password;
          btn.classList.remove('hide-password');
          const previousTimer = passwordRevealTimers.get(textSpan);
          if (previousTimer !== undefined) window.clearTimeout(previousTimer);
          const timer = window.setTimeout(() => {
            textSpan.textContent = '*************';
            btn.classList.add('hide-password');
            passwordRevealTimers.delete(textSpan);
          }, 15_000);
          passwordRevealTimers.set(textSpan, timer);
        } else {
          const timer = passwordRevealTimers.get(textSpan);
          if (timer !== undefined) window.clearTimeout(timer);
          passwordRevealTimers.delete(textSpan);
          textSpan.textContent = '*************';
          btn.classList.add('hide-password');
        }
      }
      return;
    }

    if (index === -1) return;

    if (btn.classList.contains('action-delete')) {
      const deleteModal = document.getElementById('delete-modal');
      const deleteText = document.getElementById('delete-modal-text');
      if (deleteModal && deleteText) {
        const accounts = getAccounts();
        deleteModal.setAttribute('data-delete-index', index.toString());
        deleteText.textContent = `确定要删除账号 ${accounts[index].user} 吗？`;
        deleteModal.classList.remove('hidden');
      }
    } else if (btn.classList.contains('action-default')) {
      // First: Get current rects
      const firstRects = new Map<HTMLElement, DOMRect>();
      Array.from(accountsList.children).forEach(child => {
        firstRects.set(child as HTMLElement, child.getBoundingClientRect());
      });
      
      const accounts = getAccounts();
      const account = accounts.splice(index, 1)[0];
      accounts.unshift(account);
      accounts.forEach((account, accountIndex) => account.isDefault = accountIndex === 0);
      saveAccountsInBackground(accounts);
      
      // Move DOM element to top
      const itemToMove = accountsList.children[index] as HTMLElement;
      accountsList.prepend(itemToMove);
      
      // Update attributes manually
      Array.from(accountsList.children).forEach((el, i) => {
        el.setAttribute('data-index', i.toString());
        el.querySelectorAll('button[data-index]').forEach(b => b.setAttribute('data-index', i.toString()));
        
        const badge = el.querySelector('.account-badge');
        if (badge) {
          badge.textContent = i === 0 ? '默认' : '备用';
          badge.className = `account-badge ${i === 0 ? 'text-primary font-bold' : 'text-muted'}`;
        }
        
        el.querySelectorAll('.action-default').forEach(defaultBtn => {
          const b = defaultBtn as HTMLButtonElement;
          if (i === 0) {
            b.disabled = true;
            b.style.color = 'var(--text-muted)';
            b.style.cursor = 'not-allowed';
            b.style.opacity = '0.5';
            b.setAttribute('title', '已置顶');
          } else {
            b.disabled = false;
            b.style.color = '';
            b.style.cursor = 'pointer';
            b.style.opacity = '1';
            b.setAttribute('title', '设为默认 (置顶)');
          }
        });
      });
      
      // Last, Invert, Play
      Array.from(accountsList.children).forEach(child => {
        const el = child as HTMLElement;
        const first = firstRects.get(el);
        if (!first) return;
        const last = el.getBoundingClientRect();
        
        const dx = first.left - last.left;
        const dy = first.top - last.top;
        
        if (dx !== 0 || dy !== 0) {
          el.style.willChange = 'transform';
          const animation = el.animate([
            { transform: `translate(${dx}px, ${dy}px)` },
            { transform: 'translate(0, 0)' }
          ], {
            duration: 400,
            easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)'
          });
          void animation.finished
            .catch(() => undefined)
            .finally(() => el.style.removeProperty('will-change'));
        }
      });
      
      log('账号管理', `已将账号 ${account.user} 置顶`);
    } else if (btn.classList.contains('action-edit')) {
      const accounts = getAccounts();
      editAccIndex.value = index.toString();
      editAccUsername.value = accounts[index].user;
      resetSensitivePasswordInput(editAccPassword);
      editAccPassword.placeholder = '请输入密码';
      try {
        editAccPassword.value = await invoke<string>('get_account_password', { user: accounts[index].user });
        editModal.classList.remove('hidden');
      } catch (error) {
        // A missing credential is exactly the state that the edit form must be
        // able to repair. Correct any stale front-end metadata and let the user
        // enter a replacement instead of trapping the account behind an error.
        accounts[index].hasPassword = false;
        editAccPassword.placeholder = '该账号未保存密码，请输入新密码';
        renderAccounts();
        editModal.classList.remove('hidden');
        log('账号管理', `账号 ${accounts[index].user} 缺少已保存密码，等待用户补录`, 'info');
      }
    }
  });

  // Delete Modal Events
  const btnCancelDelete = document.getElementById('btn-cancel-delete');
  const btnConfirmDelete = document.getElementById('btn-confirm-delete');
  const deleteModal = document.getElementById('delete-modal');
  
  if (btnCancelDelete && btnConfirmDelete && deleteModal) {
    btnCancelDelete.addEventListener('click', () => {
      deleteModal.classList.add('hidden');
    });
    
    btnConfirmDelete.addEventListener('click', () => {
      const idxStr = deleteModal.getAttribute('data-delete-index');
      if (idxStr) {
        const index = parseInt(idxStr, 10);
        const accounts = getAccounts();
        log('账号管理', `已删除账号 ${accounts[index].user}`);
        accounts.splice(index, 1);
        if (accounts.length > 0 && !accounts.find(account => account.isDefault)) {
          accounts[0].isDefault = true;
        }
        saveAccountsInBackground(accounts);
        renderAccounts();
        deleteModal.classList.add('hidden');
      }
    });
  }

  // Drag and Drop using SortableJS

  let lastFallbackRect: DOMRect | null = null;
  let lastDragPoint: { clientX: number, clientY: number } | null = null;
  let dragGrabOffset: { x: number, y: number } | null = null;
  let draggedCardSize: { width: number, height: number } | null = null;
  let fallbackCaptureFrame: number | null = null;
  const pointFromDragEvent = (event: unknown): { clientX: number, clientY: number } | null => {
    const candidate = event as {
      clientX?: number;
      clientY?: number;
      touches?: ArrayLike<{ clientX: number; clientY: number }>;
      changedTouches?: ArrayLike<{ clientX: number; clientY: number }>;
    } | null;
    const point = candidate?.touches?.[0] || candidate?.changedTouches?.[0] || candidate;
    return Number.isFinite(point?.clientX) && Number.isFinite(point?.clientY)
      ? { clientX: point!.clientX!, clientY: point!.clientY! }
      : null;
  };
  const captureDragPoint = (event: Event) => {
    const point = pointFromDragEvent(event);
    if (point) lastDragPoint = point;
  };
  const startPointerCapture = () => {
    document.addEventListener('pointermove', captureDragPoint, true);
    document.addEventListener('mousemove', captureDragPoint, true);
    document.addEventListener('touchmove', captureDragPoint, { capture: true, passive: true });
  };
  const stopPointerCapture = () => {
    document.removeEventListener('pointermove', captureDragPoint, true);
    document.removeEventListener('mousemove', captureDragPoint, true);
    document.removeEventListener('touchmove', captureDragPoint, true);
  };
  const captureFallbackRect = () => {
    const fallback = document.querySelector<HTMLElement>('.dragging-fallback');
    if (fallback) lastFallbackRect = fallback.getBoundingClientRect();
    fallbackCaptureFrame = requestAnimationFrame(captureFallbackRect);
  };
  Sortable.create(accountsList, {
    handle: '.drag-handle',
    animation: 300,
    easing: "cubic-bezier(0.25, 1, 0.5, 1)",
    ghostClass: 'dragging',
    forceFallback: true,
    fallbackClass: 'dragging-fallback',
    fallbackOnBody: true,
    onStart: (evt) => {
      lastFallbackRect = null;
      const itemRect = evt.item.getBoundingClientRect();
      draggedCardSize = { width: itemRect.width, height: itemRect.height };
      lastDragPoint = pointFromDragEvent((evt as { originalEvent?: Event }).originalEvent);
      dragGrabOffset = lastDragPoint
        ? { x: lastDragPoint.clientX - itemRect.left, y: lastDragPoint.clientY - itemRect.top }
        : null;
      startPointerCapture();
      if (fallbackCaptureFrame !== null) cancelAnimationFrame(fallbackCaptureFrame);
      fallbackCaptureFrame = requestAnimationFrame(captureFallbackRect);
    },
    onMove: (_evt, originalEvent) => {
      const point = pointFromDragEvent(originalEvent);
      if (point) lastDragPoint = point;
      const fallback = document.querySelector<HTMLElement>('.dragging-fallback');
      if (fallback) lastFallbackRect = fallback.getBoundingClientRect();
      return true;
    },
    onEnd: (evt) => {
      const { oldIndex, newIndex, item } = evt;

      if (fallbackCaptureFrame !== null) cancelAnimationFrame(fallbackCaptureFrame);
      fallbackCaptureFrame = null;
      const releasePoint = pointFromDragEvent((evt as { originalEvent?: Event }).originalEvent);
      if (releasePoint) lastDragPoint = releasePoint;
      stopPointerCapture();
      const pointerRect = lastDragPoint && dragGrabOffset && draggedCardSize
        ? {
            left: lastDragPoint.clientX - dragGrabOffset.x,
            top: lastDragPoint.clientY - dragGrabOffset.y,
            width: draggedCardSize.width,
            height: draggedCardSize.height,
          }
        : null;
      const releaseRect = pointerRect || lastFallbackRect;
      lastFallbackRect = null;
      lastDragPoint = null;
      dragGrabOffset = null;
      draggedCardSize = null;
      
      if (releaseRect) {
        // Create a clone to animate the fly-back natively bypassing overflow: hidden
        const clone = item.cloneNode(true) as HTMLElement;
        clone.classList.remove('dragging');
        clone.classList.add('dragging-fallback-clone');
        clone.style.removeProperty('transform');
        clone.style.removeProperty('transition');

        // onEnd can run while Sortable is still transitioning the real item
        // from an intermediate transform. Hide it and clear that transform
        // without a transition before reading the stable layout destination.
        item.classList.add('flyback-target');
        item.style.opacity = '0';
        item.style.removeProperty('transform');
        void getComputedStyle(item).transform;
        const finalRect = item.getBoundingClientRect();

        clone.style.position = 'fixed';
        clone.style.left = '0';
        clone.style.top = '0';
        clone.style.width = `${releaseRect.width}px`;
        clone.style.height = `${releaseRect.height}px`;
        clone.style.margin = '0';
        clone.style.willChange = 'transform';
        clone.setAttribute('aria-hidden', 'true');
        
        document.body.appendChild(clone);
        
        const fromX = releaseRect.left;
        const fromY = releaseRect.top;
        const toX = finalRect.left;
        const toY = finalRect.top;
        
        const animation = clone.animate([
          { transform: `translate3d(${fromX}px, ${fromY}px, 0) scale(1.02)`, boxShadow: '0 12px 28px rgba(0,0,0,0.32)' },
          { transform: `translate3d(${toX}px, ${toY - 2}px, 0) scale(1.006)`, offset: 0.78, boxShadow: '0 5px 14px rgba(0,0,0,0.18)' },
          { transform: `translate3d(${toX}px, ${toY}px, 0) scale(1)`, boxShadow: '0 0 0 rgba(0,0,0,0)' },
        ], {
          duration: 360,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        });
        
        let cleanedUp = false;
        const cleanup = () => {
          if (cleanedUp) return;
          cleanedUp = true;
          clone.remove();
          item.style.opacity = '';
          // Commit the restored opacity while transitions are disabled. Without
          // this style flush, Android WebView can start an unintended fade-in
          // when flyback-target is removed on the next frame.
          void getComputedStyle(item).opacity;
          requestAnimationFrame(() => item.classList.remove('flyback-target'));
        };
        animation.onfinish = cleanup;
        animation.oncancel = cleanup;
      }

      if (oldIndex !== undefined && newIndex !== undefined && oldIndex !== newIndex) {
        // Update metadata after Sortable has committed the new DOM order.
        requestAnimationFrame(() => {
          const accounts = getAccounts();
          const accItem = accounts.splice(oldIndex, 1)[0];
          accounts.splice(newIndex, 0, accItem);
          accounts.forEach((account, accountIndex) => account.isDefault = accountIndex === 0);
          saveAccountsInBackground(accounts);
          
          // Update DOM in-place
          const domItems = accountsList.querySelectorAll('.account-item');
          domItems.forEach((el, index) => {
            el.setAttribute('data-index', index.toString());
            el.querySelectorAll('button[data-index]').forEach(b => b.setAttribute('data-index', index.toString()));
            
            const badge = el.querySelector('.account-badge');
            if (badge) {
              badge.className = index === 0 ? 'account-badge text-primary font-bold' : 'account-badge text-muted';
              badge.textContent = index === 0 ? '默认' : '备用';
            }
            
            el.querySelectorAll('.action-default').forEach(defaultBtn => {
              const b = defaultBtn as HTMLButtonElement;
              if (index === 0) {
                b.style.color = 'var(--text-muted)';
                b.style.cursor = 'not-allowed';
                b.style.opacity = '0.5';
                b.title = '已置顶';
                b.disabled = true;
              } else {
                b.style.color = '';
                b.style.cursor = '';
                b.style.opacity = '';
                b.title = '设为默认 (置顶)';
                b.disabled = false;
              }
            });
          });
          
          log('账号管理', '账号顺序已更新，最高优先级将作为默认账号');
        });
      }
    }
  });
}

// Logging
function log(module: string, message: string, type: LogLevel | 'success' = 'info') {
  if (window.__TAURI__) {
    invoke('log_from_js', { module, message, logType: type }).catch(() => {});
    return;
  }
  if (logLevelAllows(localStorage.getItem('bjut_log_level'), type)) {
    virtualLogs.append({ module, message, type });
  }
}

// Accounts
function renderAccounts() {
  const accounts = getAccounts();
  syncDiscoveredAccountCard();
  accountsList.innerHTML = '';
  if (accounts.length === 0) {
    accountsList.innerHTML = '<div style="color: var(--text-muted); padding: 1rem;">暂无账号，请添加。</div>';
    updateOverrideOptions();
    updateBillingAccountOptions();
    syncDashboardAccountActions();
    return;
  }
  
  accounts.forEach((acc, index) => {
    const item = document.createElement('div');
    item.className = 'account-item glass-card' + (acc.isDisabled ? ' disabled' : '');
    item.setAttribute('data-index', index.toString());
    const avatarText = acc.user.length >= 2 ? acc.user.slice(-2) : acc.user;
    
    item.innerHTML = `
      <div class="account-left">
        <div class="drag-handle"><i data-lucide="grip-vertical"></i></div>
        <div class="account-avatar"></div>
        <div class="account-user">
          <h4></h4>
          <span class="account-badge ${acc.isDefault ? 'text-primary font-bold' : 'text-muted'}">${acc.isDefault ? '默认' : '备用'}</span>
          <div class="account-health-inline">
            <span class="account-health-badge healthy">正常</span>
            <small>暂无失败记录</small>
          </div>
        </div>
        <div class="account-mobile-actions">
          <button class="btn-icon action-edit" data-index="${index}" title="编辑"><i data-lucide="edit-2"></i></button>
          <button class="btn-icon action-default" data-index="${index}" title="${acc.isDefault ? '已置顶' : '设为默认 (置顶)'}" ${acc.isDefault ? 'disabled' : ''}><i data-lucide="arrow-up-circle"></i></button>
        </div>
      </div>
      <div class="account-right">
        <div class="account-password">
          <span class="password-text${acc.hasPassword ? '' : ' password-missing'}"></span>
          <button class="btn-icon action-toggle-password hide-password" data-index="${index}" title="临时显示密码"${acc.hasPassword ? '' : ' disabled'}><i data-lucide="eye"></i></button>
        </div>
        <div class="account-desktop-actions">
          <button class="btn-icon action-edit" data-index="${index}" title="编辑"><i data-lucide="edit-2"></i></button>
          <button class="btn-icon action-default" data-index="${index}" title="${acc.isDefault ? '已置顶' : '设为默认 (置顶)'}" ${acc.isDefault ? 'disabled' : ''}><i data-lucide="arrow-up-circle"></i></button>
        </div>
        <button class="btn-icon danger action-delete" data-index="${index}" title="删除"><i data-lucide="trash-2"></i></button>
      </div>
    `;
    item.querySelector('.account-avatar')!.textContent = avatarText;
    item.querySelector<HTMLElement>('.account-avatar')!.title = acc.isDisabled ? '自动登录已关闭（仍可手动选择），点击启用' : '点击关闭此账号的自动登录';
    item.querySelector('.account-user h4')!.textContent = acc.user;
    const passwordText = item.querySelector('.password-text') as HTMLElement;
    passwordText.textContent = acc.hasPassword ? '*************' : '未保存密码';
    const health = accountHealthCache.get(acc.user);
    if (health) {
      const healthBadge = item.querySelector('.account-health-badge') as HTMLElement;
      const healthDetail = item.querySelector('.account-health-inline small') as HTMLElement;
      healthBadge.className = `account-health-badge ${health.status}`;
      healthBadge.textContent = accountHealthLabel(health.status);
      healthDetail.textContent = health.consecutiveFailures > 0
        ? `${formatCooldown(health.cooldownSeconds)} · 失败 ${health.consecutiveFailures} 次`
        : '暂无失败记录';
      healthDetail.title = health.lastFailureReason || '';
    }
    accountsList.appendChild(item);
  });
  renderIcons(accountsList);
  updateOverrideOptions();
  updateBillingAccountOptions();
  syncDashboardAccountActions();
}

function updateOverrideOptions() {
  const accounts = getAccounts();
  if (!overrideAccountSelect) return;
  const opts = [{ value: 'auto', text: '自动' }];
  accounts.forEach((acc, i) => {
    opts.push({ value: i.toString(), text: `账号${i + 1} (${acc.user})${acc.isDisabled ? ' · 自动登录已关闭' : ''}` });
  });
  opts.push({ value: 'add', text: '添加账号...' });
  overrideAccountSelect.setOptions(opts);
}

const CURRENT_BILLING_SESSION = '__current_session__';
let currentBillingSessionUser = '';
let billingViaWebVpn = false;

function setBillingWebVpnMode(enabled: boolean, account?: string) {
  billingViaWebVpn = enabled;
  const button = document.getElementById('btn-billing-webvpn')!;
  button.textContent = enabled ? '校外 · 重新验证' : '校外访问';
  button.setAttribute('aria-pressed', String(enabled));
  document.getElementById('btn-billing-direct')!.hidden = !enabled;
  if (account) {
    billingAccountFollowsDefault = false;
    billingAccountSelect.setValue(account);
  }
  updateBillingAccountOptions();
  billingCenterData = null;
  currentBillingSessionUser = '';
  billingRecordQueryStates = {};
  renderBillingCenter(null);
}

function availableBillingAccounts() {
  return getAccounts().filter(account => account.user && account.hasPassword);
}

function defaultBillingAccountUser(): string {
  const accounts = availableBillingAccounts();
  return accounts.find(account => account.isDefault)?.user || accounts[0]?.user || '';
}

function billingSelectionKey(): string {
  return billingAccountSelect?.value || defaultBillingAccountUser() || CURRENT_BILLING_SESSION;
}

function selectedBillingAccountUser(): string {
  const selection = billingSelectionKey();
  if (getBillingSource() === 'router') {
    return routerWorkbench?.snapshot?.accounts.find(account => account.id === selection)?.user
      || (selection === 'current' ? billingCenterData?.account || '' : '');
  }
  return selection === CURRENT_BILLING_SESSION ? currentBillingSessionUser : selection;
}

function billingRequestAccount() {
  return {
    accountUser: selectedBillingAccountUser() || null,
    currentSession: billingSelectionKey() === CURRENT_BILLING_SESSION,
    webvpn: billingViaWebVpn,
  };
}

function selectedRechargePayerAccount(): string {
  return billingRechargeCardAccountSelect?.value || selectedBillingAccountUser();
}

function syncRechargeTargetAccountInput() {
  if (!billingRechargeTargetAccountSelect) return;
  const selected = billingRechargeTargetAccountSelect.value;
  const custom = selected === '__custom__' || !selected;
  billingRechargeCustomTarget.hidden = !custom;
  if (!custom) billingRechargeAccount.value = selected;
  else if (availableBillingAccounts().some(account => account.user === billingRechargeAccount.value)) {
    billingRechargeAccount.value = '';
  }
  billingRechargeAccount.required = custom;
  billingRechargeAccount.disabled = !custom;
}

function resetRechargeAccountSelectionToBilling() {
  rechargePayerFollowsBilling = true;
  rechargeTargetFollowsPayer = true;
  const user = selectedBillingAccountUser();
  const account = availableBillingAccounts().some(account => account.user === user) ? user : defaultBillingAccountUser();
  billingRechargeCardAccountSelect.setValue(account);
  billingRechargeTargetAccountSelect.setValue(account || '__custom__');
  syncRechargeTargetAccountInput();
  updateTopUpPackageAction();
}

function updateBillingAccountOptions() {
  if (!billingAccountSelect || !billingRechargeCardAccountSelect || !billingRechargeTargetAccountSelect) return;
  if (getBillingSource() === 'router') {
    const bridge = getRouterBillingBridge();
    const options = bridge?.accounts() || [];
    billingAccountSelect.setOptions(options);
    billingAccountSelect.setValue(bridge?.currentAccount() || options[0]?.value || '');
    return;
  }
  const accounts = availableBillingAccounts();
  const previousBilling = billingAccountSelect.value;
  const options = accounts.map(account => ({
    value: account.user,
    text: `${account.user}${account.isDefault ? '（默认）' : ''}${account.isDisabled ? ' · 自动登录已关闭' : ''}`,
  }));
  const billingOptions = billingViaWebVpn ? options
    : [{ value: CURRENT_BILLING_SESSION, text: '当前登录账号（校园网会话）' }, ...options];
  const fallback = defaultBillingAccountUser() || CURRENT_BILLING_SESSION;
  const currentBilling = billingAccountFollowsDefault ? fallback
    : billingOptions.some(option => option.value === previousBilling) ? previousBilling : fallback;
  billingAccountSelect.setOptions(billingOptions);
  billingAccountSelect.setValue(currentBilling);
  const currentUser = selectedBillingAccountUser();
  // Recharge uses unified authentication, which requires a saved credential.
  // The billing SSO choice is never passed to it as an account number.
  const payerFallback = accounts.some(account => account.user === currentUser) ? currentUser : defaultBillingAccountUser();
  const previousPayer = billingRechargeCardAccountSelect.value;
  const currentPayer = rechargePayerFollowsBilling ? payerFallback
    : accounts.some(account => account.user === previousPayer) ? previousPayer : payerFallback;
  billingRechargeCardAccountSelect.setOptions(options.length ? options : [{ value: '', text: '请选择已保存密码的账号' }]);
  billingRechargeCardAccountSelect.setValue(currentPayer);
  const previousTarget = billingRechargeTargetAccountSelect.value;
  const targetOptions = [
    ...options.map(option => ({ ...option, text: `已保存 · ${option.value}` })),
    ...(currentUser && !accounts.some(account => account.user === currentUser)
      ? [{ value: currentUser, text: `当前登录 · ${currentUser}` }] : []),
    { value: '__custom__', text: '自定义其他学工号' },
  ];
  billingRechargeTargetAccountSelect.setOptions(targetOptions);
  billingRechargeTargetAccountSelect.setValue(rechargeTargetFollowsPayer ? (currentPayer || currentUser || '__custom__')
    : targetOptions.some(option => option.value === previousTarget) ? previousTarget : '__custom__');
  syncRechargeTargetAccountInput();
  updateTopUpPackageAction();
  syncStandaloneBillingSecurity();
  if (billingCenterData && previousBilling !== currentBilling) {
    billingCenterData = null;
    currentBillingSessionUser = '';
    billingRecordQueryStates = {};
    resetBillingCenterForSelectedAccount();
  }
}

function applyBillingSource(source: BillingSource) {
  if (!billingAccountSelect?.element) return;
  billingViewGeneration++;
  billingCenterLoading = false;
  btnRefreshBillingCenter.disabled = false;
  billingAccountSelect.setDisabled(false);
  updateBillingRefreshProgress(0, false);
  setBillingRecordQueryBusy(false);
  billingRecordsList.style.removeProperty('min-height');
  btnQueryBillingRecords.textContent = '查询';
  btnExportBillingRecords.textContent = '导出本页';
  btnExportAllBillingRecords.textContent = '导出全部';
  const router = source === 'router';
  document.querySelectorAll<HTMLElement>('[data-router-billing-only]').forEach(element=>element.hidden=!router);
  if(!router && activeBillingWorkbenchSection==='upstreams')activateBillingWorkbenchSection('overview');
  requestAnimationFrame(() => syncLiquidNav({ animate: true }));
  const bridge = getRouterBillingBridge();
  const webvpn = document.getElementById('btn-billing-webvpn') as HTMLButtonElement | null;
  const direct = document.getElementById('btn-billing-direct') as HTMLButtonElement | null;
  if (webvpn) webvpn.hidden = router;
  if (direct) direct.hidden = router || !billingViaWebVpn;
  const unavailable = document.getElementById('billing-recharge-unavailable');
  const payment = document.querySelector<HTMLElement>('.billing-payment-panel');
  const rechargeDescription = document.getElementById('billing-recharge-description');
  if (unavailable) unavailable.hidden = !router;
  if (payment) payment.hidden = router;
  if (rechargeDescription) rechargeDescription.textContent = router
    ? '路由器计费不包含充值，请切换到当前设备完成充值。'
    : '选择支付方式，为自己或他人充值网费。';
  billingRecordPageSizeSelect.setOptions(router ? [{ value: '100', text: '每页 100 条' }] : BILLING_PAGE_SIZE_OPTIONS);
  billingRecordPageSizeSelect.setDisabled(router);
  billingCenterData = null;
  billingRecordQueryStates = {};
  currentBillingSessionUser = '';
  updateBillingAccountOptions();
  resetBillingCenterForSelectedAccount();
  if (router) billingCenterAccount.textContent = '--';
  if (billingCenterSubtitle) {
    billingCenterSubtitle.textContent = router && activeBillingWorkbenchSection === 'recharge'
      ? '路由器计费不包含充值'
      : billingWorkbenchSectionSubtitles[activeBillingWorkbenchSection];
  }
  billingCenterMessage.textContent = router ? '正在读取路由器计费数据…' : '正在读取当前账号的计费数据…';
  syncBillingCenterMessageVisibility();
  if (router && bridge) billingAccountSelect.setValue(bridge.currentAccount());
  void refreshBillingCenterData();
}

// Split Network Check Loops
async function isAppInBackground(): Promise<boolean> {
  if (!window.__TAURI__) {
    return document.hidden || (!IS_ANDROID && !IS_WINDOWS && !document.hasFocus());
  }
  try {
    const win = getCurrentWindow();
    const isVisible = await win.isVisible();
    const isMinimized = await win.isMinimized();
    const isFocused = await win.isFocused();
    return (!IS_WINDOWS && document.hidden)
      || !isVisible
      || isMinimized
      || (!IS_ANDROID && !IS_WINDOWS && !isFocused);
  } catch (e) {
    return document.hidden || (!IS_ANDROID && !IS_WINDOWS && !document.hasFocus());
  }
}

async function ensureBillingRequestForeground(): Promise<boolean> {
  if (!await isAppInBackground()) return true;
  billingCenterMessage.textContent = 'App 已进入后台，计费系统请求已暂停；返回前台后可手动刷新。';
  syncBillingCenterMessageVisibility();
  return false;
}

function startWifiChangeCheckLoop() {
  if (window.__TAURI__) return;
  if (wifiChangeTimer) {
    clearTimeout(wifiChangeTimer);
    wifiChangeTimer = null;
  }
  if (!wifiChangeDetectEnabled) return;

  const tick = async () => {
    if (window.__TAURI__) {
      try {
        const currentIp: string = await invoke('get_local_ip');
        log('网络', `[DEBUG] 执行 Wi-Fi 变更检测。当前 IP: ${currentIp || '未分配'} (上次 IP: ${lastKnownIp || '空'})`, 'debug');
        if (currentIp) {
          if (lastKnownIp && currentIp !== lastKnownIp) {
            log('网络', `检测到局域网 IP 发生变更: ${lastKnownIp} -> ${currentIp}，重新检测网络环境...`);
            isLoopSuspended = false;
            await checkNetwork();
          }
          lastKnownIp = currentIp;
        }
      } catch (e) {
        console.warn('Failed in Wi-Fi change check:', e);
      }
    }
    wifiChangeTimer = window.setTimeout(tick, 3000);
  };

  tick();
}

// Native keep-alive hook for Android: called from Kotlin Handler every 10s
// to counteract Chromium's internal background timer throttling.
window.__nativeKeepAlive = () => {
  if (window.__TAURI__) return;
  // Re-kick the Wi-Fi change detection loop if its timer died
  if (wifiChangeDetectEnabled && !wifiChangeTimer) {
    startWifiChangeCheckLoop();
  }
  // Re-kick the connectivity countdown if its interval died
  if (!countdownInterval) {
    startConnectivityCheckLoop();
  }
};

function startConnectivityCheckLoop() {
  if (window.__TAURI__) return;
  if (connectivityTimer) {
    clearTimeout(connectivityTimer);
    connectivityTimer = null;
  }
  if (countdownInterval) {
    clearInterval(countdownInterval);
    countdownInterval = null;
  }

  const runCheck = async () => {
    await checkNetwork();
  };

  countdownInterval = window.setInterval(async () => {
    if (isLoggingIn || isChecking) return;

    const isBg = await isAppInBackground();

    // Auto-resume when coming back to foreground
    if (!isBg && isLoopSuspended) {
      log('网络', '检测到已返回前台，恢复连通性检测...', 'info');
      isLoopSuspended = false;
      runCheck();
      return;
    }

    if (isLoopSuspended) {
      updateCountdownUI();
      return;
    }

    const intervalFg = parseInt(localStorage.getItem('bjut_check_interval') || '15', 10);
    const intervalBg = parseInt(localStorage.getItem('bjut_check_interval_bg') || '60', 10);
    const maxInterval = isBg ? intervalBg : intervalFg;

    if (secondsToNextCheck > maxInterval) {
      secondsToNextCheck = maxInterval;
      updateCountdownUI();
    }

    if (secondsToNextCheck > 0) {
      secondsToNextCheck--;
      updateCountdownUI();
      if (secondsToNextCheck === 0) {
        log('网络', `[DEBUG] 倒计时归零，触发自动网络连通性检测`, 'debug');
        runCheck();
      }
    }
  }, 1000);

  runCheck();
}

function updateCountdownUI() {
  const countdownText = document.getElementById('countdown-text');
  if (countdownText) {
    if (isChecking) {
      countdownText.textContent = '检测中...';
    } else if (isLoopSuspended) {
      countdownText.textContent = '已休眠';
    } else {
      countdownText.textContent = secondsToNextCheck.toString();
    }
  }
}

async function checkNetwork() {
  if (!window.__TAURI__) return;
  try {
    await invoke('trigger_manual_check');
  } catch (error) {
    console.error('Failed to request native network check:', error);
  }
}

function updateNetworkStatus(state: NetworkState, type?: LoginType, loginMessage?: string) {
  currentNetworkState = state;
  networkIcon.className = 'status-icon';
  networkDetail.classList.remove('login-error');
  syncDashboardAccountActions();
  
  if (state === NetworkState.Checking) {
    networkStatus.textContent = UI_TEXT.networkStatus.checkingTitle;
    networkDetail.textContent = UI_TEXT.networkStatus.checkingDetail;
    networkIcon.classList.add('warning', 'checking');
    networkIcon.innerHTML = '<i data-lucide="loader"></i>';
    btnLogin.disabled = true;
  } else if (state === NetworkState.Online) {
    networkStatus.textContent = UI_TEXT.networkStatus.onlineTitle;
    networkDetail.textContent = loginMessage || UI_TEXT.networkStatus.onlineDetail;
    networkIcon.classList.add('success');
    networkIcon.innerHTML = '<i data-lucide="check-circle"></i>';
    btnLogin.disabled = true;
  } else if (state === NetworkState.BjutCampus) {
    networkStatus.textContent = loginMessage
      ? UI_TEXT.networkStatus.campusIncompleteTitle
      : UI_TEXT.networkStatus.campusTitle;
    networkDetail.textContent = loginMessage || `需要认证 (登录类型: ${type})`;
    networkDetail.classList.toggle('login-error', Boolean(loginMessage));
    networkIcon.classList.add('warning');
    networkIcon.innerHTML = '<i data-lucide="alert-circle"></i>';
    btnLogin.disabled = false;
  } else {
    networkStatus.textContent = UI_TEXT.networkStatus.offlineTitle;
    networkDetail.textContent = UI_TEXT.networkStatus.offlineDetail;
    networkIcon.classList.add('error');
    networkIcon.innerHTML = '<i data-lucide="wifi-off"></i>';
    btnLogin.disabled = true;
    // Network classification and accounting-session data are independent.
    // Keep the last successful values visible while the read-only portal
    // refresh tries the current system/VPN route.
    if (portalUserInfoCache) infoAccountLabel.textContent = '上次读取账号';
  }
  if (IS_ANDROID && window.AndroidBridge?.updateKeepAliveStatus) {
    const notification = state === NetworkState.Checking
      ? '正在检查网络连通性与校园认证网关'
      : state === NetworkState.Online
        ? '互联网已连接，后台自动登录正常'
        : state === NetworkState.BjutCampus
          ? '校园网需要认证，自动登录正在处理'
          : '网络离线或不在校园网环境';
    window.AndroidBridge.updateKeepAliveStatus(notification);
    window.AndroidBridge.updateWidgetStatus?.(notification);
  }
  renderIcons(networkIcon);
  if (isLoggingIn) btnLogin.disabled = true;
  renderIcons(btnLogin.parentElement || document);
}

function syncDashboardAccountActions() {
  const online = currentNetworkState === NetworkState.Online;
  const account = portalUserInfoCache?.account?.trim() || '';
  const campusSessionKnown = currentLoginType !== LoginType.Unknown
    || (portalUserInfoCache?.source === 'portal' && !['', '--', '未登录'].includes(account));
  const onlineCampusSession = online && campusSessionKnown;
  btnLogin.hidden = online;
  btnSwitchAccount.hidden = !onlineCampusSession;
  btnLogoutCurrent.hidden = !onlineCampusSession;
  btnSwitchAccount.disabled = !getAccounts().some(
    account => account.hasPassword,
  );
  btnLogoutCurrent.disabled = false;
}

function billingValueWithUnit(value: string | null | undefined, unit: string): string {
  const normalized = value?.trim();
  if (!normalized || normalized === '--') return '--';
  return normalized.includes(unit) ? normalized : `${normalized} ${unit}`;
}

function createBillingField(label: string, value: string): HTMLElement {
  const field = document.createElement('div');
  field.className = 'billing-record-field';
  const labelElement = document.createElement('span');
  labelElement.textContent = label;
  const valueElement = document.createElement('strong');
  valueElement.textContent = value || '--';
  field.append(labelElement, valueElement);
  return field;
}

function createBillingEmpty(text: string): HTMLElement {
  const empty = document.createElement('div');
  empty.className = 'billing-empty';
  empty.textContent = text;
  return empty;
}

function renderBillingOnlineSessions(sessions: BillingOnlineSession[]) {
  billingOnlineCount.textContent = String(sessions.length);
  if (sessions.length === 0) {
    billingOnlineList.replaceChildren(createBillingEmpty('当前没有在线会话'));
    return;
  }
  const fragment = document.createDocumentFragment();
  sessions.forEach(session => {
    const card = document.createElement('article');
    card.className = 'billing-record-card';
    const header = document.createElement('div');
    header.className = 'billing-record-header';
    const route = document.createElement('div');
    route.className = 'billing-record-route';
    const title = document.createElement('span');
    title.textContent = session.ip || session.ipv6 || '在线设备';
    route.appendChild(title);
    const disconnect = document.createElement('button');
    disconnect.type = 'button';
    disconnect.className = 'btn btn-danger btn-sm action-billing-disconnect';
    disconnect.textContent = '注销';
    disconnect.dataset.sessionId = session.sessionId;
    disconnect.dataset.ip = session.ip;
    disconnect.dataset.mac = session.mac;
    header.append(route, disconnect);
    const grid = document.createElement('div');
    grid.className = 'billing-record-grid';
    grid.append(
      createBillingField('上线时间', session.loginAt),
      createBillingField('IPv4', session.ip),
      createBillingField('IPv6', session.ipv6),
      createBillingField('MAC', session.mac),
      createBillingField('使用时长', billingValueWithUnit(session.durationMinutes, '分钟')),
      createBillingField('使用流量', billingValueWithUnit(session.usedFlowMb, 'MB')),
    );
    card.append(header, grid);
    fragment.appendChild(card);
  });
  billingOnlineList.replaceChildren(fragment);
}

function renderBillingHistory(records: BillingLoginRecord[]) {
  billingHistoryCount.textContent = String(records.length);
  billingHistoryPanel.open = false;
  if (records.length === 0) {
    billingHistoryList.replaceChildren(createBillingEmpty('暂无近期上网记录'));
    return;
  }
  const fragment = document.createDocumentFragment();
  records.forEach(record => {
    const card = document.createElement('article');
    card.className = 'billing-record-card';
    const header = document.createElement('div');
    header.className = 'billing-record-header';
    const route = document.createElement('div');
    route.className = 'billing-record-route';
    const login = document.createElement('span');
    login.textContent = record.loginAt;
    const arrow = document.createElement('i');
    arrow.setAttribute('data-lucide', 'arrow-right');
    const logout = document.createElement('span');
    logout.textContent = record.logoutAt;
    route.append(login, arrow, logout);
    header.appendChild(route);
    const grid = document.createElement('div');
    grid.className = 'billing-record-grid';
    grid.append(
      createBillingField('IPv4', record.ip),
      createBillingField('IPv6', record.ipv6),
      createBillingField('MAC', record.mac),
      createBillingField('使用时长', billingValueWithUnit(record.durationMinutes, '分钟')),
      createBillingField('使用流量', billingValueWithUnit(record.usedFlowMb, 'MB')),
      createBillingField('计费方式', record.billingMode),
      createBillingField('计费金额', billingValueWithUnit(record.amount, '元')),
    );
    card.append(header, grid);
    fragment.appendChild(card);
  });
  billingHistoryList.replaceChildren(fragment);
}

const billingRecordDefinitions: Record<BillingRecordKind, {
  table: keyof Pick<BillingCenterData, 'usageRecords' | 'monthlyBills' | 'payments' | 'operations' | 'stopLogs' | 'reopenLogs' | 'packageLogs'>;
  title: string;
  fields: { keys: string[]; label: string; unit?: string; format?: (value: string) => string }[];
}> = {
  usage: {
    table: 'usageRecords',
    title: '上网记录',
    fields: [
      { keys: ['loginTime'], label: '上线时间' },
      { keys: ['logoutTime'], label: '下线时间' },
      { keys: ['time'], label: '使用时长', unit: '分钟' },
      { keys: ['flow'], label: '使用流量', unit: 'MB' },
      { keys: ['costMoney'], label: '计费金额', unit: '元' },
      { keys: ['userIp'], label: 'IPv4' },
      { keys: ['userIp1'], label: 'IPv6' },
      { keys: ['macAddress'], label: 'MAC' },
      { keys: ['accessMethod'], label: '上网方式' },
    ],
  },
  monthly: {
    table: 'monthlyBills',
    title: '历史账单',
    fields: [
      { keys: ['startAt'], label: '账单开始' },
      { keys: ['endAt'], label: '账单结束' },
      { keys: ['package'], label: '套餐' },
      { keys: ['baseFee'], label: '基本月租', unit: '元' },
      { keys: ['usageFee'], label: '流量/时长计费', unit: '元' },
      { keys: ['durationMinutes'], label: '使用时长', unit: '分钟' },
      { keys: ['flowMb'], label: '使用流量', unit: 'MB' },
      { keys: ['billedAt'], label: '出账时间' },
    ],
  },
  payments: {
    table: 'payments',
    title: '充值明细',
    fields: [
      { keys: ['paidAt'], label: '交费时间' },
      { keys: ['amount'], label: '金额', unit: '元' },
      { keys: ['type'], label: '交费类型' },
      { keys: ['terminal'], label: '受理终端' },
      { keys: ['note'], label: '备注' },
    ],
  },
  operations: {
    table: 'operations',
    title: '业务办理记录',
    fields: [
      { keys: ['operatedAt'], label: '办理时间' },
      { keys: ['description'], label: '业务描述' },
      { keys: ['terminal'], label: '受理终端' },
      { keys: ['note'], label: '备注' },
    ],
  },
  stopLogs: {
    table: 'stopLogs',
    title: '报停记录',
    fields: [
      { keys: ['fldoperatedate'], label: '办理时间' },
      { keys: ['fldoperateid'], label: '业务描述', format: value => value === '8' ? '立即报停' : '预约报停' },
      { keys: ['fldadminid'], label: '受理终端' },
      { keys: ['fldmemo'], label: '备注' },
    ],
  },
  reopenLogs: {
    table: 'reopenLogs',
    title: '复通记录',
    fields: [
      { keys: ['fldoperatedate'], label: '办理时间' },
      { keys: ['fldoperateid'], label: '业务描述', format: value => value === '9' ? '立即复通' : '预约复通' },
      { keys: ['fldnewvalue'], label: '预约日期' },
      { keys: ['fldadminid'], label: '受理终端' },
      { keys: ['fldmemo'], label: '备注' },
    ],
  },
  packageLogs: {
    table: 'packageLogs',
    title: '套餐预约记录',
    fields: [
      { keys: ['fldchangedate'], label: '操作时间' },
      { keys: ['fldexcutedate'], label: '生效时间' },
      { keys: ['flddefaultname1'], label: '原套餐' },
      { keys: ['flddefaultname2'], label: '预约套餐' },
      { keys: ['fldstate'], label: '状态', format: value => value === '1' ? '有效' : '已取消' },
      { keys: ['fldstatedate'], label: '状态变更' },
      { keys: ['fldextend'], label: '备注' },
    ],
  },
};

function billingRowValue(row: Record<string, string>, keys: string[]): string {
  for (const key of keys) {
    if (row[key] !== undefined) return row[key];
    const actual = Object.keys(row).find(candidate => candidate.toLowerCase() === key.toLowerCase());
    if (actual) return row[actual];
  }
  return '--';
}

function activeBillingRecordKind(): BillingRecordKind {
  const value = billingRecordKindSelect?.value || 'usage';
  return (value in billingRecordDefinitions ? value : 'usage') as BillingRecordKind;
}

function currentBillingRecordQueryState(kind = activeBillingRecordKind()): BillingRecordQueryState {
  const fallbackYear = billingCenterData?.queryYear || String(new Date().getFullYear());
  const existing = billingRecordQueryStates[kind];
  if (existing) return existing;
  const state = {
    page: 1,
    pageSize: 10,
    startDate: billingCenterData?.queryStartDate || '',
    endDate: billingCenterData?.queryEndDate || '',
    year: fallbackYear,
    queried: false,
  };
  billingRecordQueryStates[kind] = state;
  return state;
}

function initializeBillingRecordQueryStates(data: BillingCenterData) {
  const next: Partial<Record<BillingRecordKind, BillingRecordQueryState>> = {};
  const pageSize = getBillingSource() === 'router' ? 100 : 10;
  (Object.keys(billingRecordDefinitions) as BillingRecordKind[]).forEach(kind => {
    next[kind] = {
      page: 1,
      pageSize,
      startDate: data.queryStartDate,
      endDate: data.queryEndDate,
      year: data.queryYear,
      queried: false,
    };
  });
  billingRecordQueryStates = next;
  billingRecordStartDate.max = data.queryEndDate;
  billingRecordEndDate.max = data.queryEndDate;
}

function billingKindUsesDate(kind: BillingRecordKind): boolean {
  return kind === 'usage' || kind === 'payments' || kind === 'operations';
}

function syncBillingRecordControls() {
  const kind = activeBillingRecordKind();
  const state = currentBillingRecordQueryState(kind);
  const usesDate = billingKindUsesDate(kind);
  const usesYear = kind === 'monthly';
  billingRecordDateFilter.hidden = !usesDate;
  billingRecordYearFilter.hidden = !usesYear;
  billingRecordStartDate.value = state.startDate;
  billingRecordEndDate.value = state.endDate;
  billingRecordYearSelect.setValue(state.year);
  billingRecordPageSizeSelect.setValue(String(state.pageSize));
  if (usesDate) {
    billingRecordRange.textContent = `${state.startDate} 至 ${state.endDate}。`;
  } else if (usesYear) {
    billingRecordRange.textContent = `${state.year} 年历史账单。`;
  } else {
    billingRecordRange.textContent = '该类办理记录不提供日期筛选。';
  }
}

function readBillingRecordQuery(page: number, all = false): BillingRecordQuery | null {
  const kind = activeBillingRecordKind();
  const state = currentBillingRecordQueryState(kind);
  const pageSize = Number.parseInt(billingRecordPageSizeSelect.value || String(state.pageSize), 10);
  if (![10, 20, 25, 50, 100].includes(pageSize)) {
    void customAlert('请选择有效的每页记录数。');
    return null;
  }
  const query: BillingRecordQuery = { kind, page, pageSize, all };
  if (billingKindUsesDate(kind)) {
    const startDate = billingRecordStartDate.value;
    const endDate = billingRecordEndDate.value;
    const start = new Date(`${startDate}T00:00:00`);
    const end = new Date(`${endDate}T00:00:00`);
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    if (!startDate || !endDate || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())
      || start > end || end > today) {
      void customAlert('请检查起止日期，结束日期不能晚于今天。');
      return null;
    }
    query.startDate = startDate;
    query.endDate = endDate;
  } else if (kind === 'monthly') {
    const year = billingRecordYearSelect.value;
    if (!/^\d{4}$/.test(year)) {
      void customAlert('请选择历史账单年份。');
      return null;
    }
    query.year = year;
  }
  return query;
}

function setBillingRecordQueryBusy(busy: boolean) {
  billingRecordQueryBusy = busy;
  // Source changes invalidate the old generation, so remain available during a query.
  for (const id of ['btn-billing-source-router', 'btn-billing-source-local']) {
    (document.getElementById(id) as HTMLButtonElement).disabled = false;
  }
  (document.getElementById('btn-billing-webvpn') as HTMLButtonElement).disabled = busy;
  (document.getElementById('btn-billing-direct') as HTMLButtonElement).disabled = busy;
  btnQueryBillingRecords.disabled = busy || !billingCenterData;
  btnExportBillingRecords.disabled = busy || !currentBillingRecordSelection()?.table.rows.length;
  btnExportAllBillingRecords.disabled = busy || !currentBillingRecordSelection()?.table.total;
  if (busy) {
    btnBillingRecordPrev.disabled = true;
    btnBillingRecordNext.disabled = true;
  } else {
    renderBillingRecordPager();
  }
}

async function requestBillingRecordResult(query: BillingRecordQuery): Promise<BillingRecordResult> {
  if (getBillingSource() === 'router') {
    const bridge = getRouterBillingBridge();
    if (!bridge) throw new Error('路由器计费连接不可用，请重新连接');
    return bridge.queryRecords(query);
  }
  return invoke<BillingRecordResult>('query_billing_records', {
    query,
    ...billingRequestAccount(),
  });
}

async function queryBillingRecords(page: number) {
  if (!billingCenterData || billingRecordQueryBusy) return;
  const generation = billingViewGeneration;
  if (getBillingSource() !== 'router' && !await ensureBillingRequestForeground()) return;
  const query = readBillingRecordQuery(page);
  if (!query) return;
  const queriedKind = query.kind;
  const scrollContainer = billingRecordsList.closest('main') as HTMLElement | null;
  const previousScrollTop = scrollContainer?.scrollTop ?? 0;
  const previousListHeight = billingRecordsList.getBoundingClientRect().height;
  if (previousListHeight > 0) billingRecordsList.style.minHeight = `${previousListHeight}px`;
  const original = btnQueryBillingRecords.innerHTML;
  setBillingRecordQueryBusy(true);
  btnQueryBillingRecords.textContent = '查询中…';
  try {
    const result = await requestBillingRecordResult(query);
    if (generation !== billingViewGeneration) return;
    if (!billingCenterData || result.kind !== queriedKind) {
      throw new Error('计费记录类型与请求不一致');
    }
    const definition = billingRecordDefinitions[queriedKind];
    billingCenterData[definition.table] = result.table;
    billingRecordQueryStates[queriedKind] = {
      page: result.page,
      pageSize: result.pageSize,
      startDate: result.startDate || query.startDate || '',
      endDate: result.endDate || query.endDate || '',
      year: result.year || query.year || billingCenterData.queryYear,
      queried: true,
    };
    if (activeBillingRecordKind() === queriedKind) {
      syncBillingRecordControls();
      renderBillingRecords();
    }
  } catch (error) {
    if (generation !== billingViewGeneration) return;
    await customAlert(`账单记录查询失败：${String(error)}`);
  } finally {
    if (generation !== billingViewGeneration) return;
    btnQueryBillingRecords.innerHTML = original;
    setBillingRecordQueryBusy(false);
    renderIcons(btnQueryBillingRecords);
    requestAnimationFrame(() => {
      if (scrollContainer) scrollContainer.scrollTop = previousScrollTop;
      billingRecordsList.style.removeProperty('min-height');
      requestAnimationFrame(() => {
        if (scrollContainer) scrollContainer.scrollTop = previousScrollTop;
      });
    });
  }
}

function currentBillingRecordSelection(): { kind: BillingRecordKind; definition: typeof billingRecordDefinitions[BillingRecordKind]; table: BillingTable } | null {
  if (!billingCenterData) return null;
  const kind = activeBillingRecordKind();
  const definition = billingRecordDefinitions[kind];
  return { kind, definition, table: billingCenterData[definition.table] };
}

function renderBillingRecordPager() {
  const selection = currentBillingRecordSelection();
  if (!selection) {
    billingRecordPageLabel.textContent = '第 1 / 1 页';
    btnBillingRecordPrev.disabled = true;
    btnBillingRecordNext.disabled = true;
    return;
  }
  const state = currentBillingRecordQueryState(selection.kind);
  if (!state.queried) {
    billingRecordPageLabel.textContent = '尚未查询';
    btnBillingRecordPrev.disabled = true;
    btnBillingRecordNext.disabled = true;
    return;
  }
  const pages = Math.max(1, Math.ceil(selection.table.total / state.pageSize));
  billingRecordPageLabel.textContent = `第 ${state.page} / ${pages} 页`;
  btnBillingRecordPrev.disabled = billingRecordQueryBusy || state.page <= 1;
  btnBillingRecordNext.disabled = billingRecordQueryBusy || state.page >= pages;
}

function renderBillingRecords() {
  const selection = currentBillingRecordSelection();
  if (!selection) {
    billingRecordTotal.textContent = '0';
    billingRecordSummary.replaceChildren();
    billingRecordsList.replaceChildren(createBillingEmpty('尚未读取完整账单数据'));
    btnExportBillingRecords.disabled = true;
    btnExportAllBillingRecords.disabled = true;
    renderBillingRecordPager();
    return;
  }
  const { kind, definition, table } = selection;
  const queryState = currentBillingRecordQueryState(kind);
  if (!queryState.queried) {
    billingRecordTotal.textContent = '0';
    billingRecordSummary.replaceChildren();
    billingRecordsList.replaceChildren(createBillingEmpty(`点击“查询”读取${definition.title}`));
    btnExportBillingRecords.disabled = true;
    btnExportAllBillingRecords.disabled = true;
    renderBillingRecordPager();
    return;
  }
  billingRecordTotal.textContent = String(table.total);
  btnExportBillingRecords.disabled = billingRecordQueryBusy || table.rows.length === 0;
  btnExportAllBillingRecords.disabled = billingRecordQueryBusy || table.total === 0;
  const summary = document.createDocumentFragment();
  Object.entries(table.summary).forEach(([name, value]) => {
    const item = document.createElement('span');
    item.className = 'billing-summary-chip';
    item.textContent = `${name}: ${value}`;
    summary.appendChild(item);
  });
  billingRecordSummary.replaceChildren(summary);
  if (table.rows.length === 0) {
    billingRecordsList.replaceChildren(createBillingEmpty(`暂无${definition.title}`));
    renderBillingRecordPager();
    return;
  }
  const fragment = document.createDocumentFragment();
  table.rows.forEach((row, index) => {
    const card = document.createElement('article');
    card.className = 'billing-record-card billing-module-record-card';
    const title = document.createElement('div');
    title.className = 'billing-record-header';
    const strong = document.createElement('strong');
    strong.textContent = `${definition.title} #${(queryState.page - 1) * queryState.pageSize + index + 1}`;
    title.appendChild(strong);
    const grid = document.createElement('div');
    grid.className = 'billing-record-grid';
    definition.fields.forEach(field => {
      let value = billingRowValue(row, field.keys);
      if (field.format) value = field.format(value);
      if (field.unit && value !== '--' && !value.endsWith(field.unit)) value = `${value} ${field.unit}`;
      grid.appendChild(createBillingField(field.label, value));
    });
    card.append(title, grid);
    fragment.appendChild(card);
  });
  billingRecordsList.replaceChildren(fragment);
  renderBillingRecordPager();
}

function normalizedPackageName(value: string | null | undefined): string {
  return (value || '').replace(/\s+/g, '').toLocaleLowerCase('zh-CN');
}

function billingPackageOptionIsCurrent(
  option: BillingPackageOption,
  service: BillingServiceState,
): boolean {
  return option.id === (service.currentPackageId || uniquelyNamedBillingPackage(service, service.currentPackage)?.id);
}

function uniquelyNamedBillingPackage(service: BillingServiceState, name: string | null | undefined) {
  const key = normalizedPackageName(name);
  if (!key) return undefined;
  const matches = service.packageOptions.filter(option => normalizedPackageName(option.name) === key);
  return matches.length === 1 ? matches[0] : undefined;
}

function updateBillingPackageActionButton() {
  const service = billingCenterData?.service;
  const selected = service?.packageOptions.find(option => option.id === selectedBillingPackageId);
  const restoresCurrentPackage = Boolean(
    service
    && selected
    && hasDistinctBillingPackageReservation
    && billingPackageOptionIsCurrent(selected, service),
  );
  btnBillingPackage.textContent = restoresCurrentPackage
    ? '下一周期沿用当前套餐'
    : '确认预约套餐';
  btnBillingPackage.disabled = !selectedBillingPackageId
    || selectedBillingPackageId === effectiveNextBillingPackageId;
}

function renderBillingService(data: BillingCenterData) {
  const service = data.service;
  billingServiceStatusBadge.textContent = service.accountStatus || '未知';
  billingServiceStatusBadge.className = `billing-state-badge ${service.accountStatus === '正常' ? 'success' : service.accountStatus ? 'warning' : 'neutral'}`;
  billingServiceReason.textContent = service.statusReason || service.packageDetail || '报停、复通、套餐预约与消费保护。';
  billingServicePackage.textContent = service.currentPackage || '--';
  billingServiceSettlement.textContent = service.nextSettlementDate || '--';
  billingServiceSpend.textContent = service.currentCycleSpend || '--';
  billingServiceLimit.textContent = service.consumeLimit || '--';
  btnBillingStopNow.disabled = !service.canStopNow;
  btnBillingReopenNow.disabled = !service.canReopenNow;
  btnBillingConsumeLimit.disabled = false;

  const currentId = service.currentPackageId || uniquelyNamedBillingPackage(service, service.currentPackage)?.id || '';
  const scheduledId = service.scheduledPackageId || uniquelyNamedBillingPackage(service, service.scheduledPackage)?.id || '';
  const scheduledMatchesCurrent = Boolean(currentId) && currentId === scheduledId;
  const hasDistinctReservation = service.packageScheduled && !scheduledMatchesCurrent;
  hasDistinctBillingPackageReservation = hasDistinctReservation;
  effectiveNextBillingPackageId = hasDistinctReservation ? scheduledId : currentId;
  selectedBillingPackageId = effectiveNextBillingPackageId;
  btnBillingCancelPackage.hidden = !hasDistinctReservation;
  btnBillingCancelPackage.disabled = !hasDistinctReservation;
  if (hasDistinctReservation && !scheduledId && service.scheduledPackage) {
    billingServiceReason.textContent += ` 下期预约：${service.scheduledPackage}。`;
  }

  if (service.packageOptions.length === 0) {
    billingPackageOptions.replaceChildren(createBillingEmpty('当前没有可预约套餐'));
    btnBillingPackage.disabled = true;
  } else {
    const fragment = document.createDocumentFragment();
    service.packageOptions.forEach(option => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'billing-package-option';
      button.dataset.packageId = option.id;
      const isCurrent = billingPackageOptionIsCurrent(option, service);
      const isNext = option.id === effectiveNextBillingPackageId;
      button.classList.toggle('selected', isNext);
      button.setAttribute('aria-pressed', String(isNext));
      const name = document.createElement('strong');
      name.textContent = option.name;
      const description = document.createElement('span');
      description.textContent = option.description || '计费系统未提供套餐说明';
      button.append(name, description);
      if (isCurrent || isNext) {
        const badges = document.createElement('div');
        badges.className = 'billing-package-badges';
        if (isCurrent) {
          const badge = document.createElement('span');
          badge.className = 'billing-package-badge current';
          badge.textContent = '当前周期';
          badges.appendChild(badge);
        }
        if (isNext) {
          const badge = document.createElement('span');
          badge.className = 'billing-package-badge next';
          badge.textContent = '下一周期';
          badges.appendChild(badge);
        }
        button.appendChild(badges);
      }
      fragment.appendChild(button);
    });
    billingPackageOptions.replaceChildren(fragment);
  }
  updateBillingPackageActionButton();
  updateTopUpPackageAction();
}

function renderBillingDevices(data: BillingCenterData) {
  billingDeviceCount.textContent = String(data.devices.total);
  btnBillingBindMac.disabled = false;
  if (data.devices.rows.length === 0) {
    billingDeviceList.replaceChildren(createBillingEmpty('暂无已绑定设备'));
  } else {
    const fragment = document.createDocumentFragment();
    data.devices.rows.forEach(row => {
      const mac = billingRowValue(row, ['mac', '1']);
      const card = document.createElement('article');
      card.className = 'billing-record-card';
      const header = document.createElement('div');
      header.className = 'billing-record-header';
      const title = document.createElement('strong');
      title.textContent = mac;
      const unbind = document.createElement('button');
      unbind.type = 'button';
      unbind.className = 'btn btn-danger btn-sm action-billing-unbind-mac';
      unbind.dataset.mac = mac;
      unbind.textContent = '解除绑定';
      header.append(title, unbind);
      const grid = document.createElement('div');
      grid.className = 'billing-record-grid';
      grid.append(
        createBillingField('在线状态', billingRowValue(row, ['online', '0']) === '0' ? '离线' : '在线'),
        createBillingField('终端信息', billingRowValue(row, ['device', '2'])),
        createBillingField('最近登录', billingRowValue(row, ['lastLoginAt', '3'])),
        createBillingField('最近 IP', billingRowValue(row, ['lastIp', '4'])),
      );
      card.append(header, grid);
      fragment.appendChild(card);
    });
    billingDeviceList.replaceChildren(fragment);
  }

  if (!billingRechargeState.textContent?.trim() || billingRechargeState.textContent.includes('正在读取')) {
    billingRechargeState.textContent = activeRechargeMethod === 'alipay'
      ? '选择校园卡、目标学工号和金额后，App 将先核对所选校园卡，再创建支付宝支付入口。'
      : activeRechargeMethod === 'wechat'
        ? '选择校园卡、目标学工号和金额后，App 将核对账户，并由后端保持会话直接唤起微信。'
        : '选择校园卡、目标学工号和金额后，App 将通过统一认证核对双方账户与可充值状态。';
  }
}

function applyBillingPasswordPolicy(policy: BillingPasswordPolicy) {
  const requirements = [
    `${policy.minLength}–${policy.maxLength} 位`,
    policy.requireUppercase ? '大写字母' : '',
    policy.requireLowercase ? '小写字母' : '',
    policy.requireDigit ? '数字' : '',
    policy.requireSpecial ? '特殊字符 !@#$%^&*()' : '',
  ].filter(Boolean);
  billingPasswordPolicy.textContent = `密码要求：${requirements.join('、')}`;
  [billingOldPassword, billingNewPassword, billingConfirmPassword].forEach(input => {
    input.maxLength = policy.maxLength || 16;
  });
}

function syncStandaloneBillingSecurity() {
  applyBillingPasswordPolicy(UNIFIED_AUTH_PASSWORD_POLICY);
  const accountAvailable = getBillingSource() === 'router'
    ? Boolean(getRouterBillingBridge()?.currentAccount())
    : availableBillingAccounts().some(account => account.user === selectedBillingAccountUser());
  btnBillingPassword.disabled = !accountAvailable;
}

function renderBillingSecurity(data: BillingCenterData) {
  applyBillingPasswordPolicy(data.passwordPolicy || UNIFIED_AUTH_PASSWORD_POLICY);
  const accountAvailable = getBillingSource() === 'router'
    ? Boolean(getRouterBillingBridge()?.currentAccount())
    : availableBillingAccounts().some(account => account.user === selectedBillingAccountUser());
  btnBillingPassword.disabled = !accountAvailable;
  const questionOptions = data.securityQuestions.map(question => ({ value: question.id, text: question.text }));
  billingQuestionSelects.forEach((select, index) => {
    select.setOptions(questionOptions.map(option => ({ ...option })));
    select.setValue('');
    select.triggerSpan.textContent = `选择问题${['一', '二', '三'][index]}`;
  });
  btnBillingQuestions.disabled = questionOptions.length === 0;
}

function resetBillingCenterForSelectedAccount() {
  const account = selectedBillingAccountUser();
  billingCenterAccount.textContent = account || '--';
  billingCenterBalance.textContent = '--';
  billingCenterFlow.textContent = '--';
  billingCenterStatus.textContent = '--';
  billingCenterStatus.className = '';
  billingMauthBadge.className = 'billing-state-badge neutral';
  billingMauthBadge.textContent = '未知';
  btnToggleBillingMauth.disabled = true;
  btnToggleBillingMauth.textContent = '状态未知';
  renderBillingOnlineSessions([]);
  renderBillingHistory([]);
  billingRecordTotal.textContent = '0';
  billingRecordSummary.replaceChildren();
  billingRecordsList.replaceChildren(createBillingEmpty('请查询所选账号的账单记录'));
  billingServiceStatusBadge.className = 'billing-state-badge neutral';
  billingServiceStatusBadge.textContent = '未知';
  billingServiceReason.textContent = '正在读取所选账号的账户服务状态。';
  [billingServicePackage, billingServiceSettlement, billingServiceSpend, billingServiceLimit]
    .forEach(element => { element.textContent = '--'; });
  btnBillingStopNow.disabled = true;
  btnBillingReopenNow.disabled = true;
  btnBillingConsumeLimit.disabled = true;
  btnBillingPackage.disabled = true;
  selectedBillingPackageId = '';
  effectiveNextBillingPackageId = '';
  hasDistinctBillingPackageReservation = false;
  btnBillingPackage.textContent = '确认预约套餐';
  btnBillingCancelPackage.hidden = true;
  btnBillingCancelPackage.disabled = true;
  updateTopUpPackageAction();
  billingPackageOptions.replaceChildren(createBillingEmpty('正在读取可预约套餐…'));
  billingDeviceCount.textContent = '0';
  btnBillingBindMac.disabled = true;
  billingDeviceList.replaceChildren(createBillingEmpty('正在读取设备列表…'));
  billingCenterMessage.textContent = billingSelectionKey() === CURRENT_BILLING_SESSION ? '正在通过校园网会话进入当前账号的计费系统' : account ? `正在读取账号 ${account} 的计费数据` : '请选择当前登录账号或添加已保存密码的账号';
  syncBillingCenterMessageVisibility();
  syncStandaloneBillingSecurity();
  renderIcons(document.getElementById('billing-center')!);
}

function renderBillingCenterData(data: BillingCenterData) {
  if (getBillingSource() === 'router') {
    billingCenterData = data;
    const info = billingOverviewToUserInfo(data.overview);
    renderBillingCenter(info);
    initializeBillingRecordQueryStates(data);
    syncBillingRecordControls();
    renderBillingRecords();
    renderBillingService(data);
    renderBillingDevices(data);
    renderBillingSecurity(data);
    const messages = [...info.billingWarnings, ...data.warnings].filter(Boolean) as string[];
    billingCenterMessage.textContent = messages.join('\n');
    syncBillingCenterMessageVisibility();
    renderIcons(document.getElementById('billing-center')!);
    return;
  }
  if (billingSelectionKey() === CURRENT_BILLING_SESSION) currentBillingSessionUser = data.account;
  billingCenterData = data;
  updateBillingAccountOptions();
  const info = billingOverviewToUserInfo(data.overview);
  renderBillingCenter(info);
  initializeBillingRecordQueryStates(data);
  syncBillingRecordControls();
  renderBillingRecords();
  renderBillingService(data);
  syncPortalUserInfoFromBilling(data.account, {
    balance: data.overview.balance,
    flow: data.overview.remainingFlow,
    flowPending: false,
    usedFlow: data.overview.usedFlow,
    package: data.service.currentPackage || data.overview.package,
    packageDetail: data.service.packageDetail || data.overview.packageDetail,
    billingCycle: data.overview.billingCycle,
    consumeLimit: data.service.consumeLimit || data.overview.consumeLimit,
    currentCycleSpend: data.service.currentCycleSpend || data.overview.currentCycleSpend,
  });
  renderBillingDevices(data);
  renderBillingSecurity(data);
  const messages = [
    ...info.billingWarnings,
    ...data.warnings,
  ].filter(Boolean) as string[];
  billingCenterMessage.textContent = messages.join('\n');
  syncBillingCenterMessageVisibility();
  renderIcons(document.getElementById('billing-center')!);
}

let billingRefreshFadeTimer: number | null = null;
let billingRefreshResetTimer: number | null = null;
let billingRefreshAnimationGeneration = 0;

function cancelBillingRefreshCompletionAnimation() {
  billingRefreshAnimationGeneration += 1;
  if (billingRefreshFadeTimer !== null) {
    window.clearTimeout(billingRefreshFadeTimer);
    billingRefreshFadeTimer = null;
  }
  if (billingRefreshResetTimer !== null) {
    window.clearTimeout(billingRefreshResetTimer);
    billingRefreshResetTimer = null;
  }
  btnRefreshBillingCenter.classList.remove('is-complete', 'is-fading', 'is-resetting');
}

function updateBillingRefreshProgress(percent: number, loading: boolean) {
  if (loading) cancelBillingRefreshCompletionAnimation();
  else btnRefreshBillingCenter.classList.remove('is-complete', 'is-fading', 'is-resetting');
  const normalized = Math.max(0, Math.min(100, Math.round(Number.isFinite(percent) ? percent : 0)));
  btnRefreshBillingCenter.style.setProperty('--billing-refresh-progress', `${normalized}%`);
  btnRefreshBillingCenter.classList.toggle('is-loading', loading);
  billingRefreshLabel.textContent = loading ? `${normalized}%` : '刷新';
  if (loading) {
    btnRefreshBillingCenter.setAttribute('role', 'progressbar');
    btnRefreshBillingCenter.setAttribute('aria-valuemin', '0');
    btnRefreshBillingCenter.setAttribute('aria-valuemax', '100');
    btnRefreshBillingCenter.setAttribute('aria-valuenow', String(normalized));
  } else {
    btnRefreshBillingCenter.removeAttribute('role');
    btnRefreshBillingCenter.removeAttribute('aria-valuemin');
    btnRefreshBillingCenter.removeAttribute('aria-valuemax');
    btnRefreshBillingCenter.removeAttribute('aria-valuenow');
  }
}

function finishBillingRefreshProgress() {
  cancelBillingRefreshCompletionAnimation();
  const generation = billingRefreshAnimationGeneration;
  btnRefreshBillingCenter.style.setProperty('--billing-refresh-progress', '100%');
  btnRefreshBillingCenter.classList.remove('is-loading');
  btnRefreshBillingCenter.classList.add('is-complete');
  billingRefreshLabel.textContent = '完成';
  btnRefreshBillingCenter.removeAttribute('role');
  btnRefreshBillingCenter.removeAttribute('aria-valuemin');
  btnRefreshBillingCenter.removeAttribute('aria-valuemax');
  btnRefreshBillingCenter.removeAttribute('aria-valuenow');
  requestAnimationFrame(() => {
    if (generation === billingRefreshAnimationGeneration) {
      btnRefreshBillingCenter.classList.add('is-fading');
    }
  });
  billingRefreshFadeTimer = window.setTimeout(() => {
    if (generation !== billingRefreshAnimationGeneration) return;
    billingRefreshFadeTimer = null;
    // Keep the already-faded overlay transparent while its width is reset.
    // Otherwise removing is-fading makes the 100% bar visible again and the
    // ordinary width transition looks like a failed refresh counting down.
    btnRefreshBillingCenter.classList.add('is-resetting');
    btnRefreshBillingCenter.style.setProperty('--billing-refresh-progress', '0%');
    btnRefreshBillingCenter.classList.remove('is-complete', 'is-fading');
    billingRefreshLabel.textContent = '刷新';
    billingRefreshResetTimer = window.setTimeout(() => {
      if (generation !== billingRefreshAnimationGeneration) return;
      billingRefreshResetTimer = null;
      btnRefreshBillingCenter.classList.remove('is-resetting');
    }, 34);
  }, 720);
}

async function refreshBillingCenterData() {
  if(getBillingSource()==='router' && activeBillingWorkbenchSection==='upstreams') {
    const generation=billingViewGeneration;billingCenterMessage.textContent='';syncBillingCenterMessageVisibility();
    try {await getRouterBillingBridge()?.refreshSummary();}catch(error){if(generation!==billingViewGeneration || getBillingSource()!=='router')return;billingCenterMessage.textContent=String(error);syncBillingCenterMessageVisibility();}return;
  }
  const generation = billingViewGeneration;
  if (getBillingSource() === 'router') {
    const bridge = getRouterBillingBridge();
    if (!bridge || billingCenterLoading || billingRecordQueryBusy) return;
    billingCenterLoading = true;
    btnRefreshBillingCenter.disabled = true;
    billingAccountSelect.setDisabled(true);
    setBillingRecordQueryBusy(true);
    updateBillingRefreshProgress(2, true);
    billingCenterMessage.textContent = '正在查询路由器计费数据…';
    syncBillingCenterMessageVisibility();
    let completed = false;
    try {
      await bridge.refresh();
      if (generation !== billingViewGeneration) return;
      completed = true;
    } catch (error) {
      if (generation !== billingViewGeneration) return;
      billingCenterMessage.textContent = `路由器计费数据读取失败：${String(error)}`;
      syncBillingCenterMessageVisibility();
    } finally {
      if (generation !== billingViewGeneration) return;
      btnRefreshBillingCenter.disabled = false;
      billingAccountSelect.setDisabled(false);
      if (completed) finishBillingRefreshProgress();
      else updateBillingRefreshProgress(0, false);
      setBillingRecordQueryBusy(false);
      billingCenterLoading = false;
    }
    return;
  }
  if (billingRecordQueryBusy || billingCenterLoading) return;
  if (!await ensureBillingRequestForeground()) return;
  if (generation !== billingViewGeneration) return;
  const selection = billingSelectionKey();
  const requestAccount = billingRequestAccount();
  billingCenterLoading = true;
  btnRefreshBillingCenter.disabled = true;
  billingAccountSelect.setDisabled(true);
  setBillingRecordQueryBusy(true);
  updateBillingRefreshProgress(2, true);
  billingCenterMessage.textContent = requestAccount.currentSession ? '正在通过校园网会话进入当前账号的计费系统' : '正在连接计费系统';
  syncBillingCenterMessageVisibility();
  let completed = false;
  try {
    const data = await invoke<BillingCenterData>('get_billing_center', requestAccount);
    if (generation !== billingViewGeneration || billingSelectionKey() !== selection) return;
    renderBillingCenterData(data);
    completed = true;
  } catch (error) {
    if (generation !== billingViewGeneration) return;
    billingCenterMessage.textContent = `完整计费数据读取失败：${String(error)}`;
    syncBillingCenterMessageVisibility();
    syncStandaloneBillingSecurity();
  } finally {
    if (generation !== billingViewGeneration) return;
    btnRefreshBillingCenter.disabled = false;
    billingAccountSelect.setDisabled(false);
    if (completed) finishBillingRefreshProgress();
    else updateBillingRefreshProgress(0, false);
    setBillingRecordQueryBusy(false);
    billingCenterLoading = false;
  }
}

function buildBillingCsv(
  table: BillingTable,
  definition: typeof billingRecordDefinitions[BillingRecordKind],
): string {
  const safeCell = (raw: string) => {
    const value = /^[=+\-@]/.test(raw.trimStart()) ? `'${raw}` : raw;
    return `"${value.replaceAll('"', '""')}"`;
  };
  const columns = definition.fields;
  const lines = [
    columns.map(column => safeCell(column.label)).join(','),
    ...table.rows.map(row => columns.map(column => {
      let value = billingRowValue(row, column.keys);
      if (column.format) value = column.format(value);
      return safeCell(value);
    }).join(',')),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}

async function saveBillingCsv(kind: BillingRecordKind, title: string, csv: string) {
  if (window.__TAURI__) {
    const destination = await invoke<string>('export_billing_csv', { kind, csv });
    const androidBridge = window.AndroidBridge;
    if (IS_ANDROID && androidBridge?.shareExportFile) {
      const launched = Boolean(androidBridge.shareExportFile(destination, `BJUT-AL ${title}`));
      if (!launched) throw new Error('系统分享窗口启动失败');
      return;
    }
    await customAlert(`CSV 已导出到：\n${destination}`, '导出完成');
    return;
  }
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `BJUT-AL-${title}-${new Date().toISOString().slice(0, 10)}.csv`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportBillingRecords(all: boolean) {
  const generation = billingViewGeneration;
  const selection = currentBillingRecordSelection();
  if (!selection || (all ? selection.table.total === 0 : selection.table.rows.length === 0)) return;
  if (all && getBillingSource() !== 'router' && !await ensureBillingRequestForeground()) return;
  const button = all ? btnExportAllBillingRecords : btnExportBillingRecords;
  const original = button.innerHTML;
  setBillingRecordQueryBusy(true);
  button.textContent = all ? '读取全部…' : '导出中…';
  try {
    let table = selection.table;
    if (all) {
      const query = readBillingRecordQuery(1, true);
      if (!query) return;
      const result = await requestBillingRecordResult(query);
      if (generation !== billingViewGeneration) return;
      if (result.kind !== selection.kind) throw new Error('计费记录类型与请求不一致');
      table = result.table;
    }
    const csv = buildBillingCsv(table, selection.definition);
    await saveBillingCsv(selection.kind, selection.definition.title, csv);
  } catch (error) {
    if (generation !== billingViewGeneration) return;
    await customAlert(`导出账单记录失败：${String(error)}`);
  } finally {
    if (generation !== billingViewGeneration) return;
    button.innerHTML = original;
    setBillingRecordQueryBusy(false);
    renderIcons(button);
  }
}

function billingOverviewToUserInfo(overview: BillingOverview): UserInfo {
  return {
    account: overview.account,
    balance: overview.balance,
    flow: overview.remainingFlow,
    flowPending: false,
    source: 'billing',
    status: overview.status,
    statusReason: overview.statusReason,
    package: overview.package,
    packageDetail: overview.packageDetail,
    usedFlow: overview.usedFlow,
    billingCycle: overview.billingCycle,
    consumeLimit: overview.consumeLimit,
    currentCycleSpend: overview.currentCycleSpend,
    updatedAt: overview.updatedAt,
    loginHistory: overview.loginHistory || [],
    onlineSessions: overview.onlineSessions || [],
    offlineTip: overview.offlineTip,
    mauthEnabled: overview.mauthEnabled,
    billingWarnings: overview.warnings || [],
  };
}

function clearBillingSecretInputs() {
  [billingOldPassword, billingNewPassword, billingConfirmPassword, billingQuestionPassword]
    .forEach(resetSensitivePasswordInput);
  [1, 2, 3].forEach(index => {
    const answer = document.getElementById(`billing-answer-${index}`) as HTMLInputElement;
    answer.value = '';
  });
}

function activateRechargeMethod(method: RechargeMethod) {
  if (!['campus-card', 'alipay', 'wechat'].includes(method)) return;
  activeRechargeMethod = method;
  billingRechargeMethodButtons.forEach(button => {
    const active = button.dataset.rechargeMethodTarget === method;
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', String(active));
  });
  const alipay = method === 'alipay';
  const wechat = method === 'wechat';
  billingRechargeMethodTitle.textContent = alipay
    ? '支付宝充值网费'
    : wechat
      ? '微信充值网费'
      : '从校园卡转入网费';
  billingRechargeMethodDescription.textContent = alipay
    ? '支付宝先为所选校园卡充值；检测到余额增量与订单金额完全一致后，App 会自动把同一金额转入目标网费账户。'
    : wechat
      ? IS_ANDROID
        ? '后端保持学校支付会话并直接唤起微信；若返回后仍未确认付款，将提供二维码、继续支付和确认已支付入口。'
        : '后端保持学校支付会话；桌面端生成 red.bjutdown.work 安全接力二维码，付款确认后自动转入目标网费账户。'
      : '将先核对校园卡余额和目标账户，二次确认后再执行一次扣费。';
  btnBillingRecharge.textContent = alipay
    ? activeAlipayPayment
      ? alipayArrivalReady
        ? '从校园卡转入目标网费账户'
        : '继续当前支付宝订单'
      : '核对并前往支付宝'
    : wechat
      ? activeWechatPayment ? '继续当前微信订单' : '核对并前往微信支付'
      : '核对充值信息';
  billingRechargeState.textContent = alipay
    ? '支付宝页会保留原会话；回到 App 后将自动核对到账并继续转入目标网费账户。'
    : wechat
      ? '目标和金额保持不变；后端将以同一会话进入 Tenpay，仅把通过安全校验的微信支付地址用于直接唤起或接力二维码。'
      : '校园卡、目标和金额保持不变；确认后从所选账号的校园卡直接转入网费。';
  if (activeAlipayPayment) {
    btnBillingAlipayShowPayment.hidden = IS_ANDROID || !alipay;
  } else {
    btnBillingAlipayShowPayment.hidden = true;
  }
  updateAlipayTransferAction();
  btnBillingWechatContinue.hidden = !wechat || !activeWechatPayment;
  btnBillingWechatShowPayment.hidden = !wechat || !activeWechatPayment;
}

function setRechargeBusy(busy: boolean, label?: string) {
  btnBillingRecharge.disabled = busy;
  btnBillingAlipayTransfer.disabled = busy;
  btnBillingWechatShowPayment.disabled = busy;
  billingRechargeCardAccountSelect.setDisabled(busy);
  billingRechargeTargetAccountSelect.setDisabled(busy);
  billingRechargeAccount.disabled = busy || billingRechargeTargetAccountSelect.value !== '__custom__';
  billingRechargeAmount.disabled = busy;
  if (busy) btnBillingTopUpPackage.disabled = true;
  else updateTopUpPackageAction();
  billingRechargeMethodButtons.forEach(button => { button.disabled = busy; });
  btnBillingRecharge.textContent = label || (activeRechargeMethod === 'alipay'
    ? activeAlipayPayment
      ? alipayArrivalReady
        ? '从校园卡转入目标网费账户'
        : '继续当前支付宝订单'
      : '核对并前往支付宝'
    : activeRechargeMethod === 'wechat'
      ? activeWechatPayment ? '继续当前微信订单' : '核对并前往微信支付'
      : '核对充值信息');
}

function updateRechargeProgress(percent: number, text: string, visible = true) {
  const normalized = Math.max(0, Math.min(100, Math.round(percent)));
  billingRechargeProgress.setAttribute('aria-valuenow', String(normalized));
  billingRechargeProgressText.textContent = text;
  billingRechargeProgressPercent.textContent = `${normalized}%`;
  billingRechargeProgressBar.style.width = `${normalized}%`;
  setVisible(billingRechargeProgress, visible);
}

function finishRechargeProgress(text: string) {
  updateRechargeProgress(100, text);
  window.setTimeout(() => {
    if (billingRechargeProgressText.textContent === text) {
      setVisible(billingRechargeProgress, false);
    }
  }, 1800);
}

function formatBillingCurrency(value: string) {
  const normalized = value.trim();
  return normalized.endsWith('元') ? normalized : `${normalized} 元`;
}

function parseBillingCurrency(value: string) {
  const matched = value.replaceAll(',', '').match(/-?\d+(?:\.\d+)?/);
  return matched ? Number(matched[0]) : Number.NaN;
}

function parseBillingCents(value: string) {
  const amount = parseBillingCurrency(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) : Number.NaN;
}

function parseBillingTenThousandths(value: string): number | null {
  const matched = value.replaceAll(',', '').match(/-?\d+(?:\.\d+)?/);
  if (!matched) return null;
  const negative = matched[0].startsWith('-');
  const unsigned = negative ? matched[0].slice(1) : matched[0];
  const [wholePart, fractionPart = ''] = unsigned.split('.');
  const whole = Number.parseInt(wholePart, 10);
  const fraction = Number.parseInt(fractionPart.padEnd(4, '0').slice(0, 4), 10) || 0;
  if (!Number.isSafeInteger(whole)) return null;
  const scaled = whole * 10_000 + fraction;
  return negative ? -scaled : scaled;
}

function selectedRechargeTargetAccount(): string {
  return billingRechargeTargetAccountSelect.value === '__custom__'
    ? billingRechargeAccount.value.trim()
    : billingRechargeTargetAccountSelect.value;
}

function topUpPackageSuggestion(): {
  amount: string;
  packageName: string;
  alreadyCovered: boolean;
} | null {
  const portalInfo = portalUserInfoCache;
  if (portalInfo?.source !== 'portal' || !portalInfo.account) return null;
  const payer = selectedRechargePayerAccount();
  const target = selectedRechargeTargetAccount();
  if (payer !== portalInfo.account || target !== portalInfo.account) return null;
  if (billingCenterData?.account !== portalInfo.account) return null;
  const service = billingCenterData.service;
  const packageName = (service.packageScheduled ? service.scheduledPackage : service.currentPackage) || '';
  const fee = service.renewalMonthlyFeeTenThousandths;
  const balance = parseBillingTenThousandths(portalInfo.balance);
  if (typeof fee !== 'number' || !Number.isSafeInteger(fee) || fee < 0 || balance === null) return null;
  const shortfall = fee - balance;
  if (shortfall <= 0) return { amount: '0.00', packageName, alreadyCovered: true };
  const cents = Math.floor((shortfall + 99) / 100);
  if (cents <= 0 || cents > 50_000) return null;
  return {
    amount: (cents / 100).toFixed(2),
    packageName,
    alreadyCovered: false,
  };
}

function updateTopUpPackageAction() {
  const suggestion = topUpPackageSuggestion();
  btnBillingTopUpPackage.hidden = suggestion === null;
  if (!suggestion) return;
  const label = btnBillingTopUpPackage.querySelector('span');
  if (suggestion.alreadyCovered) {
    btnBillingTopUpPackage.disabled = true;
    if (label) label.textContent = '下月套餐余额已充足';
    btnBillingTopUpPackage.title = `${suggestion.packageName}所需余额已充足`;
  } else {
    btnBillingTopUpPackage.disabled = false;
    if (label) label.textContent = `补足下月套餐 · ${suggestion.amount} 元`;
    btnBillingTopUpPackage.title = `按${suggestion.packageName}与当前余额计算，向上取整到分`;
  }
}

function formatBillingCents(cents: number) {
  return `${(cents / 100).toFixed(2)} 元`;
}

function renderRechargePreview(preview: RechargePreview) {
  billingRechargePayer.textContent = preview.payerAccount;
  billingRechargeCardBalance.textContent = formatBillingCurrency(preview.cardBalance);
  billingRechargeTargetStatus.textContent = preview.targetStatus;
  billingRechargeTargetBalance.textContent = formatBillingCurrency(preview.targetBalance);
  setVisible(billingRechargePreview, true);
  billingRechargeState.textContent = `信息已核对；充值入口开放时间 ${preview.allowedTime}，确认信息将在 ${preview.expiresInSeconds} 秒后失效。`;
}

function renderRechargeBalances(snapshot: RechargeBalanceSnapshot) {
  billingRechargePayer.textContent = snapshot.payerAccount;
  billingRechargeCardBalance.textContent = formatBillingCurrency(snapshot.cardBalance);
  billingRechargeTargetStatus.textContent = snapshot.targetStatus;
  billingRechargeTargetBalance.textContent = formatBillingCurrency(snapshot.targetBalance);
  setVisible(billingRechargePreview, true);
  if (
    portalUserInfoCache?.source === 'portal'
    && portalUserInfoCache.account === snapshot.payerAccount
  ) {
    portalUserInfoCache = {
      ...portalUserInfoCache,
      balance: formatBillingCurrency(snapshot.cardBalance),
      updatedAt: new Date().toISOString(),
    };
    infoBalance.textContent = portalUserInfoCache.balance || '--';
    renderDashboardTrafficCards();
    updateTopUpPackageAction();
  }
}

async function refreshRechargeBalancesOnce(
  targetAccount: string,
  accountUser = selectedRechargePayerAccount(),
): Promise<string | null> {
  updateRechargeProgress(88, '正在刷新校园卡与目标网费余额…');
  try {
    const snapshot = await invoke<RechargeBalanceSnapshot>('get_network_recharge_balances', {
      targetAccount,
      accountUser,
    });
    renderRechargeBalances(snapshot);
    return null;
  } catch (error) {
    return String(error);
  }
}

async function prepareAndConfirmNetworkRecharge() {
  if (btnBillingRecharge.disabled) return;
  const targetAccount = billingRechargeAccount.value.trim();
  const accountUser = selectedRechargePayerAccount();
  if (!accountUser) {
    await customAlert('请选择一个已保存密码的校园卡账户。', '充值网费');
    return;
  }
  const amount = billingRechargeAmount.value.trim();
  if (!/^[A-Za-z0-9_-]{5,20}$/.test(targetAccount)) {
    await customAlert('请输入 5–20 位有效学工号。', '充值网费');
    return;
  }
  if (!/^\d+(?:\.\d{1,2})?$/.test(amount) || Number(amount) <= 0 || Number(amount) > 500) {
    await customAlert('充值金额必须大于 0、不超过 500 元，且最多保留两位小数。', '充值网费');
    return;
  }
  setVisible(billingRechargePreview, false);
  billingRechargeState.textContent = '正在通过统一认证核对校园卡和目标网费账户…';
  setRechargeBusy(true, '正在核对…');
  updateRechargeProgress(12, '正在登录统一认证并核对账户…');
  try {
    const preview = await invoke<RechargePreview>('prepare_network_recharge', {
      targetAccount,
      amount,
      accountUser,
    });
    updateRechargeProgress(42, '账户与余额核对完成，等待确认…');
    renderRechargePreview(preview);
    const confirmed = await customConfirm(
      `付款校园卡：${preview.payerAccount}\n校园卡余额：${formatBillingCurrency(preview.cardBalance)}\n目标学工号：${preview.targetAccount}\n目标网费余额：${formatBillingCurrency(preview.targetBalance)}\n充值金额：${formatBillingCurrency(preview.amount)}\n\n确认后将创建一次订单并从校园卡扣费。`,
      '确认校园卡充值',
      `从校园卡转入 ${preview.targetAccount} 网费`,
      '返回修改',
    );
    if (!confirmed) {
      await invoke('cancel_network_recharge', {
        confirmationId: preview.confirmationId,
      }).catch(() => undefined);
      billingRechargeState.textContent = '已取消充值，没有创建订单或扣费。';
      setVisible(billingRechargeProgress, false);
      return;
    }
    setRechargeBusy(true, '正在充值…');
    billingRechargeState.textContent = '正在创建一次性充值订单并确认校园卡扣费，请勿重复操作…';
    updateRechargeProgress(68, '正在创建一次性订单并提交扣费…');
    const result = await invoke<RechargeResult>('confirm_network_recharge', {
      confirmationId: preview.confirmationId,
    });
    updateRechargeProgress(84, '充值已提交，正在读取最新余额…');
    const balanceError = await refreshRechargeBalancesOnce(targetAccount, accountUser);
    billingRechargeAmount.value = '';
    resetRechargeAccountSelectionToBilling();
    billingRechargeState.textContent = balanceError
      ? `${result.message}；余额刷新失败：${balanceError}`
      : `${result.message}；校园卡与目标网费余额已刷新。`;
    finishRechargeProgress(balanceError ? '充值完成，余额暂未刷新' : '充值与余额刷新完成');
    await customAlert(billingRechargeState.textContent, '充值完成');
  } catch (error) {
    billingRechargeState.textContent = `充值未完成：${String(error)}`;
    setVisible(billingRechargeProgress, false);
    await customAlert(`充值未完成：${String(error)}`, '充值网费');
  } finally {
    setRechargeBusy(false);
  }
}

function isTrustedAlipayPaymentUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:'
      && url.hostname === 'openapi.alipay.com'
      && url.pathname === '/gateway.do'
      && url.searchParams.get('method') === 'alipay.trade.wap.pay'
      && url.searchParams.get('sign_type') === 'RSA2';
  } catch {
    return false;
  }
}

function closeAlipayPaymentModal() {
  alipayPaymentModal.classList.add('hidden');
  alipayPaymentModal.setAttribute('aria-hidden', 'true');
  const returnFocus = alipayPaymentModalReturnFocus;
  alipayPaymentModalReturnFocus = null;
  if (returnFocus?.isConnected) {
    window.setTimeout(() => returnFocus.focus(), 0);
  }
}

function updateAlipayTransferAction() {
  const payment = activeAlipayPayment;
  const available = Boolean(payment && alipayArrivalReady);
  btnBillingAlipayTransfer.hidden = !available || activeRechargeMethod !== 'alipay';
  const targetLabel = payment
    ? `从校园卡转入 ${payment.targetAccount} 网费（${formatBillingCurrency(payment.amount)}）`
    : '从校园卡转入网费';
  const mainLabel = btnBillingAlipayTransfer.querySelector('span');
  if (mainLabel) mainLabel.textContent = targetLabel;
  const modalLabel = btnAlipayPaymentComplete.querySelector('span');
  if (modalLabel) {
    modalLabel.textContent = available ? targetLabel : '确认已支付并检测到账';
  }
  if (
    activeRechargeMethod === 'alipay'
    && !btnBillingRecharge.disabled
    && payment
  ) {
    btnBillingRecharge.textContent = available
      ? '从校园卡转入目标网费账户'
      : '继续当前支付宝订单';
  }
}

function setAlipayArrivalReady(ready: boolean) {
  alipayArrivalReady = ready;
  updateAlipayTransferAction();
}

function clearActiveAlipayPayment() {
  if (alipayAutomaticCheckTimer !== null) {
    window.clearTimeout(alipayAutomaticCheckTimer);
    alipayAutomaticCheckTimer = null;
  }
  activeAlipayPayment = null;
  setAlipayArrivalReady(false);
  alipayExternalHandoffAt = 0;
  alipayAutomaticCheckCount = 0;
  alipayTransferPreparationRetryCount = 0;
  alipayReturnPromptShown = false;
  alipayCompletionBusy = false;
  btnBillingAlipayShowPayment.hidden = true;
  btnAlipayPaymentComplete.disabled = false;
  closeAlipayPaymentModal();
  alipayPaymentQrShell.classList.remove('has-error');
  alipayPaymentQrFallback.hidden = true;
  const context = alipayPaymentQr.getContext('2d');
  context?.clearRect(0, 0, alipayPaymentQr.width, alipayPaymentQr.height);
}

function rememberActiveAlipayPayment(payment: ActiveAlipayPayment) {
  activeAlipayPayment = payment;
  setAlipayArrivalReady(false);
  alipayExternalHandoffAt = Date.now();
  alipayAutomaticCheckCount = 0;
  alipayTransferPreparationRetryCount = 0;
  alipayReturnPromptShown = false;
  btnBillingAlipayShowPayment.hidden = IS_ANDROID;
  scheduleAlipayAutomaticCompletionCheck(3500);
}

function setAlipayCompletionBusy(busy: boolean) {
  alipayCompletionBusy = busy;
  btnAlipayPaymentComplete.disabled = busy;
  btnBillingAlipayTransfer.disabled = busy;
  setRechargeBusy(busy, busy ? '正在完成充值…' : undefined);
}

function scheduleAlipayAutomaticCompletionCheck(delay = 650) {
  if (!activeAlipayPayment
    || !alipayExternalHandoffAt
    || alipayCompletionBusy
    || (!alipayArrivalReady && alipayAutomaticCheckCount >= 180)
    || (alipayArrivalReady && alipayTransferPreparationRetryCount >= 5)) return;
  if (alipayAutomaticCheckTimer !== null) window.clearTimeout(alipayAutomaticCheckTimer);
  alipayAutomaticCheckTimer = window.setTimeout(async () => {
    alipayAutomaticCheckTimer = null;
    if (!activeAlipayPayment || alipayCompletionBusy) return;
    if (await isAppInBackground()) return;
    if (alipayArrivalReady) alipayTransferPreparationRetryCount += 1;
    else alipayAutomaticCheckCount += 1;
    void completeAlipayNetworkRecharge(true, alipayArrivalReady);
  }, delay);
}

async function showAlipayPaymentModal(returnFocus?: HTMLElement) {
  const payment = activeAlipayPayment;
  if (!payment || !isTrustedAlipayPaymentUrl(payment.paymentUrl)) {
    await customAlert('当前没有可用的支付宝支付入口，请重新核对充值信息。', '支付宝充值');
    return;
  }

  alipayPaymentModalReturnFocus = returnFocus
    || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  alipayPaymentPayer.textContent = payment.payerAccount;
  alipayPaymentAmount.textContent = formatBillingCurrency(payment.amount);
  alipayPaymentTarget.textContent = payment.targetAccount;
  updateAlipayTransferAction();
  alipayPaymentQrShell.classList.remove('has-error');
  alipayPaymentQrFallback.hidden = true;
  alipayPaymentModalStatus.textContent = '正在本机生成支付二维码…';
  alipayPaymentModal.classList.remove('hidden');
  alipayPaymentModal.setAttribute('aria-hidden', 'false');
  btnAlipayPaymentCloseIcon.focus();

  try {
    const QRCode = await import('qrcode');
    await QRCode.toCanvas(alipayPaymentQr, payment.paymentUrl, {
      errorCorrectionLevel: 'L',
      margin: 2,
      width: 360,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    });
    if (activeAlipayPayment !== payment) return;
    alipayPaymentModalStatus.textContent = '二维码已在本机生成；支付链接未上传到任何二维码服务。';
  } catch {
    if (activeAlipayPayment !== payment) return;
    alipayPaymentQrShell.classList.add('has-error');
    alipayPaymentQrFallback.hidden = false;
    alipayPaymentModalStatus.textContent = '二维码生成失败，仍可打开或复制本次支付链接。';
  }
}

async function copyActiveAlipayPayment() {
  const payment = activeAlipayPayment;
  if (!payment || !isTrustedAlipayPaymentUrl(payment.paymentUrl)) {
    alipayPaymentModalStatus.textContent = '当前支付链接已经失效，请重新核对充值信息。';
    return;
  }
  try {
    await writeTextToClipboard(payment.paymentUrl);
    alipayPaymentModalStatus.textContent = '支付链接已复制。请仅发送到自己的手机，并尽快完成支付。';
  } catch (error) {
    alipayPaymentModalStatus.textContent = `复制失败：${String(error)}`;
  }
}

async function openActiveAlipayPayment() {
  const payment = activeAlipayPayment;
  if (!payment || !isTrustedAlipayPaymentUrl(payment.paymentUrl)) {
    alipayPaymentModalStatus.textContent = '当前支付链接已经失效，请重新核对充值信息。';
    return false;
  }
  alipayExternalHandoffAt = Date.now();
  alipayAutomaticCheckCount = 0;
  alipayReturnPromptShown = false;
  scheduleAlipayAutomaticCompletionCheck(3500);
  try {
    const androidBridge = window.AndroidBridge;
    if (IS_ANDROID && androidBridge?.openAlipay) {
      const launched = Boolean(androidBridge.openAlipay(payment.paymentUrl));
      if (launched) {
        alipayPaymentModalStatus.textContent = '已直接打开支付宝；支付页会保留原会话，并在完成后按学校流程返回 ydapp。';
        billingRechargeState.textContent = '已直接打开支付宝；返回 App 后会自动检测到账，并继续转入目标网费账户。';
        return true;
      }
    }
    await openUrl(payment.paymentUrl);
    alipayPaymentModalStatus.textContent = IS_ANDROID
      ? '未检测到可处理该订单的支付宝，已改用系统浏览器；支付完成后页面会按学校流程返回 ydapp。'
      : '支付页面已在系统浏览器中保留原会话；完成后会按学校流程自动返回 ydapp。';
    billingRechargeState.textContent = alipayPaymentModalStatus.textContent;
    return true;
  } catch (error) {
    alipayExternalHandoffAt = 0;
    alipayPaymentModalStatus.textContent = `系统浏览器打开失败：${String(error)}。可复制支付链接后手动打开。`;
    return false;
  }
}

async function completeAlipayNetworkRecharge(
  automatic = false,
  transferApproved = false,
) {
  if (alipayCompletionBusy) return;
  if (await isAppInBackground()) return;
  if (alipayCompletionBusy) return;
  const payment = activeAlipayPayment;
  if (!payment) {
    if (!automatic) await customAlert('当前没有等待处理的支付宝订单，请重新发起充值。', '支付宝充值');
    return;
  }

  let preparedConfirmationId: string | null = null;
  let transferSubmitted = false;
  setAlipayCompletionBusy(true);
  const checkingText = automatic
    ? '正在自动检测支付宝是否已充入校园卡…'
    : '正在检测校园卡到账并核对目标网费账户…';
  billingRechargeState.textContent = checkingText;
  alipayPaymentModalStatus.textContent = checkingText;
  updateRechargeProgress(48, checkingText);

  try {
    const snapshot = await invoke<RechargeBalanceSnapshot>('get_network_recharge_balances', {
      targetAccount: payment.targetAccount,
      accountUser: payment.payerAccount,
    });
    if (activeAlipayPayment !== payment) {
      return;
    }
    if (snapshot.payerAccount !== payment.payerAccount || snapshot.targetAccount !== payment.targetAccount) {
      throw new Error('到账核对返回的校园卡或目标网费账户与当前订单不一致');
    }
    renderRechargeBalances(snapshot);

    const balanceBefore = parseBillingCents(payment.cardBalanceBefore);
    const balanceNow = parseBillingCents(snapshot.cardBalance);
    const paidAmount = parseBillingCents(payment.amount);
    const balanceComparable = [balanceBefore, balanceNow, paidAmount].every(Number.isFinite);
    const balanceIncrease = balanceNow - balanceBefore;
    const arrivalDetected = balanceComparable && balanceIncrease === paidAmount;
    const previouslyApprovedArrival = transferApproved && alipayArrivalReady;

    if (!arrivalDetected && !previouslyApprovedArrival) {
      const message = balanceComparable && balanceIncrease > 0
        ? `检测到校园卡余额变化 ${formatBillingCents(balanceIncrease)}，但与当前订单 ${formatBillingCents(paidAmount)} 不一致，已停止自动转入。`
        : balanceComparable
          ? `支付宝页面仍保留本次会话；暂未检测到到账（校园卡余额 ${formatBillingCurrency(snapshot.cardBalance)}），App 会在前台继续自动检查。`
        : '暂时无法比较校园卡余额；支付宝页面仍保留本次会话，App 会在前台继续自动检查。';
      billingRechargeState.textContent = message;
      alipayPaymentModalStatus.textContent = message;
      setVisible(billingRechargeProgress, false);
      if (automatic && IS_ANDROID && !alipayReturnPromptShown && alipayExternalHandoffAt) {
        alipayReturnPromptShown = true;
        await showAlipayPaymentModal(btnBillingRecharge);
      }
      if (!automatic) await customAlert(message, '支付宝充值');
      return;
    }

    if (!previouslyApprovedArrival) {
      alipayAutomaticCheckCount = 180;
      alipayTransferPreparationRetryCount = 0;
      setAlipayArrivalReady(true);
      const message = `检测到校园卡余额增加 ${formatBillingCents(balanceIncrease)}，与当前支付宝订单金额一致，正在自动转入 ${payment.targetAccount} 网费账户…`;
      billingRechargeState.textContent = message;
      alipayPaymentModalStatus.textContent = message;
      updateRechargeProgress(58, '支付宝已到账，正在自动转入目标网费账户…');
    }

    billingRechargeState.textContent = `正在把 ${formatBillingCurrency(payment.amount)} 从校园卡转入 ${payment.targetAccount} 网费账户…`;
    updateRechargeProgress(64, '支付宝已到账，正在准备网费转入…');
    const preview = await invoke<RechargePreview>('prepare_network_recharge', {
      targetAccount: payment.targetAccount,
      amount: payment.amount,
      accountUser: payment.payerAccount,
      recoverySourceId: payment.recoveryId,
    });
    preparedConfirmationId = preview.confirmationId;
    if (activeAlipayPayment !== payment) {
      await invoke('cancel_network_recharge', { confirmationId: preview.confirmationId }).catch(() => undefined);
      preparedConfirmationId = null;
      return;
    }
    if (preview.payerAccount !== payment.payerAccount || preview.targetAccount !== payment.targetAccount) {
      await invoke('cancel_network_recharge', { confirmationId: preview.confirmationId }).catch(() => undefined);
      preparedConfirmationId = null;
      throw new Error('网费转入核对结果与首次确认的信息不一致');
    }

    if (!alipayPaymentModal.classList.contains('hidden')) closeAlipayPaymentModal();
    billingRechargeState.textContent = '正在按首次确认的信息从校园卡转入目标网费账户，请勿重复操作…';
    updateRechargeProgress(72, '正在自动转入目标网费账户…');
    transferSubmitted = true;
    preparedConfirmationId = null;
    const result = await invoke<RechargeResult>('confirm_network_recharge', {
      confirmationId: preview.confirmationId,
    });
    updateRechargeProgress(84, '网费转入完成，正在刷新双方余额…');
    const balanceError = await refreshRechargeBalancesOnce(payment.targetAccount, payment.payerAccount);
    await invoke('finish_recharge_recovery', {
      id: payment.recoveryId,
      completed: true,
      note: '支付宝到账并已转入目标网费账户',
    }).catch(() => undefined);
    clearActiveAlipayPayment();
    billingRechargeAmount.value = '';
    resetRechargeAccountSelectionToBilling();
    billingRechargeState.textContent = balanceError
      ? `${result.message}。支付宝 → 校园卡 → 网费账户流程已完成；余额刷新失败：${balanceError}`
      : `${result.message}。支付宝 → 校园卡 → 网费账户流程已完成，最新余额已读取。`;
    finishRechargeProgress(balanceError ? '充值完成，余额暂未刷新' : '充值与余额刷新完成');
    await customAlert(billingRechargeState.textContent, '充值完成');
  } catch (error) {
    if (preparedConfirmationId) {
      await invoke('cancel_network_recharge', { confirmationId: preparedConfirmationId }).catch(() => undefined);
    }
    const detail = String(error);
    if (transferSubmitted) {
      await invoke('finish_recharge_recovery', {
        id: payment.recoveryId,
        completed: false,
        note: detail,
      }).catch(() => undefined);
      clearActiveAlipayPayment();
    }
    const retryingTransferPreparation = !transferSubmitted
      && alipayArrivalReady
      && alipayTransferPreparationRetryCount < 5;
    let message: string;
    if (transferSubmitted) {
      message = `网费转入已提交，但结果未能确认：${detail}。为避免重复扣费，App 不会自动重试；请先查询校园卡和网费记录。`;
    } else if (retryingTransferPreparation) {
      message = `支付宝已到账，但网费转入准备暂未完成：${detail}。App 会在前台自动重试（${alipayTransferPreparationRetryCount + 1}/5），不会重复创建支付宝订单。`;
    } else if (alipayArrivalReady) {
      message = `支付宝已到账，但网费转入准备连续失败：${detail}。已停止自动重试；请点击“从校园卡转入目标网费账户”再次尝试，不要重新创建支付宝订单。`;
    } else if (automatic) {
      message = `自动到账核对暂未完成：${detail}。App 会在前台继续重试。`;
    } else {
      message = `到账核对或网费转入未完成：${detail}`;
    }
    billingRechargeState.textContent = message;
    alipayPaymentModalStatus.textContent = message;
    setVisible(billingRechargeProgress, false);
    if (!automatic) await customAlert(message, '支付宝充值');
  } finally {
    setAlipayCompletionBusy(false);
    if (activeAlipayPayment) {
      if (alipayArrivalReady && alipayTransferPreparationRetryCount < 5) {
        const retryDelay = Math.min(
          30_000,
          6_000 * (2 ** alipayTransferPreparationRetryCount),
        );
        scheduleAlipayAutomaticCompletionCheck(retryDelay);
      } else if (!alipayArrivalReady && alipayAutomaticCheckCount < 180) {
        scheduleAlipayAutomaticCompletionCheck(6000);
      }
    }
  }
}

async function prepareAndOpenAlipayRecharge() {
  if (btnBillingRecharge.disabled) return;
  const targetAccount = billingRechargeAccount.value.trim();
  const amount = billingRechargeAmount.value.trim();
  const accountUser = selectedRechargePayerAccount();
  if (!accountUser) {
    await customAlert('请选择一个已保存密码的校园卡账户。', '支付宝充值');
    return;
  }
  if (!/^[A-Za-z0-9_-]{5,20}$/.test(targetAccount)) {
    await customAlert('请输入 5–20 位有效学工号。', '支付宝充值');
    return;
  }
  if (!/^\d+(?:\.\d{1,2})?$/.test(amount) || Number(amount) <= 0 || Number(amount) > 500) {
    await customAlert('充值金额必须大于 0、不超过 500 元，且最多保留两位小数。', '支付宝充值');
    return;
  }

  if (activeAlipayPayment) {
    const sameOrder = activeAlipayPayment.payerAccount === accountUser
      && activeAlipayPayment.targetAccount === targetAccount
      && Number(activeAlipayPayment.amount) === Number(amount);
    if (sameOrder && alipayArrivalReady) {
      await completeAlipayNetworkRecharge(false, true);
      return;
    }
    if (sameOrder) {
      if (IS_ANDROID) {
        const opened = await openActiveAlipayPayment();
        if (!opened) {
          btnBillingAlipayShowPayment.hidden = false;
          await showAlipayPaymentModal(btnBillingRecharge);
        }
      } else {
        await showAlipayPaymentModal(btnBillingRecharge);
      }
      return;
    }
    const replace = await customConfirm(
      `当前订单：${activeAlipayPayment.payerAccount} → ${activeAlipayPayment.targetAccount}，${formatBillingCurrency(activeAlipayPayment.amount)}\n新订单：${accountUser} → ${targetAccount}，${formatBillingCurrency(amount)}\n\n旧订单可能仍可付款。只有确认不再使用旧订单时，才创建新订单。`,
      '已有支付宝订单',
      '放弃旧订单并创建新订单',
      '继续使用旧订单',
    );
    if (!replace) {
      if (IS_ANDROID) {
        const opened = await openActiveAlipayPayment();
        if (!opened) {
          btnBillingAlipayShowPayment.hidden = false;
          await showAlipayPaymentModal(btnBillingRecharge);
        }
      } else {
        await showAlipayPaymentModal(btnBillingRecharge);
      }
      return;
    }
  }

  clearActiveAlipayPayment();
  setVisible(billingRechargePreview, false);
  billingRechargeState.textContent = '正在通过统一认证核对当前校园卡…';
  setRechargeBusy(true, '正在核对…');
  updateRechargeProgress(10, '正在登录统一认证并读取校园卡…');
  try {
    const preview = await invoke<AlipayRechargePreview>('prepare_alipay_card_recharge', {
      targetAccount,
      amount,
      accountUser,
    });
    billingRechargePayer.textContent = preview.payerAccount;
    billingRechargeCardBalance.textContent = formatBillingCurrency(preview.cardBalance);
    billingRechargeTargetStatus.textContent = '待支付宝付款';
    billingRechargeTargetBalance.textContent = '完成后刷新';
    setVisible(billingRechargePreview, true);
    billingRechargeState.textContent = `校园卡信息已核对；确认信息将在 ${preview.expiresInSeconds} 秒后失效。`;
    updateRechargeProgress(32, '校园卡已核对，等待确认创建支付订单…');
    const confirmed = await customConfirm(
      `充值校园卡账号：${preview.payerAccount}\n支付宝金额：${formatBillingCurrency(preview.amount)}\n最终网费目标：${targetAccount}\n\n下一步会创建支付宝订单并打开支付页。付款到账后，App 会显示“从校园卡转入 ${targetAccount} 网费”的独立按钮。`,
      '确认前往支付宝',
      '创建订单并打开支付宝',
      '返回修改',
    );
    if (!confirmed) {
      await invoke('cancel_alipay_card_recharge', {
        confirmationId: preview.confirmationId,
      }).catch(() => undefined);
      billingRechargeState.textContent = '已取消，没有创建支付宝订单。';
      setVisible(billingRechargeProgress, false);
      return;
    }
    setRechargeBusy(true, '正在创建订单…');
    billingRechargeState.textContent = '正在创建一次性支付宝订单，请勿重复操作…';
    updateRechargeProgress(46, '正在创建一次性支付宝订单…');
    const result = await invoke<AlipayRechargeResult>('confirm_alipay_card_recharge', {
      confirmationId: preview.confirmationId,
    });
    if (!isTrustedAlipayPaymentUrl(result.paymentUrl)) {
      billingRechargeState.textContent = '支付宝订单已经创建，但支付平台返回了不受信任的跳转地址。请勿立即重复创建订单。';
      throw new Error('支付平台返回了不受信任的跳转地址');
    }
    rememberActiveAlipayPayment({
      recoveryId: preview.confirmationId,
      paymentUrl: result.paymentUrl,
      payerAccount: result.payerAccount,
      amount: result.amount,
      targetAccount,
      cardBalanceBefore: preview.cardBalance,
    });
    billingRechargeState.textContent = `${result.message}。支付宝页支付完成后会返回 ydapp；检测到账后会显示明确的网费转入按钮。`;
    updateRechargeProgress(55, '支付订单已创建，等待支付宝付款…');
    if (IS_ANDROID) {
      const opened = await openActiveAlipayPayment();
      if (!opened) {
        btnBillingAlipayShowPayment.hidden = false;
        await showAlipayPaymentModal(btnBillingRecharge);
      }
    } else {
      await showAlipayPaymentModal(btnBillingRecharge);
    }
  } catch (error) {
    if (!billingRechargeState.textContent.includes('订单已经创建')) {
      billingRechargeState.textContent = `支付宝充值未开始：${String(error)}`;
    }
    setVisible(billingRechargeProgress, false);
    await customAlert(billingRechargeState.textContent, '支付宝充值');
  } finally {
    setRechargeBusy(false);
  }
}

async function activeWechatPaymentRelayUrl(): Promise<{ session: WechatRelaySession, legacy: boolean } | null> {
  const payment = activeWechatPayment;
  if (!payment) return null;
  if (activeWechatRelaySession) return { session: activeWechatRelaySession, legacy: false };
  if (!activeWechatRelaySessionPromise) {
    activeWechatRelaySessionPromise = createWechatPaymentRelaySession(payment.launchUrl);
  }
  try {
    const session = await activeWechatRelaySessionPromise;
    if (activeWechatPayment !== payment) return null;
    activeWechatRelaySession = session;
    return { session, legacy: false };
  } catch (error) {
    const legacyUrl = buildWechatPaymentRelayUrl(payment.launchUrl);
    if (!legacyUrl) return null;
    log('计费', `短期微信接力会话不可用，已降级为仅限外部浏览器的 Fragment 接力：${String(error)}`, 'error');
    return { session: { url: legacyUrl, expiresIn: 300 }, legacy: true };
  } finally {
    activeWechatRelaySessionPromise = null;
  }
}

function closeWechatPaymentModal() {
  wechatPaymentModal.classList.add('hidden');
  wechatPaymentModal.setAttribute('aria-hidden', 'true');
  const returnFocus = wechatPaymentModalReturnFocus;
  wechatPaymentModalReturnFocus = null;
  if (returnFocus?.isConnected) {
    window.setTimeout(() => returnFocus.focus(), 0);
  }
}

async function showWechatPaymentModal(returnFocus?: HTMLElement) {
  const payment = activeWechatPayment;
  if (!payment) {
    await customAlert('当前没有可用的微信支付入口，请重新核对充值信息。', '微信充值');
    return;
  }
  wechatPaymentModalReturnFocus = returnFocus
    || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  wechatPaymentPayer.textContent = payment.payerAccount;
  wechatPaymentAmount.textContent = formatBillingCurrency(payment.amount);
  wechatPaymentTarget.textContent = payment.targetAccount;
  wechatPaymentQrShell.classList.remove('has-error');
  wechatPaymentQrFallback.hidden = true;
  wechatPaymentModalStatus.textContent = '正在本机生成微信支付接力二维码…';
  wechatPaymentModal.classList.remove('hidden');
  wechatPaymentModal.setAttribute('aria-hidden', 'false');
  btnWechatPaymentCloseIcon.focus();
  if (!wechatExternalHandoffAt) {
    wechatExternalHandoffAt = Date.now();
    wechatAutomaticCheckCount = 0;
  }
  scheduleWechatAutomaticCompletionCheck();
  try {
    const relay = await activeWechatPaymentRelayUrl();
    if (!relay || activeWechatPayment !== payment) throw new Error('支付入口已经变化');
    const QRCode = await import('qrcode');
    await QRCode.toCanvas(wechatPaymentQr, relay.session.url, {
      errorCorrectionLevel: 'L',
      margin: 2,
      width: 360,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    });
    if (activeWechatPayment !== payment) return;
    wechatPaymentModalStatus.textContent = relay.legacy
      ? '短期接力服务暂不可用。当前二维码需直接在微信外部浏览器扫描；若先在微信内打开再选择浏览器，支付参数可能丢失。'
      : `已生成 ${relay.session.expiresIn} 秒有效的短期接力二维码；从微信切换到外部浏览器时仍可继续支付。`;
  } catch {
    if (activeWechatPayment !== payment) return;
    wechatPaymentQrShell.classList.add('has-error');
    wechatPaymentQrFallback.hidden = false;
    wechatPaymentModalStatus.textContent = '二维码生成失败，仍可复制接力链接或继续支付。';
  }
}

async function copyActiveWechatPaymentRelay() {
  const relay = await activeWechatPaymentRelayUrl();
  if (!relay) {
    wechatPaymentModalStatus.textContent = '当前支付入口已经失效，请重新核对充值信息。';
    return;
  }
  try {
    await writeTextToClipboard(relay.session.url);
    wechatPaymentModalStatus.textContent = relay.legacy
      ? '兼容接力链接已复制；请直接在微信外部浏览器打开，不要先经过微信内置浏览器。'
      : `短期支付接力链接已复制，将在约 ${relay.session.expiresIn} 秒后失效。`;
  } catch (error) {
    wechatPaymentModalStatus.textContent = `复制失败：${String(error)}`;
  }
}

function clearActiveWechatPayment() {
  if (wechatAutomaticCheckTimer !== null) {
    window.clearTimeout(wechatAutomaticCheckTimer);
    wechatAutomaticCheckTimer = null;
  }
  activeWechatPayment = null;
  activeWechatRelaySession = null;
  activeWechatRelaySessionPromise = null;
  wechatExternalHandoffAt = 0;
  wechatLastAutomaticCheckAt = 0;
  wechatAutomaticCheckCount = 0;
  wechatCompletionBusy = false;
  wechatReturnPromptShown = false;
  btnBillingWechatContinue.hidden = true;
  btnBillingWechatContinue.disabled = false;
  btnBillingWechatShowPayment.hidden = true;
  btnBillingWechatShowPayment.disabled = false;
  btnWechatPaymentOpen.disabled = false;
  btnWechatPaymentComplete.disabled = false;
  closeWechatPaymentModal();
  wechatPaymentQrShell.classList.remove('has-error');
  wechatPaymentQrFallback.hidden = true;
  const context = wechatPaymentQr.getContext('2d');
  context?.clearRect(0, 0, wechatPaymentQr.width, wechatPaymentQr.height);
}

function rememberActiveWechatPayment(payment: ActiveWechatPayment) {
  activeWechatPayment = payment;
  activeWechatRelaySession = null;
  activeWechatRelaySessionPromise = null;
  wechatExternalHandoffAt = 0;
  wechatLastAutomaticCheckAt = 0;
  wechatAutomaticCheckCount = 0;
  wechatReturnPromptShown = false;
  btnBillingWechatContinue.hidden = activeRechargeMethod !== 'wechat';
  btnBillingWechatShowPayment.hidden = activeRechargeMethod !== 'wechat';
}

function setWechatCompletionBusy(busy: boolean) {
  wechatCompletionBusy = busy;
  btnBillingWechatContinue.disabled = busy;
  btnWechatPaymentOpen.disabled = busy;
  btnWechatPaymentComplete.disabled = busy;
  setRechargeBusy(busy, busy ? '正在确认微信支付…' : undefined);
}

function scheduleWechatAutomaticCompletionCheck() {
  if (!activeWechatPayment
    || !wechatExternalHandoffAt
    || wechatCompletionBusy
    || document.hidden
    || wechatAutomaticCheckCount >= 20) return;
  const now = Date.now();
  const delay = Math.max(
    650,
    850 - (now - wechatExternalHandoffAt),
    2250 - (now - wechatLastAutomaticCheckAt),
  );
  if (wechatAutomaticCheckTimer !== null) window.clearTimeout(wechatAutomaticCheckTimer);
  wechatAutomaticCheckTimer = window.setTimeout(() => {
    wechatAutomaticCheckTimer = null;
    if (!activeWechatPayment || wechatCompletionBusy || document.hidden) return;
    wechatLastAutomaticCheckAt = Date.now();
    wechatAutomaticCheckCount += 1;
    void completeWechatNetworkRecharge(true);
  }, delay);
}

async function openActiveWechatPayment() {
  const payment = activeWechatPayment;
  if (!payment || !isTrustedWechatLaunchUrl(payment.launchUrl)) {
    await customAlert('当前没有可用的微信支付入口，请重新核对充值信息。', '微信充值');
    return false;
  }
  wechatExternalHandoffAt = Date.now();
  wechatLastAutomaticCheckAt = 0;
  wechatAutomaticCheckCount = 0;
  wechatReturnPromptShown = false;
  try {
    // Rust has already visited Tenpay with the order-creation session and a
    // regular UA. Only the validated weixin:// launch address reaches JS.
    const androidBridge = window.AndroidBridge;
    if (IS_ANDROID && androidBridge?.openWechat) {
      if (!androidBridge.openWechat(payment.launchUrl)) {
        throw new Error('未检测到可处理该订单的微信客户端');
      }
    } else {
      const relay = await activeWechatPaymentRelayUrl();
      if (!relay) throw new Error('微信支付接力地址无效');
      await openUrl(relay.session.url);
    }
    billingRechargeState.textContent = IS_ANDROID
      ? '已直接唤起微信支付；支付完成后返回 App，将自动确认订单并转入网费。'
      : '已在浏览器打开微信支付接力页；也可使用二维码在手机继续支付。';
    wechatPaymentModalStatus.textContent = billingRechargeState.textContent;
    updateRechargeProgress(55, '等待微信支付完成…');
    return true;
  } catch (error) {
    wechatExternalHandoffAt = 0;
    billingRechargeState.textContent = `微信支付页打开失败：${String(error)}`;
    return false;
  }
}

async function completeWechatNetworkRecharge(automatic = false) {
  if (wechatCompletionBusy) return;
  const payment = activeWechatPayment;
  if (!payment) {
    if (!automatic) await customAlert('当前没有等待处理的微信订单，请重新发起充值。', '微信充值');
    return;
  }

  let preparedConfirmationId: string | null = null;
  let transferSubmitted = false;
  setWechatCompletionBusy(true);
  billingRechargeState.textContent = '正在向学校支付平台确认微信订单状态…';
  updateRechargeProgress(58, '正在确认微信支付状态…');
  try {
    const status = await invoke<WechatPaymentStatus>('check_wechat_card_recharge', {
      paymentId: payment.paymentId,
    });
    if (activeWechatPayment !== payment) return;
    if (status.status !== 'paid') {
      billingRechargeState.textContent = automatic
        ? '学校支付平台暂未确认微信付款，App 将在前台继续检查。'
        : '暂未确认微信付款；若已完成支付，请稍候几秒再检查。';
      wechatPaymentModalStatus.textContent = billingRechargeState.textContent;
      updateRechargeProgress(55, '等待微信支付完成…');
      if (automatic && IS_ANDROID && !wechatReturnPromptShown && wechatExternalHandoffAt) {
        wechatReturnPromptShown = true;
        await showWechatPaymentModal(btnBillingRecharge);
      }
      if (automatic && wechatAutomaticCheckCount < 20) {
        wechatAutomaticCheckTimer = window.setTimeout(() => {
          wechatAutomaticCheckTimer = null;
          if (!activeWechatPayment || wechatCompletionBusy || document.hidden) return;
          wechatLastAutomaticCheckAt = Date.now();
          wechatAutomaticCheckCount += 1;
          void completeWechatNetworkRecharge(true);
        }, 2400);
      }
      return;
    }

    billingRechargeState.textContent = `${status.message}，正在核对目标网费账户并准备自动转入…`;
    updateRechargeProgress(68, '微信已支付，正在准备网费转入…');
    const preview = await invoke<RechargePreview>('prepare_network_recharge', {
      targetAccount: payment.targetAccount,
      amount: payment.amount,
      accountUser: payment.payerAccount,
      recoverySourceId: payment.paymentId,
    });
    preparedConfirmationId = preview.confirmationId;
    if (activeWechatPayment !== payment) {
      await invoke('cancel_network_recharge', { confirmationId: preview.confirmationId }).catch(() => undefined);
      preparedConfirmationId = null;
      return;
    }
    if (preview.payerAccount !== payment.payerAccount || preview.targetAccount !== payment.targetAccount) {
      await invoke('cancel_network_recharge', { confirmationId: preview.confirmationId }).catch(() => undefined);
      preparedConfirmationId = null;
      throw new Error('到账核对返回的校园卡或目标网费账户与当前微信订单不一致');
    }

    renderRechargePreview(preview);
    billingRechargeState.textContent = '微信支付已确认，正在按首次确认的信息从校园卡转入目标网费账户，请勿重复操作…';
    updateRechargeProgress(76, '正在从校园卡转入目标网费账户…');
    transferSubmitted = true;
    preparedConfirmationId = null;
    const result = await invoke<RechargeResult>('confirm_network_recharge', {
      confirmationId: preview.confirmationId,
    });
    updateRechargeProgress(88, '网费转入完成，正在刷新双方余额…');
    const balanceError = await refreshRechargeBalancesOnce(payment.targetAccount, payment.payerAccount);
    await invoke('cancel_wechat_card_recharge', {
      confirmationId: null,
      paymentId: payment.paymentId,
    }).catch(() => undefined);
    clearActiveWechatPayment();
    billingRechargeAmount.value = '';
    resetRechargeAccountSelectionToBilling();
    billingRechargeState.textContent = balanceError
      ? `${result.message}。微信 → 校园卡 → 网费账户流程已完成；余额刷新失败：${balanceError}`
      : `${result.message}。微信 → 校园卡 → 网费账户流程已完成，最新余额已读取。`;
    finishRechargeProgress(balanceError ? '充值完成，余额暂未刷新' : '充值与余额刷新完成');
    await customAlert(billingRechargeState.textContent, '微信充值完成');
  } catch (error) {
    if (preparedConfirmationId) {
      await invoke('cancel_network_recharge', { confirmationId: preparedConfirmationId }).catch(() => undefined);
    }
    const detail = String(error);
    const uncertain = transferSubmitted
      && /结果未知|订单已经创建|不要立即重复|未能确认/.test(detail);
    if (uncertain) clearActiveWechatPayment();
    const message = automatic
      ? `微信支付后的自动处理暂未完成：${detail}。可稍后点击“确认已支付并转入网费”重试。`
      : `微信支付确认或网费转入未完成：${detail}`;
    billingRechargeState.textContent = message;
    wechatPaymentModalStatus.textContent = message;
    setVisible(billingRechargeProgress, false);
    if (!automatic) await customAlert(message, '微信充值');
  } finally {
    setWechatCompletionBusy(false);
  }
}

async function prepareAndOpenWechatRecharge() {
  if (btnBillingRecharge.disabled) return;
  const targetAccount = billingRechargeAccount.value.trim();
  const amount = billingRechargeAmount.value.trim();
  const accountUser = selectedRechargePayerAccount();
  if (!accountUser) {
    await customAlert('请选择一个已保存密码的校园卡账户。', '微信充值');
    return;
  }
  if (!/^[A-Za-z0-9_-]{5,20}$/.test(targetAccount)) {
    await customAlert('请输入 5–20 位有效学工号。', '微信充值');
    return;
  }
  if (!/^\d+(?:\.\d{1,2})?$/.test(amount) || Number(amount) <= 0 || Number(amount) > 500) {
    await customAlert('充值金额必须大于 0、不超过 500 元，且最多保留两位小数。', '微信充值');
    return;
  }

  if (activeWechatPayment) {
    const sameOrder = activeWechatPayment.payerAccount === accountUser
      && activeWechatPayment.targetAccount === targetAccount
      && Number(activeWechatPayment.amount) === Number(amount);
    const replace = await customConfirm(
      sameOrder
        ? '当前仍保留着相同金额和目标的微信支付入口。只有确认原入口已经失效或不再支付时，才创建新订单。'
        : '当前仍保留着另一个微信支付入口。旧订单可能仍可付款，只有确认不再使用时才创建新订单。',
      '替换现有微信订单',
      '放弃旧订单并创建新订单',
      '继续使用旧订单',
    );
    if (!replace) {
      if (IS_ANDROID) await openActiveWechatPayment();
      else await showWechatPaymentModal(btnBillingRecharge);
      return;
    }
    await invoke('cancel_wechat_card_recharge', {
      confirmationId: null,
      paymentId: activeWechatPayment.paymentId,
    }).catch(() => undefined);
    clearActiveWechatPayment();
  }

  setVisible(billingRechargePreview, false);
  billingRechargeState.textContent = '正在核对当前校园卡与目标网费账户…';
  setRechargeBusy(true, '正在核对…');
  updateRechargeProgress(10, '正在复用移动门户登录状态并核对账户…');
  let wechatOrderCreated = false;
  try {
    const preview = await invoke<WechatRechargePreview>('prepare_wechat_card_recharge', {
      targetAccount,
      amount,
      accountUser,
    });
    billingRechargePayer.textContent = preview.payerAccount;
    billingRechargeCardBalance.textContent = formatBillingCurrency(preview.cardBalance);
    billingRechargeTargetStatus.textContent = preview.targetStatus;
    billingRechargeTargetBalance.textContent = formatBillingCurrency(preview.targetBalance);
    setVisible(billingRechargePreview, true);
    updateRechargeProgress(34, '校园卡与目标网费账户已核对，等待确认…');
    const confirmed = await customConfirm(
      `充值校园卡账号：${preview.payerAccount}\n当前校园卡余额：${formatBillingCurrency(preview.cardBalance)}\n微信支付金额：${formatBillingCurrency(preview.amount)}\n最终网费目标：${preview.targetAccount}\n目标当前余额：${formatBillingCurrency(preview.targetBalance)}\n\n确认后后端将保持当前支付会话进入 Tenpay；${IS_ANDROID ? '取得受信任地址后直接唤起微信' : '桌面端将生成 red.bjutdown.work 安全接力二维码'}。支付成功后会自动把同一金额从校园卡转入上述网费账户。`,
      '确认前往微信支付',
      IS_ANDROID ? '创建订单并打开微信' : '创建订单并显示二维码',
      '返回修改',
    );
    if (!confirmed) {
      await invoke('cancel_wechat_card_recharge', {
        confirmationId: preview.confirmationId,
        paymentId: null,
      }).catch(() => undefined);
      billingRechargeState.textContent = '已取消，没有创建微信支付订单。';
      setVisible(billingRechargeProgress, false);
      return;
    }
    setRechargeBusy(true, '正在创建订单…');
    billingRechargeState.textContent = '正在创建一次性微信支付订单，请勿重复操作…';
    updateRechargeProgress(46, '正在创建一次性微信支付订单…');
    const result = await invoke<WechatRechargeResult>('confirm_wechat_card_recharge', {
      confirmationId: preview.confirmationId,
    });
    wechatOrderCreated = true;
    if (!isTrustedWechatLaunchUrl(result.launchUrl)
      || result.payerAccount !== preview.payerAccount
      || result.targetAccount !== preview.targetAccount) {
      throw new Error('学校支付平台返回的微信订单信息未通过安全校验');
    }
    rememberActiveWechatPayment({
      paymentId: result.paymentId,
      launchUrl: result.launchUrl,
      payerAccount: result.payerAccount,
      amount: result.amount,
      targetAccount: result.targetAccount,
      cardBalanceBefore: preview.cardBalance,
    });
    billingRechargeState.textContent = `${result.message}。支付后返回 App，将自动确认并转入网费。`;
    updateRechargeProgress(55, '支付订单已创建，等待微信付款…');
    if (IS_ANDROID) {
      if (!await openActiveWechatPayment()) {
        await showWechatPaymentModal(btnBillingRecharge);
      }
    } else {
      await showWechatPaymentModal(btnBillingRecharge);
    }
  } catch (error) {
    const message = String(error);
    const orderMayExist = wechatOrderCreated || message.includes('订单');
    billingRechargeState.textContent = orderMayExist
      ? `微信订单可能已经创建，但支付入口未能安全打开：${message}。请先刷新充值恢复状态，不要立即重复创建订单。`
      : `微信充值未开始：${message}`;
    setVisible(billingRechargeProgress, false);
    await customAlert(billingRechargeState.textContent, '微信充值');
  } finally {
    setRechargeBusy(false);
  }
}

async function performConfirmedBillingAction(
  request: BillingActionRequest,
  title: string,
  confirmation: string,
  button: HTMLButtonElement,
) {
  const generation = billingViewGeneration;
  if (!await customConfirm(confirmation, title) || generation !== billingViewGeneration) {
    request.oldPassword = undefined;
    request.newPassword = undefined;
    clearBillingSecretInputs();
    return;
  }
  if (getBillingSource() === 'router') {
    const bridge = getRouterBillingBridge();
    if (!bridge) {
      await customAlert('路由器计费连接不可用，请重新连接。', title);
      return;
    }
    const original = button.textContent;
    const wasDisabled = button.disabled;
    button.disabled = true;
    button.textContent = '处理中…';
    try {
      const result = await bridge.performAction(request);
      if (generation !== billingViewGeneration) return;
      clearBillingSecretInputs();
      await refreshBillingCenterData();
      await customAlert(result.message, '操作完成');
    } catch (error) {
      clearBillingSecretInputs();
      await customAlert(`操作失败：${String(error)}`, title);
    } finally {
      request.oldPassword = undefined;
      request.newPassword = undefined;
      request.questions = undefined;
      clearBillingSecretInputs();
      button.textContent = original;
      if (!billingCenterData) button.disabled = wasDisabled;
    }
    return;
  }
  const requestedAccount = billingRequestAccount();
  if (request.action !== 'changePassword' && !await ensureBillingRequestForeground()) return;
  const original = button.textContent;
  const wasDisabled = button.disabled;
  button.disabled = true;
  button.textContent = '处理中…';
  try {
    const result = await invoke<BillingActionResult>('perform_billing_action', {
      request,
      ...requestedAccount,
    });
    clearBillingSecretInputs();
    if (result.passwordChanged) {
      await loadConfigFromRust();
      renderAccounts();
    } else {
      await refreshBillingCenterData();
    }
    await customAlert(result.message, '操作完成');
  } catch (error) {
    clearBillingSecretInputs();
    await customAlert(`操作失败：${String(error)}`, title);
  } finally {
    request.oldPassword = undefined;
    request.newPassword = undefined;
    request.questions = undefined;
    clearBillingSecretInputs();
    button.textContent = original;
    if (billingCenterData) {
      renderBillingService(billingCenterData);
      renderBillingDevices(billingCenterData);
      renderBillingSecurity(billingCenterData);
    } else {
      button.disabled = wasDisabled;
    }
  }
}

function normalizeBillingMac(value: string): string {
  return value.replace(/[^0-9a-f]/gi, '').toUpperCase();
}

function billingQuestionAnswers(): BillingQuestionAnswer[] | null {
  const values = billingQuestionSelects.map(select => select.value);
  const answers = [1, 2, 3].map(index =>
    (document.getElementById(`billing-answer-${index}`) as HTMLInputElement).value.trim(),
  );
  if (values.some(value => !value) || new Set(values).size !== 3) {
    void customAlert('请选择三个互不重复的密码保护问题。');
    return null;
  }
  if (answers.some(answer => answer.length < 1 || answer.length > 16)) {
    void customAlert('每个密码保护答案必须为 1–16 个字符。');
    return null;
  }
  return values.map((questionId, index) => ({ questionId, answer: answers[index] }));
}

function renderBillingCenter(info: UserInfo | null) {
  billingCenterAccount.textContent = info?.account || selectedBillingAccountUser() || '--';
  billingCenterBalance.textContent = info?.balance || '--';
  billingCenterFlow.textContent = info?.flow || '--';
  billingCenterStatus.textContent = info?.status || '--';
  billingCenterStatus.className = info?.status === '正常' ? 'success' : info?.status ? 'error' : '';

  const messages = [
    info?.billingError,
    ...(info?.billingWarnings || []),
    ...(billingCenterData?.warnings || []),
  ].filter(Boolean) as string[];
  billingCenterMessage.textContent = messages.join('\n');
  syncBillingCenterMessageVisibility();

  const mauthKnown = info?.source === 'billing' && typeof info.mauthEnabled === 'boolean';
  billingMauthBadge.className = `billing-state-badge ${mauthKnown ? (info!.mauthEnabled ? 'success' : 'warning') : 'neutral'}`;
  billingMauthBadge.textContent = mauthKnown ? (info!.mauthEnabled ? '已开启' : '已关闭') : '未知';
  btnToggleBillingMauth.disabled = !mauthKnown;
  btnToggleBillingMauth.textContent = mauthKnown ? (info!.mauthEnabled ? '关闭无感认证' : '开启无感认证') : '状态未知';

  renderBillingOnlineSessions(info?.source === 'billing' ? (info.onlineSessions || []) : []);
  renderBillingHistory(info?.source === 'billing' ? (info.loginHistory || []) : []);
  renderIcons(document.getElementById('billing-center')!);
}

async function disconnectBillingSession(button: HTMLButtonElement) {
  const generation = billingViewGeneration;
  const sessionId = button.dataset.sessionId;
  const ip = button.dataset.ip;
  const mac = button.dataset.mac;
  if (!sessionId || !ip || mac === undefined) {
    await customAlert('在线会话信息不完整，请刷新后重试。');
    return;
  }
  const tip = billingCenterData?.overview.offlineTip
    || '注销会话会中断对应设备的校园网连接；无感认证设备可能还需要解绑 MAC。';
  const confirmed = await customConfirm(`${tip}\n\n设备 IP：${ip}\n设备 MAC：${mac || '--'}`, '确认注销在线会话');
  if (!confirmed || generation !== billingViewGeneration) return;
  if (getBillingSource() === 'router') {
    const bridge = getRouterBillingBridge();
    if (!bridge) {
      await customAlert('路由器计费连接不可用，请重新连接。');
      return;
    }
    button.disabled = true;
    const originalText = button.textContent;
    button.textContent = '注销中…';
    try {
      const message = await bridge.disconnectSession(sessionId, ip, mac);
      await refreshBillingCenterData();
      await customAlert(message, '操作完成');
    } catch (error) {
      await customAlert(`注销失败：${String(error)}`);
    } finally {
      button.disabled = false;
      button.textContent = originalText;
    }
    return;
  }
  if (!await ensureBillingRequestForeground()) return;
  button.disabled = true;
  const originalText = button.textContent;
  button.textContent = '注销中…';
  try {
    const message = await invoke<string>('disconnect_billing_session', {
      sessionId,
      ip,
      mac,
      ...billingRequestAccount(),
    });
    await refreshBillingCenterData();
    await customAlert(message, '操作完成');
  } catch (error) {
    await customAlert(`注销失败：${String(error)}`);
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
}

async function toggleBillingMauth() {
  const generation = billingViewGeneration;
  const current = billingCenterData?.overview.mauthEnabled;
  if (typeof current !== 'boolean') {
    await customAlert('无感认证状态尚未读取，请刷新后重试。');
    return;
  }
  const enabled = !current;
  const text = enabled
    ? '确认开启无感认证吗？计费系统将按已绑定设备识别校园网会话。'
    : '关闭无感认证可能导致当前设备下线，确认继续吗？';
  if (!await customConfirm(text, enabled ? '开启无感认证' : '关闭无感认证')) return;
  if (generation !== billingViewGeneration) return;
  if (getBillingSource() === 'router') {
    const bridge = getRouterBillingBridge();
    if (!bridge) {
      await customAlert('路由器计费连接不可用，请重新连接。');
      return;
    }
    btnToggleBillingMauth.disabled = true;
    try {
      const message = await bridge.setMauth(enabled);
      await refreshBillingCenterData();
      await customAlert(message, '操作完成');
    } catch (error) {
      await customAlert(`修改失败：${String(error)}`);
    } finally {
      btnToggleBillingMauth.disabled = typeof billingCenterData?.overview.mauthEnabled !== 'boolean';
    }
    return;
  }
  if (!await ensureBillingRequestForeground()) return;
  btnToggleBillingMauth.disabled = true;
  try {
    const message = await invoke<string>('set_billing_mauth', {
      enabled,
      ...billingRequestAccount(),
    });
    await refreshBillingCenterData();
    await customAlert(message, '操作完成');
  } catch (error) {
    await customAlert(`修改失败：${String(error)}`);
  } finally {
    btnToggleBillingMauth.disabled = typeof billingCenterData?.overview.mauthEnabled !== 'boolean';
  }
}

const TRAFFIC_OUTER_CIRCUMFERENCE = 2 * Math.PI * 41;
const TRAFFIC_INNER_CIRCUMFERENCE = 2 * Math.PI * 30.5;

function setSvgRingProgress(circle: SVGCircleElement | null, circumference: number, progress: number) {
  if (!circle) return;
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const dashOffset = circumference * (1 - clamped);
  circle.style.strokeDasharray = circumference.toFixed(2);
  circle.style.strokeDashoffset = dashOffset.toFixed(2);
}

function syncPortalUserInfoFromBilling(account: string | null | undefined, patch: Partial<UserInfo>) {
  if (!account || !portalUserInfoCache || portalUserInfoCache.account !== account) return;
  portalUserInfoCache = {
    ...portalUserInfoCache,
    ...patch,
  };
  if (typeof patch.balance === 'string' && patch.balance) {
    infoBalance.textContent = patch.balance;
  }
  renderDashboardTrafficCards();
  updateTopUpPackageAction();
}

function renderDashboardTrafficCards() {
  const source = portalUserInfoCache;
  const billingMatch = source?.account && billingCenterData?.account === source.account
    ? billingCenterData
    : null;
  const gauge = computeTrafficGaugeState({
    usedFlow: source?.usedFlow ?? billingMatch?.overview.usedFlow ?? null,
    remainingFlow: source?.flowPending ? null : (source?.flow ?? billingMatch?.overview.remainingFlow ?? null),
    balance: source?.balance ?? billingMatch?.overview.balance ?? null,
    consumeLimit: source?.consumeLimit ?? billingMatch?.service.consumeLimit ?? billingMatch?.overview.consumeLimit ?? null,
    currentCycleSpend: source?.currentCycleSpend ?? billingMatch?.service.currentCycleSpend ?? billingMatch?.overview.currentCycleSpend ?? null,
    packageName: source?.package ?? billingMatch?.service.currentPackage ?? billingMatch?.overview.package ?? null,
    packageDetail: source?.packageDetail ?? billingMatch?.service.packageDetail ?? billingMatch?.overview.packageDetail ?? null,
  });

  if (!source) {
    infoFlowLabel.textContent = '套内剩余流量';
    infoFlow.textContent = infoFlow.textContent && infoFlow.textContent !== '--' ? infoFlow.textContent : '--';
    infoFlowSub.textContent = '登录后查看';
    infoFlowCard.setAttribute('aria-pressed', 'false');
    infoFlowCard.classList.remove('is-total-mode');
  } else if (source.flowPending && !gauge.hasUsedData) {
    infoFlowLabel.textContent = '套内剩余流量';
    infoFlow.textContent = source.flow || '读取中…';
    infoFlowSub.textContent = '正在同步套餐明细';
    infoFlowCard.setAttribute('aria-pressed', 'false');
    infoFlowCard.classList.remove('is-total-mode');
  } else {
    const mode: FlowCardDisplayMode = flowCardModeOverride ?? gauge.defaultFlowCardMode;
    const isTotalMode = mode === 'total';
    infoFlowLabel.textContent = isTotalMode ? '总剩余流量' : '套内剩余流量';
    infoFlow.textContent = isTotalMode ? gauge.totalFlowText : gauge.planFlowText;
    infoFlowSub.textContent = gauge.innerUnlimited
      ? '不限量套餐'
      : isTotalMode
        ? (gauge.planExhausted ? '已自动切换 · 点击查套内' : '点击切换套内剩余')
        : '点击切换总剩余';
    infoFlowCard.setAttribute('aria-pressed', String(isTotalMode));
    infoFlowCard.classList.toggle('is-total-mode', isTotalMode);
  }

  setSvgRingProgress(trafficGaugeInnerArc, TRAFFIC_INNER_CIRCUMFERENCE, gauge.innerProgress);
  setSvgRingProgress(trafficGaugeOuterArc, TRAFFIC_OUTER_CIRCUMFERENCE, gauge.outerProgress);
  if (trafficGaugeCenterValue) trafficGaugeCenterValue.textContent = gauge.centerValueText;
  if (trafficGaugeCenterLabel) trafficGaugeCenterLabel.textContent = gauge.centerLabelText;
  if (trafficGaugePlanMeta) trafficGaugePlanMeta.textContent = gauge.innerLegendText;
  if (trafficGaugeBalanceMeta) trafficGaugeBalanceMeta.textContent = gauge.outerLegendText;
  if (trafficGaugePackageBadge) {
    const hasPkg = Boolean(source && gauge.packageLabel);
    trafficGaugePackageBadge.hidden = !hasPkg;
    trafficGaugePackageBadge.textContent = hasPkg ? gauge.packageLabel : '';
  }
  if (trafficGaugeCard) {
    trafficGaugeCard.classList.toggle('is-inner-unlimited', gauge.innerUnlimited);
    trafficGaugeCard.classList.toggle('is-outer-unlimited', gauge.outerUnlimited);
    trafficGaugeCard.classList.toggle('is-outer-capped', gauge.outerCapped);
    trafficGaugeCard.classList.toggle('is-plan-exhausted', gauge.planExhausted);
  }
}

async function fetchDashboardBillingSnapshotWithFallback(): Promise<{
  mode: 'snapshot';
  snapshot: BillingOverview | null;
} | {
  mode: 'flow-only';
  flow: string | null;
}> {
  try {
    const snapshot = await invoke<BillingOverview | null>('get_dashboard_billing_snapshot');
    if (snapshot !== undefined) {
      return { mode: 'snapshot', snapshot };
    }
  } catch (error) {
    const text = String(error);
    if (!/unknown command|unhandled|not implemented|command .+ not found/i.test(text)) {
      throw error;
    }
  }
  const flow = await invoke<string | null>('get_remaining_flow');
  return { mode: 'flow-only', flow };
}

async function updateUserInfo(force = false) {
  userInfoRefreshForce ||= force;
  if (userInfoLoading) {
    userInfoRefreshPending = true;
    return;
  }
  userInfoLoading = true;
  if (await isAppInBackground()) {
    userInfoRefreshPending = true;
    userInfoLoading = false;
    return;
  }
  const effectiveForce = userInfoRefreshForce;
  userInfoRefreshForce = false;
  userInfoRefreshPending = false;
  const requestId = ++userInfoRequestId;
  try {
    const info: UserInfo | null = await invoke('get_user_info', {
      localIp: lastKnownIp || null,
      force: effectiveForce,
    });
    if (requestId !== userInfoRequestId) return;
    if (info) {
      if (info.source === 'portal' && discovery.observeAccount(info.account)) clearDiscoveredAccount();
      if (portalUserInfoCache?.account !== info.account) {
        flowCardModeOverride = null;
      }
      portalUserInfoCache = info.source === 'portal' ? info : portalUserInfoCache;
      infoAccount.textContent = info.account || '--';
      infoBalance.textContent = info.balance || '--';
      infoAccountLabel.textContent = '当前登录账号';
      renderDashboardTrafficCards();
      if (info.flowPending) {
        void updateRemainingFlow(requestId, info.account);
      }
    } else if (!portalUserInfoCache) {
      flowCardModeOverride = null;
      infoAccount.textContent = '--';
      infoBalance.textContent = '--';
      infoFlow.textContent = '--';
      infoAccountLabel.textContent = '当前登录账号';
      renderDashboardTrafficCards();
    } else {
      infoAccountLabel.textContent = '上次读取账号';
      renderDashboardTrafficCards();
    }
    syncDashboardAccountActions();
    updateTopUpPackageAction();
  } catch (error) {
    if (requestId !== userInfoRequestId) return;
    console.error('Failed to refresh portal user information:', error);
    if (portalUserInfoCache) {
      infoAccountLabel.textContent = '上次读取账号';
      renderDashboardTrafficCards();
    } else {
      infoAccount.textContent = '--';
      infoBalance.textContent = '--';
      infoFlow.textContent = '--';
      infoAccountLabel.textContent = '当前登录账号';
      renderDashboardTrafficCards();
    }
    syncDashboardAccountActions();
    updateTopUpPackageAction();
  } finally {
    userInfoLoading = false;
    if (userInfoRefreshPending) {
      const pendingForce = userInfoRefreshForce;
      window.setTimeout(() => void updateUserInfo(pendingForce), 0);
    } else if (requestId === userInfoRequestId) {
      scheduleCurrentCampusAccountDiscovery();
    }
  }
}

async function updateRemainingFlow(requestId: number, account: string) {
  try {
    const fetched = await fetchDashboardBillingSnapshotWithFallback();
    if (requestId !== userInfoRequestId || portalUserInfoCache?.account !== account) return;
    if (fetched.mode === 'snapshot') {
      const snapshot = fetched.snapshot;
      if (portalUserInfoCache) {
        portalUserInfoCache = {
          ...portalUserInfoCache,
          balance: snapshot?.balance || portalUserInfoCache.balance,
          flow: snapshot?.remainingFlow || '未知',
          flowPending: false,
          usedFlow: snapshot?.usedFlow ?? portalUserInfoCache.usedFlow,
          status: snapshot?.status ?? portalUserInfoCache.status,
          statusReason: snapshot?.statusReason ?? portalUserInfoCache.statusReason,
          package: snapshot?.package ?? portalUserInfoCache.package,
          packageDetail: snapshot?.packageDetail ?? portalUserInfoCache.packageDetail,
          billingCycle: snapshot?.billingCycle ?? portalUserInfoCache.billingCycle,
          consumeLimit: snapshot?.consumeLimit ?? portalUserInfoCache.consumeLimit,
          currentCycleSpend: snapshot?.currentCycleSpend ?? portalUserInfoCache.currentCycleSpend,
        };
      }
      if (snapshot?.balance) {
        infoBalance.textContent = snapshot.balance;
      }
    } else if (portalUserInfoCache) {
      portalUserInfoCache = {
        ...portalUserInfoCache,
        flow: fetched.flow || '未知',
        flowPending: false,
      };
    }
    renderDashboardTrafficCards();
    updateTopUpPackageAction();
  } catch (error) {
    if (requestId !== userInfoRequestId || portalUserInfoCache?.account !== account) return;
    if (portalUserInfoCache) {
      portalUserInfoCache = {
        ...portalUserInfoCache,
        flow: '未知',
        flowPending: false,
      };
    }
    renderDashboardTrafficCards();
    log('计费', `套餐剩余流量读取失败，但当前账号和余额已保留：${String(error)}`, 'debug');
  }
}

async function manualLogin(switchingAccount = false) {
  if (isLoggingIn) return;
  const requiredState = switchingAccount ? NetworkState.Online : NetworkState.BjutCampus;
  if (currentNetworkState !== requiredState) {
    customAlert(switchingAccount ? '当前没有可切换的校园网登录会话' : '当前无需登录或未连接校园网');
    return;
  }
  
  if (getAccounts().length === 0) {
    customAlert('请先在账号管理中添加账号');
    return;
  }

  const overrideAcc = overrideAccountSelect?.value || 'auto';
  const overrideMethod = overrideMethodSelect?.value || 'auto';
  const currentAccountUser = portalUserInfoCache?.account
    || (!["", "--", "未登录"].includes(infoAccount.textContent?.trim() || '')
      ? infoAccount.textContent?.trim() || null
      : null);
  const moreOptionsEnabled = localStorage.getItem('bjut_more_options') === 'true';
  let accountIndex = moreOptionsEnabled && overrideAcc !== 'auto' && overrideAcc !== 'add'
    ? parseInt(overrideAcc, 10)
    : null;
  if (switchingAccount && (accountIndex === null || Number.isNaN(accountIndex))) {
    accountIndex = await chooseSwitchAccount(currentAccountUser);
    if (accountIndex === null) return;
  }
  if (switchingAccount && (accountIndex === null || Number.isNaN(accountIndex))) {
    await customAlert('请选择要切换到的目标账号。', '选择目标账号');
    return;
  }
  const targetAccount = accountIndex === null ? null : getAccounts()[accountIndex];
  if (switchingAccount && targetAccount?.user === currentAccountUser) {
    await customAlert(`当前已经使用账号 ${targetAccount.user} 登录。`, '无需切换');
    return;
  }
  if (switchingAccount && !await customConfirm(
    `确认切换到账号 ${targetAccount?.user || '--'} 吗？\n\nbjut_wifi 会直接提交目标账号；bjut-sushe 与 lgn 有线会先安全注销当前会话，再登录目标账号。`,
    '切换校园网登录账号',
    '确认切换',
    '取消',
  )) return;

  const actionButton = switchingAccount ? btnSwitchAccount : btnLogin;
  isLoggingIn = true;
  networkExperience.setBusy(true);
  const operationId = loginProgressView.begin();
  actionButton.disabled = true;
  actionButton.innerHTML = '<i data-lucide="loader"></i> 安全检查中...';
  renderIcons(actionButton);

  const trustApproval = await requestNetworkTrustApproval({
    isCancelled: () => loginProgressView.isCancelled(),
    loginTypeOverride: overrideMethod === 'auto' ? null : overrideMethod,
    onLog: log,
    onAlert: customAlert,
    onListsChanged: lists => {
      whitelistCache = lists.whitelist;
      blacklistCache = lists.blacklist;
    },
  });
  if (!trustApproval.allowed || loginProgressView.isCancelled()) {
    loginProgressView.finish(loginProgressView.isCancelled() ? '已取消登录，未提交认证' : '安全检查未通过，已停止登录', false);
    networkExperience.setBusy(false);
    log('安全', '已取消登录：安全检查未通过', 'error');
    isLoggingIn = false;
    actionButton.disabled = false;
    actionButton.innerHTML = switchingAccount
      ? '<i data-lucide="users"></i> 切换登录账号'
      : '<i data-lucide="log-in"></i> 立即登录';
    renderIcons(actionButton);
    return;
  }
  
  actionButton.innerHTML = `<i data-lucide="loader"></i> ${switchingAccount ? '切换中...' : '登录中...'}`;
  renderIcons(actionButton);

  try {
    const result: { success: boolean, message: string } = await invoke('manual_login', { request: {
      operationId,
      accountIndex: Number.isNaN(accountIndex) ? null : accountIndex,
      loginTypeOverride: overrideMethod === 'auto' ? null : overrideMethod,
      trustNetworkOnce: trustApproval.trustOnce,
      expectedNetworkKey: trustApproval.networkKey,
      switchContext: {
        enabled: switchingAccount,
        currentAccountUser,
      },
    } });
    loginProgressView.finish(result.message, result.success);
    if (!result.success) {
      log('登录', `${switchingAccount ? '切换账号' : '登录'}失败: ${result.message}`, 'error');
      if (!switchingAccount) updateNetworkStatus(NetworkState.BjutCampus, undefined, result.message);
      return;
    }
    actionButton.innerHTML = '<i data-lucide="check"></i> 认证已接受';
    const latestNetwork = await invoke<NetworkStatePayload>('get_current_network_state');
    applyNetworkStatePayload(latestNetwork);
    if (latestNetwork.state === 'Online') networkDetail.textContent = result.message;
    if (switchingAccount) {
      flowCardModeOverride = null;
      portalUserInfoCache = null;
      infoAccount.textContent = targetAccount?.user || '--';
      infoBalance.textContent = '读取中…';
      infoFlow.textContent = '读取中…';
      infoFlowLabel.textContent = '套内剩余流量';
      infoFlowSub.textContent = '正在切换账号';
      renderDashboardTrafficCards();
      await customAlert(result.message, '账号切换完成');
    }
    setTimeout(() => void updateUserInfo(true), switchingAccount ? 900 : 2000);
  } catch (error) {
    loginProgressView.finish(String(error), false);
    log('登录', `${switchingAccount ? '切换账号' : '登录'}请求失败: ${String(error)}`, 'error');
    if (!switchingAccount) {
      updateNetworkStatus(NetworkState.BjutCampus, undefined, `登录请求失败：${String(error)}`);
    } else {
      await customAlert(`切换账号失败：${String(error)}`, '切换失败');
    }
  } finally {
    loginProgressView.finish();
    networkExperience.setBusy(false);
    actionButton.disabled = false;
    actionButton.innerHTML = switchingAccount
      ? '<i data-lucide="users"></i> 切换登录账号'
      : '<i data-lucide="log-in"></i> 立即登录';
    renderIcons(actionButton);
    isLoggingIn = false;
    syncDashboardAccountActions();
  }
}

async function logoutCurrentCampusSession() {
  if (currentNetworkState !== NetworkState.Online) {
    await customAlert('当前没有可注销的校园网登录会话。');
    return;
  }
  const currentAccountUser = portalUserInfoCache?.account
    || (!["", "--", "未登录"].includes(infoAccount.textContent?.trim() || '')
      ? infoAccount.textContent?.trim() || null
      : null);
  if (!await customConfirm(
    `确认注销当前校园网登录吗？${currentAccountUser ? `\n\n当前账号：${currentAccountUser}` : ''}`,
    '注销当前登录',
    '确认注销',
    '取消',
  )) return;
  btnLogoutCurrent.disabled = true;
  btnLogoutCurrent.innerHTML = '<i data-lucide="loader"></i> 注销中...';
  renderIcons(btnLogoutCurrent);
  try {
    const message = await invoke<string>('logout_current_campus_session', {
      accountUser: currentAccountUser,
    });
    portalUserInfoCache = null;
    flowCardModeOverride = null;
    userInfoRequestId += 1;
    discovery.reset();
    clearDiscoveredAccount();
    infoAccount.textContent = '未登录';
    infoBalance.textContent = '--';
    infoFlow.textContent = '--';
    renderDashboardTrafficCards();
    updateTopUpPackageAction();
    await customAlert(message, '注销完成');
  } catch (error) {
    await customAlert(`注销失败：${String(error)}`, '注销当前登录');
  } finally {
    btnLogoutCurrent.disabled = false;
    btnLogoutCurrent.innerHTML = '<i data-lucide="power"></i> 注销当前登录';
    renderIcons(btnLogoutCurrent);
    syncDashboardAccountActions();
  }
}

// Start
void init().catch(async error => {
  console.error('Application initialization failed:', error);
  await finishAppLaunch();
  await customAlert(`应用初始化失败：${String(error)}`);
});

setupKeyboardNavigation();
