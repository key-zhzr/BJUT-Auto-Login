import { BILLING_COPY } from './ui-copy/billing.ts';
import { SETTINGS_COPY, type SettingItemCopy } from './ui-copy/settings.ts';

export { BILLING_COPY, SETTINGS_COPY };

/**
 * Centralized frontend copy for dynamic or shared UI areas.
 *
 * Settings and billing copy live in `src/ui-copy/` and are applied before the
 * custom controls are initialized. `index.html` keeps matching fallback text
 * so the first frame is still complete if JavaScript has not loaded yet.
 */
export const UI_TEXT = {
  networkStatus: {
    checkingTitle: '正在检测网络…',
    checkingDetail: '正在检查网络连接与认证网关',
    onlineTitle: '互联网已连接',
    onlineDetail: '网络正常',
    campusTitle: '检测到校园网',
    campusIncompleteTitle: '校园网登录未完成',
    offlineTitle: '网络断开或非校园网',
    offlineDetail: '无法访问互联网或校园网登录页',
  },
  accountDiscovery: {
    title: '发现当前校园网账号',
    importDescription: (user: string) =>
      `检测到当前在线账号 ${user} 还未保存，可直接加入本机账号列表。`,
    passwordDescription: (user: string) =>
      `检测到当前在线账号 ${user}，补充密码后即可用于自动登录。`,
    importAction: '保存此账号',
    passwordAction: '补充密码',
    dismissAction: '本次忽略',
  },
  networkTrust: {
    whitelistTitle: '信任的 Wi-Fi（白名单）',
    blacklistTitle: '拒绝的 Wi-Fi（黑名单）',
    whitelistDescription:
      '白名单用于授权自动登录，每条规则同时校验 SSID 和 BSSID。',
    blacklistDescription:
      '黑名单优先级高于白名单，匹配的 Wi-Fi 绝不会自动或手动发送账号密码。',
  },
} as const;

export function formatLocalDateTime(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function formatDashboardTimestamp(
  raw: string | undefined | null,
  now = new Date(),
): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed || trimmed === '--') return '--';
  const match = trimmed.match(
    /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[T\s]+(\d{1,2}):(\d{2}):(\d{2})(?:\.\d+)?$/,
  );
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const timePart = `${match[4].padStart(2, '0')}:${match[5]}:${match[6]}`;
    if (
      year === now.getFullYear()
      && month === now.getMonth() + 1
      && day === now.getDate()
    ) {
      return timePart;
    }
    return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')} ${timePart}`;
  }
  const timeOnly = trimmed.match(/^(\d{1,2}):(\d{2}):(\d{2})$/);
  if (timeOnly) {
    return `${timeOnly[1].padStart(2, '0')}:${timeOnly[2]}:${timeOnly[3]}`;
  }
  return trimmed;
}

function setText(root: ParentNode, selector: string, value: string): void {
  const element = root.querySelector<HTMLElement>(selector);
  if (element) element.textContent = value;
}

function setOptionalText(root: ParentNode, selector: string, value: string): void {
  const element = root.querySelector<HTMLElement>(selector);
  if (element) {
    element.textContent = value;
    element.hidden = !value;
  }
}

function setSettingItem(root: ParentNode, controlId: string, copy: SettingItemCopy): void {
  const item = root.querySelector<HTMLElement>(`#${controlId}`)?.closest<HTMLElement>('.setting-item');
  const info = item?.querySelector<HTMLElement>('.setting-info');
  const title = info?.querySelector<HTMLElement>('h4');
  const description = info?.querySelector<HTMLElement>('p');
  if (title) title.textContent = copy.title;
  if (description) {
    description.textContent = copy.description;
    description.hidden = !copy.description;
  }
}

function setSettingsGroupTitle(root: ParentNode, anchorId: string, value: string): void {
  const group = root.querySelector<HTMLElement>(`#${anchorId}`)?.closest<HTMLElement>('.settings-group');
  const title = group?.querySelector<HTMLElement>(':scope > h3');
  if (title) title.textContent = value;
}

function setBillingPanel(
  root: ParentNode,
  anchorSelector: string,
  copy: { title: string; description: string },
): void {
  const panel = root.querySelector<HTMLElement>(anchorSelector)?.closest<HTMLElement>('.billing-center-panel');
  if (!panel) return;
  const header = panel.querySelector<HTMLElement>('.billing-center-panel-header');
  const title = header?.querySelector<HTMLElement>('.billing-panel-title h2');
  const description = header?.querySelector<HTMLElement>('.billing-panel-title + p')
    ?? header?.querySelector<HTMLElement>('.billing-panel-title')?.parentElement?.querySelector<HTMLElement>(':scope > p');
  if (title) title.textContent = copy.title;
  if (description) description.textContent = copy.description;
}

function setBillingAction(
  root: ParentNode,
  anchorId: string,
  copy: { title: string; description: string },
): void {
  const group = root.querySelector<HTMLElement>(`#${anchorId}`)?.closest<HTMLElement>('.billing-action-group');
  setText(group ?? root, '.billing-action-copy h3', copy.title);
  setText(group ?? root, '.billing-action-copy p', copy.description);
}

/** Apply user-editable page copy before controls copy their initial labels. */
export function applyConfiguredUiText(root: ParentNode = document): void {
  setText(root, '#settings-page-title', SETTINGS_COPY.pageTitle);

  setSettingsGroupTitle(root, 'setting-theme', SETTINGS_COPY.groups.appearance);
  const isAndroidBody = typeof document !== 'undefined' && document.body.classList.contains('is-android');
  setSettingsGroupTitle(
    root,
    'setting-more-options',
    isAndroidBody ? SETTINGS_COPY.groups.interfaceMobile : SETTINGS_COPY.groups.interface,
  );
  setSettingsGroupTitle(root, 'setting-auto-login', SETTINGS_COPY.groups.automation);
  setSettingsGroupTitle(root, 'setting-vpn-compatibility', SETTINGS_COPY.groups.networkSecurity);
  setSettingsGroupTitle(root, 'setting-android-notification-mode', SETTINGS_COPY.groups.androidNotifications);
  setSettingsGroupTitle(root, 'setting-usage-alerts', SETTINGS_COPY.groups.usage);
  setSettingsGroupTitle(root, 'setting-traffic-monitor', SETTINGS_COPY.groups.trafficStats);
  setSettingsGroupTitle(root, 'setting-log-level', SETTINGS_COPY.groups.advanced);
  setText(root, '#permission-health-group .setting-group-heading h3', SETTINGS_COPY.groups.permissions.title);
  setOptionalText(root, '#permission-health-group .setting-group-heading p', SETTINGS_COPY.groups.permissions.description);
  const profileGroup = root.querySelector<HTMLElement>('#btn-add-network-profile')?.closest<HTMLElement>('.settings-group');
  setText(profileGroup ?? root, '.setting-group-heading h3', SETTINGS_COPY.groups.profiles.title);
  setOptionalText(profileGroup ?? root, '.setting-group-heading p', SETTINGS_COPY.groups.profiles.description);
  Object.entries(SETTINGS_COPY.items).forEach(([controlId, copy]) => setSettingItem(root, controlId, copy));

  setText(root, '#settings-about .settings-about-eyebrow', SETTINGS_COPY.about.eyebrow);
  setText(root, '#settings-about .settings-about-header h3', SETTINGS_COPY.about.title);
  setText(root, '#settings-about .settings-about-header h3 + p', SETTINGS_COPY.about.description);
  setText(root, '#settings-about .settings-about-meta > div:nth-child(2) strong', SETTINGS_COPY.about.privacy);
  setText(root, '#settings-about .settings-about-meta > div:nth-child(3) strong', SETTINGS_COPY.about.nature);
  setText(root, '#settings-about .settings-about-note', SETTINGS_COPY.about.note);

  setText(root, '#billing-center .billing-center-heading h1', BILLING_COPY.pageTitle);
  setText(root, '#billing-center .billing-account-picker > span', BILLING_COPY.accountPicker);
  Object.entries(BILLING_COPY.nav).forEach(([section, label]) => {
    root.querySelectorAll<HTMLElement>(`[data-billing-section-target="${section}"] span`).forEach(element => {
      element.textContent = label;
    });
  });
  root.querySelectorAll<HTMLElement>('#billing-center .billing-center-summary .billing-summary-card > span')
    .forEach((element, index) => {
      const label = BILLING_COPY.summary[index];
      if (label) element.textContent = label;
    });

  const panelAnchors: Array<[string, keyof typeof BILLING_COPY.panels]> = [
    ['#billing-mauth-badge', 'mauth'],
    ['#billing-online-count', 'online'],
    ['#billing-history-panel', 'history'],
    ['#billing-records-panel', 'records'],
    ['#billing-services-panel', 'services'],
    ['#billing-devices-panel', 'devices'],
    ['#billing-recharge-panel', 'recharge'],
    ['#billing-security-panel', 'security'],
  ];
  panelAnchors.forEach(([selector, key]) => setBillingPanel(root, selector, BILLING_COPY.panels[key]));
  setBillingAction(root, 'btn-billing-stop-now', BILLING_COPY.serviceActions.stopReopen);
  setBillingAction(root, 'btn-billing-consume-limit', BILLING_COPY.serviceActions.consumeLimit);
  setBillingAction(root, 'btn-billing-package', BILLING_COPY.serviceActions.package);

  setText(root, '#billing-recharge-panel .billing-recharge-hours strong', BILLING_COPY.recharge.hoursTitle);
  setText(root, '#billing-recharge-panel .billing-recharge-hours span', BILLING_COPY.recharge.hoursDescription);
  setText(root, '#billing-recharge-state', BILLING_COPY.recharge.initialState);
  setText(root, '#billing-recharge-method-description', BILLING_COPY.recharge.initialMethodDescription);
  const rechargePanel = root.querySelector<HTMLElement>('#billing-recharge-panel .billing-payment-panel');
  const rechargeNotes = rechargePanel?.querySelectorAll<HTMLElement>(':scope > .billing-inline-note');
  const safetyNote = rechargeNotes?.item(Math.max(0, (rechargeNotes?.length ?? 1) - 1));
  if (safetyNote) safetyNote.textContent = BILLING_COPY.recharge.safetyNote;

  setText(root, '#billing-password-form > h3', BILLING_COPY.security.passwordTitle);
  setText(root, '#billing-password-policy', BILLING_COPY.security.passwordPolicy);
  setText(root, '#billing-questions-form > h3', BILLING_COPY.security.questionsTitle);
  setText(root, '#billing-questions-form > .billing-inline-note', BILLING_COPY.security.questionsDescription);
}
