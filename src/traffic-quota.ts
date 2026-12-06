export const OVERAGE_RATE_YUAN_PER_MB = 0.00032;
export const MONTHLY_CAP_YUAN = 150;
export const MB_PER_GB = 1024;
export const MB_PER_TB = 1024 * 1024;

export interface BjutPackageSpec {
  key: string;
  label: string;
  monthlyFeeYuan: number;
  quotaMb: number | null;
  unlimited: boolean;
}

export interface TrafficGaugeInput {
  usedFlow?: string | null;
  remainingFlow?: string | null;
  balance?: string | null;
  consumeLimit?: string | null;
  currentCycleSpend?: string | null;
  packageName?: string | null;
  packageDetail?: string | null;
}

export type FlowCardDisplayMode = 'plan' | 'total';

export interface TrafficGaugeState {
  hasUsedData: boolean;
  usedMb: number | null;
  planQuotaMb: number | null;
  planUsedMb: number | null;
  planRemainingMb: number | null;
  planExhausted: boolean;
  overageUsedMb: number;
  balanceRemainingMb: number | null;
  totalRemainingMb: number | null;
  innerProgress: number;
  outerProgress: number;
  innerUnlimited: boolean;
  outerUnlimited: boolean;
  outerCapped: boolean;
  monthlyFeeYuan: number | null;
  packageLabel: string;
  centerValueText: string;
  centerLabelText: string;
  innerLegendText: string;
  outerLegendText: string;
  defaultFlowCardMode: FlowCardDisplayMode;
  planFlowText: string;
  totalFlowText: string;
}

const KNOWN_PACKAGES: Array<{ match: RegExp; key: string; monthlyFeeYuan: number; quotaMb: number | null; unlimited: boolean }> = [
  { match: /(?:150\s*元|不限量)/i, key: 'tier-150', monthlyFeeYuan: 150, quotaMb: null, unlimited: true },
  { match: /60\s*元/i, key: 'tier-60', monthlyFeeYuan: 60, quotaMb: 550 * MB_PER_GB, unlimited: false },
  { match: /30\s*元/i, key: 'tier-30', monthlyFeeYuan: 30, quotaMb: 240 * MB_PER_GB, unlimited: false },
  { match: /20\s*元/i, key: 'tier-20', monthlyFeeYuan: 20, quotaMb: 160 * MB_PER_GB, unlimited: false },
  { match: /10\s*元/i, key: 'tier-10', monthlyFeeYuan: 10, quotaMb: 80 * MB_PER_GB, unlimited: false },
  { match: /(?:默认|0\s*元)/i, key: 'tier-0', monthlyFeeYuan: 0, quotaMb: 40 * MB_PER_GB, unlimited: false },
];

function clamp01(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/**
 * Parse campus portal / billing flow strings into MiB (`1024`-based GB/TB, matching BJUT jfself).
 * Returns `Infinity` for unlimited (`-1`, `-1 MB`, `无限`, `不限`).
 */
export function parseFlowMb(raw?: string | null): number | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (!text || text === '--' || text === '未知' || text.includes('读取')) return null;
  if (/^-1(?:\s*(?:MB|GB|KB|TB))?$/i.test(text) || /不限|无限/.test(text)) {
    return Infinity;
  }
  const match = text.match(/(-?\d+(?:\.\d+)?)\s*(TB|GB|MB|KB|B)?/i);
  if (!match) return null;
  const value = Number.parseFloat(match[1]);
  if (!Number.isFinite(value)) return null;
  if (value < 0) return Infinity;
  const unit = (match[2] || 'MB').toUpperCase();
  if (unit === 'TB') return value * MB_PER_TB;
  if (unit === 'GB') return value * MB_PER_GB;
  if (unit === 'KB') return value / 1024;
  if (unit === 'B') return value / (1024 * 1024);
  return value;
}

/**
 * Parse CNY currency or consume-limit strings.
 * Returns `Infinity` for `不限制` / `无限` / sentinel `>= 999999`.
 */
export function parseYuan(raw?: string | null): number | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (!text || text === '--') return null;
  if (/不限|无限/.test(text)) return Infinity;
  const match = text.match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const value = Number.parseFloat(match[0]);
  if (!Number.isFinite(value)) return null;
  if (value >= 999_000) return Infinity;
  return Math.max(0, value);
}

/**
 * Format MiB values compactly matching BJUT billing conventions.
 */
export function formatFlowMb(mb: number | null | undefined, options: { concise?: boolean } = {}): string {
  if (mb === null || mb === undefined || Number.isNaN(mb)) return '--';
  if (!Number.isFinite(mb)) return '无限';
  const safe = Math.max(0, mb);
  if (safe >= MB_PER_TB) {
    return `${(safe / MB_PER_TB).toFixed(options.concise ? 2 : 2)} TB`;
  }
  if (safe >= MB_PER_GB) {
    const gb = safe / MB_PER_GB;
    if (options.concise && gb >= 100) return `${gb.toFixed(1)} GB`;
    return `${gb.toFixed(2)} GB`;
  }
  if (safe === 0) return '0 MB';
  return `${safe >= 10 ? safe.toFixed(1) : safe.toFixed(2)} MB`;
}

/**
 * Identify monthly fee and package quota from package display name + detail text,
 * tolerating campus group prefixes (`本科生` / `硕士生` / `博士生` / `教师` etc.).
 */
export function parseBjutPackageSpec(packageName?: string | null, packageDetail?: string | null): BjutPackageSpec | null {
  const name = (packageName || '').trim();
  const detail = (packageDetail || '').trim();
  if (!name && !detail) return null;

  if (detail) {
    const preOverage = detail.split(/超过|超出|按照费率/)[0] || detail;
    const feeMatch = preOverage.match(/每月\s*(\d+(?:\.\d+)?)\s*元/);
    const freeMonthly = /免费/.test(preOverage);
    const fee = feeMatch ? Number.parseFloat(feeMatch[1]) : (freeMonthly ? 0 : null);
    if (/不限量|无限/.test(preOverage)) {
      return {
        key: 'detail-unlimited',
        label: name || '不限量套餐',
        monthlyFeeYuan: fee ?? MONTHLY_CAP_YUAN,
        quotaMb: null,
        unlimited: true,
      };
    }
    const quotaMatch = preOverage.match(/(\d+(?:\.\d+)?)\s*(TB|GB|MB)/i);
    if (quotaMatch) {
      const num = Number.parseFloat(quotaMatch[1]);
      const unit = quotaMatch[2].toUpperCase();
      const quotaMb = unit === 'TB' ? num * MB_PER_TB : unit === 'GB' ? num * MB_PER_GB : num;
      const fallbackFee = KNOWN_PACKAGES.find(entry => entry.match.test(name))?.monthlyFeeYuan ?? 0;
      return {
        key: `detail-${Math.round(quotaMb)}`,
        label: name || `${Math.round(num)} ${unit} 套餐`,
        monthlyFeeYuan: fee ?? fallbackFee,
        quotaMb,
        unlimited: false,
      };
    }
  }

  for (const preset of KNOWN_PACKAGES) {
    if (preset.match.test(name)) {
      return {
        key: preset.key,
        label: name || '校园套餐',
        monthlyFeeYuan: preset.monthlyFeeYuan,
        quotaMb: preset.quotaMb,
        unlimited: preset.unlimited,
      };
    }
  }

  const feeOnly = name.match(/(\d+(?:\.\d+)?)\s*元/);
  if (feeOnly) {
    return {
      key: `custom-${feeOnly[1]}`,
      label: name,
      monthlyFeeYuan: Number.parseFloat(feeOnly[1]),
      quotaMb: null,
      unlimited: false,
    };
  }
  return null;
}

/**
 * Compute concentric inner (in-plan) and outer (balance overage) ring progress plus
 * toggleable remaining flow metrics matching BJUT campus billing mechanics.
 */
export function computeTrafficGaugeState(input: TrafficGaugeInput): TrafficGaugeState {
  const usedMb = parseFlowMb(input.usedFlow);
  const reportedRemainingMb = parseFlowMb(input.remainingFlow);
  const balanceYuan = parseYuan(input.balance);
  const consumeLimitYuan = parseYuan(input.consumeLimit);
  const spendYuan = parseYuan(input.currentCycleSpend);
  const spec = parseBjutPackageSpec(input.packageName, input.packageDetail);

  const hasUsedData = usedMb !== null && Number.isFinite(usedMb);
  const safeUsedMb = hasUsedData ? Math.max(0, usedMb) : 0;
  const rawTotalFlowFallback = (input.remainingFlow || '').trim() || '--';

  if (spec?.unlimited) {
    return {
      hasUsedData,
      usedMb: hasUsedData ? safeUsedMb : null,
      planQuotaMb: null,
      planUsedMb: hasUsedData ? safeUsedMb : null,
      planRemainingMb: Infinity,
      planExhausted: false,
      overageUsedMb: 0,
      balanceRemainingMb: 0,
      totalRemainingMb: Infinity,
      innerProgress: hasUsedData ? 1 : 0,
      outerProgress: 0,
      innerUnlimited: true,
      outerUnlimited: false,
      outerCapped: false,
      monthlyFeeYuan: spec.monthlyFeeYuan,
      packageLabel: spec.label,
      centerValueText: hasUsedData ? formatFlowMb(safeUsedMb, { concise: true }) : '--',
      centerLabelText: '本期已用',
      innerLegendText: `套餐 不限量`,
      outerLegendText: '余额 无需扣费',
      defaultFlowCardMode: 'plan',
      planFlowText: '无限',
      totalFlowText: '无限',
    };
  }

  const planQuotaMb = spec?.quotaMb ?? null;
  const monthlyFeeYuan = spec?.monthlyFeeYuan ?? null;

  if (planQuotaMb !== null && planQuotaMb > 0) {
    const planUsedMb = hasUsedData ? Math.min(safeUsedMb, planQuotaMb) : 0;
    const planRemainingMb = hasUsedData ? Math.max(0, planQuotaMb - safeUsedMb) : null;
    const planExhausted = hasUsedData ? (planRemainingMb ?? 0) <= 0.01 : false;
    const innerProgress = hasUsedData ? clamp01(planUsedMb / planQuotaMb) : 0;
    const overageUsedMb = hasUsedData ? Math.max(0, safeUsedMb - planQuotaMb) : 0;
    const overageCostYuan = overageUsedMb * OVERAGE_RATE_YUAN_PER_MB;

    const feeYuan = monthlyFeeYuan ?? 0;
    const capOverageYuan = Math.max(0, MONTHLY_CAP_YUAN - feeYuan);
    const capOverageMb = capOverageYuan / OVERAGE_RATE_YUAN_PER_MB;
    const observedSpendYuan = Math.max(overageCostYuan, spendYuan !== null && Number.isFinite(spendYuan) ? spendYuan : 0);
    const isCappedNow = overageUsedMb > 0.01 && (feeYuan + observedSpendYuan >= MONTHLY_CAP_YUAN - 0.05);

    const infiniteByLimitAndBalance = consumeLimitYuan !== null
      && balanceYuan !== null
      && Number.isFinite(balanceYuan)
      && (feeYuan + consumeLimitYuan >= MONTHLY_CAP_YUAN - 1e-4)
      && (feeYuan + balanceYuan >= MONTHLY_CAP_YUAN - 1e-4);

    let effectiveTotalRemainingMb: number | null;
    if (reportedRemainingMb !== null) {
      effectiveTotalRemainingMb = reportedRemainingMb;
    } else if (isCappedNow || infiniteByLimitAndBalance) {
      effectiveTotalRemainingMb = Infinity;
    } else if (balanceYuan !== null && Number.isFinite(balanceYuan) && planRemainingMb !== null) {
      const remainingLimitYuan = consumeLimitYuan !== null && Number.isFinite(consumeLimitYuan)
        ? Math.max(0, consumeLimitYuan - (spendYuan !== null && Number.isFinite(spendYuan) ? spendYuan : overageCostYuan))
        : Infinity;
      const spendableYuan = Math.max(0, Math.min(balanceYuan, remainingLimitYuan));
      effectiveTotalRemainingMb = (feeYuan + observedSpendYuan + spendableYuan >= MONTHLY_CAP_YUAN - 1e-4)
        ? Infinity
        : planRemainingMb + spendableYuan / OVERAGE_RATE_YUAN_PER_MB;
    } else {
      effectiveTotalRemainingMb = planRemainingMb;
    }

    const balanceRemainingMb = effectiveTotalRemainingMb === null
      ? null
      : !Number.isFinite(effectiveTotalRemainingMb)
        ? Infinity
        : planRemainingMb !== null
          ? Math.max(0, effectiveTotalRemainingMb - planRemainingMb)
          : Math.max(0, effectiveTotalRemainingMb);

    let outerProgress = 0;
    let outerUnlimited = false;
    let outerCapped = false;
    if (isCappedNow) {
      outerProgress = 1;
      outerUnlimited = true;
      outerCapped = true;
    } else if (balanceRemainingMb === Infinity) {
      outerUnlimited = true;
      outerProgress = capOverageMb > 0 ? clamp01(overageUsedMb / capOverageMb) : 0;
    } else if (balanceRemainingMb !== null) {
      const outerBudgetMb = Math.min(capOverageMb, overageUsedMb + balanceRemainingMb);
      if (outerBudgetMb > 0.01) {
        outerProgress = clamp01(overageUsedMb / outerBudgetMb);
      } else {
        outerProgress = overageUsedMb > 0.01 ? 1 : 0;
      }
    }

    const planFlowText = hasUsedData
      ? (planExhausted ? '0 MB' : formatFlowMb(planRemainingMb))
      : rawTotalFlowFallback;
    const totalFlowText = reportedRemainingMb !== null
      ? formatFlowMb(reportedRemainingMb)
      : effectiveTotalRemainingMb !== null
        ? formatFlowMb(effectiveTotalRemainingMb)
        : rawTotalFlowFallback;

    const innerLegendText = hasUsedData
      ? `套内 ${formatFlowMb(planUsedMb, { concise: true })} / ${formatFlowMb(planQuotaMb, { concise: true })}`
      : `套内 总额 ${formatFlowMb(planQuotaMb, { concise: true })}`;
    const outerLegendText = outerCapped
      ? `超额 ${formatFlowMb(overageUsedMb, { concise: true })} · 已封顶`
      : outerUnlimited
        ? `超额 ${formatFlowMb(overageUsedMb, { concise: true })} · 无限`
        : overageUsedMb > 0.01
          ? `余额超额 ${formatFlowMb(overageUsedMb, { concise: true })}`
          : balanceRemainingMb !== null
            ? `余额可用 +${formatFlowMb(balanceRemainingMb, { concise: true })}`
            : '余额超额 0 MB';

    return {
      hasUsedData,
      usedMb: hasUsedData ? safeUsedMb : null,
      planQuotaMb,
      planUsedMb: hasUsedData ? planUsedMb : null,
      planRemainingMb,
      planExhausted,
      overageUsedMb,
      balanceRemainingMb,
      totalRemainingMb: effectiveTotalRemainingMb,
      innerProgress,
      outerProgress,
      innerUnlimited: false,
      outerUnlimited,
      outerCapped,
      monthlyFeeYuan: spec?.monthlyFeeYuan ?? null,
      packageLabel: spec?.label || '校园套餐',
      centerValueText: hasUsedData ? formatFlowMb(safeUsedMb, { concise: true }) : '--',
      centerLabelText: '本期已用',
      innerLegendText,
      outerLegendText,
      defaultFlowCardMode: planExhausted ? 'total' : 'plan',
      planFlowText,
      totalFlowText,
    };
  }

  // Fallback when package quota metadata is not yet available (e.g. cold boot before billing snapshot arrives)
  const fallbackTotalText = reportedRemainingMb !== null ? formatFlowMb(reportedRemainingMb) : rawTotalFlowFallback;
  return {
    hasUsedData,
    usedMb: hasUsedData ? safeUsedMb : null,
    planQuotaMb: null,
    planUsedMb: hasUsedData ? safeUsedMb : null,
    planRemainingMb: reportedRemainingMb,
    planExhausted: false,
    overageUsedMb: 0,
    balanceRemainingMb: null,
    totalRemainingMb: reportedRemainingMb,
    innerProgress: hasUsedData && reportedRemainingMb !== null && Number.isFinite(reportedRemainingMb) && (safeUsedMb + reportedRemainingMb) > 0
      ? clamp01(safeUsedMb / (safeUsedMb + reportedRemainingMb))
      : hasUsedData && reportedRemainingMb === Infinity
        ? 1
        : 0,
    outerProgress: 0,
    innerUnlimited: reportedRemainingMb === Infinity,
    outerUnlimited: false,
    outerCapped: false,
    monthlyFeeYuan,
    packageLabel: (input.packageName || '').trim() || '当前套餐',
    centerValueText: hasUsedData ? formatFlowMb(safeUsedMb, { concise: true }) : '--',
    centerLabelText: '本期已用',
    innerLegendText: hasUsedData ? `本期已用 ${formatFlowMb(safeUsedMb, { concise: true })}` : '等待同步套餐信息',
    outerLegendText: `总剩余 ${fallbackTotalText}`,
    defaultFlowCardMode: 'total',
    planFlowText: fallbackTotalText,
    totalFlowText: fallbackTotalText,
  };
}
