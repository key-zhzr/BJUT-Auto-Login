export interface AccountView {
  user: string;
  pass: string;
  hasPassword: boolean;
  isDefault: boolean;
  isDisabled: boolean;
}

export type LegacyAccount = Omit<AccountView, 'hasPassword'>;

export interface NetworkProfile {
  id: string;
  name: string;
  enabled: boolean;
  ssid: string;
  bssid: string;
  login_type: string;
  account_order: string[];
  auto_login: boolean | null;
  auto_login_types: Record<string, boolean>;
  check_interval: number | null;
  check_interval_bg: number | null;
}

export interface BackendConfig {
  tray?: import('./tray-preferences').TrayPreferences;
  traffic_monitor_enabled?: boolean;
  traffic_monitor_scope?: 'local' | 'all';
  traffic_retention?: {minuteHours:number;hourDays:number;dayDays:number;storageMb?:number};
  prefer_remaining_flow?: boolean;
  preferred_interface?: string;
  auth_stack?: 'auto' | 'ipv4' | 'ipv6' | 'dual';
  adaptive_network_checks?: boolean;
  accounts?: Partial<AccountView>[];
  auto_login: boolean;
  check_interval: number;
  check_interval_bg: number;
  wifi_change_detect: boolean;
  log_level: string;
  theme?: string;
  accent_color?: string;
  color_mode?: string;
  macos_dock_visible?: boolean | null;
  vpn_compatibility?: string;
  vpn_maximum_until?: number | null;
  whitelist?: string[];
  blacklist?: string[];
  network_profiles?: NetworkProfile[];
  usage_alerts?: boolean;
  balance_alert_threshold?: number;
  flow_alert_threshold?: number;
  android_notification_mode?: string;
  android_notify_network_status?: boolean;
  android_notify_login_results?: boolean;
  android_notify_background_errors?: boolean;
  update_channel?: string;
  auto_check_updates?: boolean;
  update_check_interval?: string;
  last_update_check_at?: number;
}

export interface RechargePreview {
  confirmationId: string;
  payerAccount: string;
  cardBalance: string;
  targetAccount: string;
  targetBalance: string;
  targetStatus: string;
  amount: string;
  allowedTime: string;
  expiresInSeconds: number;
}

export interface RechargeResult {
  message: string;
  targetAccount: string;
  amount: string;
}

export interface RechargeBalanceSnapshot {
  payerAccount: string;
  cardBalance: string;
  targetAccount: string;
  targetBalance: string;
  targetStatus: string;
}

export interface AlipayRechargePreview {
  confirmationId: string;
  payerAccount: string;
  cardBalance: string;
  amount: string;
  expiresInSeconds: number;
}

export interface AlipayRechargeResult {
  message: string;
  payerAccount: string;
  amount: string;
  paymentUrl: string;
}

export interface ActiveAlipayPayment {
  recoveryId: string;
  paymentUrl: string;
  payerAccount: string;
  amount: string;
  targetAccount: string;
  cardBalanceBefore: string;
}

export interface WechatRechargePreview {
  confirmationId: string;
  payerAccount: string;
  cardBalance: string;
  targetAccount: string;
  targetBalance: string;
  targetStatus: string;
  amount: string;
  allowedTime: string;
  expiresInSeconds: number;
}

export interface WechatRechargeResult {
  message: string;
  paymentId: string;
  payerAccount: string;
  targetAccount: string;
  amount: string;
  launchUrl: string;
}

export interface WechatPaymentStatus {
  status: 'pending' | 'paid';
  message: string;
}

export interface ActiveWechatPayment {
  paymentId: string;
  launchUrl: string;
  payerAccount: string;
  amount: string;
  targetAccount: string;
  cardBalanceBefore: string;
}

export interface RecoverableRecharge {
  id: string;
  method: 'campusCard' | 'alipay' | 'wechat';
  payerAccount: string;
  targetAccount: string;
  amount: string;
  stage: 'prepared' | 'transferSubmitted' | 'orderCreated' | 'handedOff' | 'paymentConfirmed' | 'completed' | 'unknown' | 'cancelled';
  cardBalanceBefore: string;
  paymentUrl: string;
  paymentId: string;
  note: string;
}

export interface DiscoveredCampusAccount {
  user: string;
  token?: string;
  passwordRequired?: boolean;
}

export interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

export interface GitHubRelease {
  tag_name: string;
  name: string | null;
  body: string | null;
  html_url: string;
  prerelease: boolean;
  draft: boolean;
  assets: GitHubReleaseAsset[];
}

export interface OfficialUpdateManifest {
  assets?: GitHubReleaseAsset[];
  version: string;
  release_tag?: string;
  prerelease?: boolean;
  notes?: string;
  pub_date?: string;
  build_timestamp?: number;
  platforms?: Record<string, {
    url: string;
    signature: string;
  }>;
}

export interface UpdateTarget {
  platform: 'android' | 'ios' | 'windows' | 'macos' | 'linux';
  arch: string;
  format: string;
  currentVersion: string;
  currentBuildTimestamp?: number;
  currentReleaseTag?: string;
}

export interface UpdateProgress {
  status: 'downloading' | 'paused' | 'resumed' | 'stopping' | 'cancelled' | 'verifying' | 'installing';
  received?: number;
  total?: number;
  percent?: number | null;
}

export interface AccountHealth {
  user: string;
  status: 'healthy' | 'cooling_down' | 'needs_attention' | 'degraded';
  consecutiveFailures: number;
  cooldownUntil: number | null;
  cooldownSeconds: number;
  lastSuccess: string | null;
  lastFailure: string | null;
  lastFailureReason: string | null;
  failureKind: string | null;
}

export interface CredentialStorageHealth {
  status: string;
  backend: string;
  persistent: boolean;
  savedAccounts: number;
  missingPasswordAccounts: string[];
  message: string;
}

export interface ConfigBackupExport {
  payload: string;
  accountCount: number;
  passwordCount: number;
  missingPasswordAccounts: string[];
}

export interface ConfigBackupImport {
  uiPreferences: Record<string, unknown> | null;
  accountCount: number;
  passwordCount: number;
  missingPasswordAccounts: string[];
}

export interface DiagnosticStep {
  id: string;
  label: string;
  status: 'success' | 'warning' | 'error' | 'skipped' | 'checking';
  summary?: string;
  message: string;
  durationMs: number;
  connectivity?: {
    system: [ConnectivityCell, ConnectivityCell];
    direct: [ConnectivityCell, ConnectivityCell];
  };
}

type ConnectivityCell = Pick<FamilyConnectivity, 'status' | 'durationMs'>;

export interface DiagnosticReport {
  stale?: boolean;
  createdAt: string;
  overall: 'healthy' | 'partial' | 'auth_required' | 'no_network' | 'offline' | 'changed';
  summary: string;
  ssid: string;
  ip: string;
  steps: DiagnosticStep[];
  adapterRestart?: { interfaceName: string; ipv4: string; reason: string } | null;
  dualStack?: DualStackReport;
}

export interface FamilyConnectivity {
  addresses: string[];
  status: 'reachable' | 'unreachable' | 'not_configured' | 'unavailable' | 'unknown' | 'timeout' | 'checking' | 'dns_error' | 'tls_error' | 'connection_error' | 'response_error';
  detail: string;
  durationMs: number;
}

export interface NetworkEvent { time: string; kind: string; message: string; }

export interface DualStackReport {
  generation?: number;
  probeId?: number;
  scope?: string;
  interfaceName: string;
  checkedAt: string;
  ipv4: FamilyConnectivity;
  ipv6: FamilyConnectivity;
}

export interface NetworkAdapter {
  id: string;
  name: string;
  interfaceName: string;
  transport: string;
  ipv4: string[];
  ipv6: string[];
  connected: boolean;
  selectable: boolean;
  selected: boolean;
}

export interface AdapterInventory {
  adapters: NetworkAdapter[];
  preferredInterface: string;
  selectionSupported: boolean;
}

export interface NetworkSchedule {
  intervalSeconds: number;
  interfacePollSeconds: number;
  reason: string;
}

export interface LoginProgress {
  operationId: string;
  phase: string;
  message: string;
  elapsedMs: number;
  canCancel: boolean;
  timings: { phase: string; durationMs: number }[];
}

export interface DiagnosticProgress {
  runId?: string;
  percent: number;
  label: string;
}

export interface AppLogEntry {
  time: string;
  module: string;
  message: string;
  type: import('./log-level').LogLevel;
  outcome?: 'success';
}

export interface CountdownPayload {
  status: 'checking' | 'suspended' | 'ticking';
  seconds: number;
}

export interface NetworkStatePayload {
  adapterId?: string | null;
  state: 'Checking' | 'Online' | 'BjutCampus' | 'Offline';
  loginType?: string;
  ssid?: string;
  bssid?: string;
  ip?: string;
  ipv6?: string[];
  networkId?: string;
  physicalNetworkHandle?: string;
  transport?: string;
  timestamp?: string;
  loginMessage?: string;
  interfaceName?: string;
  systemOnline?: boolean;
}

export interface BillingLoginRecord {
  loginAt: string;
  logoutAt: string;
  ip: string;
  ipv6: string;
  mac: string;
  durationMinutes: string;
  usedFlowMb: string;
  billingMode: string;
  amount: string;
}

export interface BillingOnlineSession {
  loginAt: string;
  ip: string;
  ipv6: string;
  mac: string;
  durationMinutes: string;
  usedFlowMb: string;
  sessionId: string;
}

export interface UserInfo {
  account: string;
  balance: string;
  flow: string;
  flowPending: boolean;
  source: 'billing' | 'portal' | 'unavailable';
  status?: string | null;
  statusReason?: string | null;
  package?: string | null;
  packageDetail?: string | null;
  usedFlow?: string | null;
  billingCycle?: string | null;
  consumeLimit?: string | null;
  currentCycleSpend?: string | null;
  updatedAt: string;
  billingError?: string | null;
  loginHistory: BillingLoginRecord[];
  onlineSessions: BillingOnlineSession[];
  offlineTip?: string | null;
  mauthEnabled?: boolean | null;
  billingWarnings: string[];
}

export interface BillingOverview {
  account: string;
  balance: string;
  remainingFlow: string;
  usedFlow?: string | null;
  status?: string | null;
  statusReason?: string | null;
  package?: string | null;
  packageDetail?: string | null;
  billingCycle?: string | null;
  consumeLimit?: string | null;
  currentCycleSpend?: string | null;
  updatedAt: string;
  loginHistory: BillingLoginRecord[];
  onlineSessions: BillingOnlineSession[];
  offlineTip?: string | null;
  mauthEnabled?: boolean | null;
  warnings: string[];
}

export interface BillingTable {
  total: number;
  rows: Record<string, string>[];
  summary: Record<string, string>;
}

export interface BillingPackageOption {
  id: string;
  name: string;
  description: string;
}

export interface BillingPasswordPolicy {
  minLength: number;
  maxLength: number;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireDigit: boolean;
  requireSpecial: boolean;
}

export interface BillingSecurityQuestion {
  id: string;
  text: string;
}

export interface BillingServiceState {
  accountStatus?: string | null;
  statusReason?: string | null;
  currentPackageId?: string | null;
  currentPackage?: string | null;
  packageDetail?: string | null;
  nextSettlementDate?: string | null;
  canStopNow: boolean;
  canReopenNow: boolean;
  packageScheduled: boolean;
  scheduledPackageId?: string | null;
  scheduledPackage?: string | null;
  renewalMonthlyFeeTenThousandths?: number | null;
  consumeLimit?: string | null;
  currentCycleSpend?: string | null;
  balance?: string | null;
  packageOptions: BillingPackageOption[];
}

export interface BillingCenterData {
  account: string;
  overview: BillingOverview;
  fetchedAt: string;
  queryStartDate: string;
  queryEndDate: string;
  queryYear: string;
  usageRecords: BillingTable;
  monthlyBills: BillingTable;
  payments: BillingTable;
  operations: BillingTable;
  stopLogs: BillingTable;
  reopenLogs: BillingTable;
  packageLogs: BillingTable;
  devices: BillingTable;
  tariffGroups: BillingTable;
  service: BillingServiceState;
  passwordPolicy: BillingPasswordPolicy;
  securityQuestions: BillingSecurityQuestion[];
  rechargeAvailable: boolean;
  warnings: string[];
}

export type BillingCenterModuleUpdate =
  | { account: string; module: 'overview'; data: BillingOverview }
  | { account: string; module: 'service'; data: BillingServiceState }
  | { account: string; module: 'devices'; data: BillingTable }
  | {
      account: string;
      module: 'security';
      data: { passwordPolicy: BillingPasswordPolicy; securityQuestions: BillingSecurityQuestion[] };
    };

export interface BillingQuestionAnswer {
  questionId: string;
  answer: string;
}

export interface BillingActionRequest {
  action: string;
  packageId?: string;
  consumeLimit?: string;
  mac?: string;
  oldPassword?: string;
  newPassword?: string;
  questions?: BillingQuestionAnswer[];
}

export interface BillingActionResult {
  message: string;
  passwordChanged: boolean;
}

export type BillingRecordKind =
  | 'usage'
  | 'monthly'
  | 'payments'
  | 'operations'
  | 'stopLogs'
  | 'reopenLogs'
  | 'packageLogs';

export interface BillingRecordQuery {
  kind: BillingRecordKind;
  page: number;
  pageSize: number;
  startDate?: string;
  endDate?: string;
  year?: string;
  all?: boolean;
}

export interface BillingRecordResult {
  kind: BillingRecordKind;
  page: number;
  pageSize: number;
  startDate?: string | null;
  endDate?: string | null;
  year?: string | null;
  all: boolean;
  table: BillingTable;
}

export interface BillingRecordQueryState {
  page: number;
  pageSize: number;
  startDate: string;
  endDate: string;
  year: string;
  queried: boolean;
}
