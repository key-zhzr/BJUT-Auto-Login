import assert from 'node:assert/strict';
import test from 'node:test';
import {
  OVERAGE_RATE_YUAN_PER_MB,
  computeTrafficGaugeState,
  formatFlowMb,
  parseBjutPackageSpec,
  parseFlowMb,
  parseYuan,
} from '../src/traffic-quota.ts';

test('parseFlowMb and parseYuan handle campus units and sentinels', () => {
  assert.equal(parseFlowMb('-1 MB'), Infinity);
  assert.equal(parseFlowMb('-1'), Infinity);
  assert.equal(parseFlowMb('无限'), Infinity);
  assert.equal(parseFlowMb('80 GB'), 80 * 1024);
  assert.equal(parseFlowMb('1024 MB'), 1024);
  assert.equal(parseFlowMb('--'), null);
  assert.equal(parseYuan('不限制'), Infinity);
  assert.equal(parseYuan('999999 元'), Infinity);
  assert.equal(parseYuan('42.5 元'), 42.5);
  assert.equal(formatFlowMb(1536), '1.50 GB');
  assert.equal(formatFlowMb(Infinity), '无限');
});

test('parseBjutPackageSpec supports student/staff variants and detail strings', () => {
  assert.deepEqual(parseBjutPackageSpec('默认套餐', null), {
    key: 'tier-0',
    label: '默认套餐',
    monthlyFeeYuan: 0,
    quotaMb: 40 * 1024,
    unlimited: false,
  });
  assert.deepEqual(parseBjutPackageSpec('硕士生10元套餐', null)?.quotaMb, 80 * 1024);
  assert.deepEqual(parseBjutPackageSpec('教师20元套餐', null)?.quotaMb, 160 * 1024);
  assert.deepEqual(parseBjutPackageSpec('博士生30元套餐', null)?.quotaMb, 240 * 1024);
  assert.deepEqual(parseBjutPackageSpec('本科生60元套餐', null)?.quotaMb, 550 * 1024);
  assert.deepEqual(parseBjutPackageSpec('教师150元套餐', null)?.unlimited, true);

  const parsedDetail = parseBjutPackageSpec(
    '本科生10元套餐',
    '每月10元购买80GB流量，超过之后，对超出流量按照费率1元/3GB线性结算费用，当月网费累计达到150元后，不再额外收取费用',
  );
  assert.equal(parsedDetail?.monthlyFeeYuan, 10);
  assert.equal(parsedDetail?.quotaMb, 80 * 1024);
  assert.equal(parsedDetail?.unlimited, false);
});

test('in-plan usage keeps default mode on plan remaining and computes additive balance remaining', () => {
  // 10元80GB套餐: 已用 32 GB, 余额 32.768 元 (= 100 GB), 套内剩余 48 GB + 余额 100 GB = 148 GB
  const state = computeTrafficGaugeState({
    packageName: '本科生10元套餐',
    usedFlow: '32 GB',
    remainingFlow: '148 GB',
    balance: `${(100 * 1024 * OVERAGE_RATE_YUAN_PER_MB).toFixed(4)} 元`,
    consumeLimit: '不限制',
    currentCycleSpend: '0 元',
  });
  assert.equal(state.planExhausted, false);
  assert.equal(state.defaultFlowCardMode, 'plan');
  assert.equal(Math.round(state.planUsedMb / 1024), 32);
  assert.equal(Math.round(state.planRemainingMb / 1024), 48);
  assert.equal(Math.round(state.balanceRemainingMb / 1024), 100);
  assert.equal(state.overageUsedMb, 0);
  assert.ok(Math.abs(state.innerProgress - 0.4) < 1e-6);
  assert.equal(state.outerProgress, 0);
  assert.equal(state.planFlowText, '48.00 GB');
  assert.equal(state.totalFlowText, '148.00 GB');
});

test('exhausted package splits plan vs balance overage at 0.00032 yuan/MB and defaults card to total', () => {
  // 10元80GB套餐: 总已用 100 GB => 套内 80 GB + 余额超额 20 GB; 计费页总剩余 30 GB (全部为余额折算)
  const state = computeTrafficGaugeState({
    packageName: '硕士生10元套餐',
    usedFlow: '100 GB',
    remainingFlow: '30 GB',
    balance: '9.8304 元',
    consumeLimit: '不限制',
    currentCycleSpend: '6.554 元',
  });
  assert.equal(state.planExhausted, true);
  assert.equal(state.defaultFlowCardMode, 'total');
  assert.equal(state.planFlowText, '0 MB');
  assert.equal(state.totalFlowText, '30.00 GB');
  assert.equal(state.innerProgress, 1);
  assert.equal(Math.round(state.overageUsedMb / 1024), 20);
  // outerBudgetMb = 20 GB used + 30 GB remaining = 50 GB => 40%
  assert.ok(Math.abs(state.outerProgress - 0.4) < 1e-4);
  assert.equal(state.outerCapped, false);
});

test('150 yuan monthly spend cap marks outer ring capped and total remaining infinite', () => {
  // 60元550GB套餐: 90元超额 = 281250 MB (~274.66 GB), 总已用 830 GB 达 150 元封顶
  const state = computeTrafficGaugeState({
    packageName: '本科生60元套餐',
    usedFlow: '830 GB',
    remainingFlow: '-1 MB',
    balance: '100 元',
    consumeLimit: '不限制',
    currentCycleSpend: '90 元',
  });
  assert.equal(state.planExhausted, true);
  assert.equal(state.outerCapped, true);
  assert.equal(state.outerUnlimited, true);
  assert.equal(state.outerProgress, 1);
  assert.equal(state.totalFlowText, '无限');
  assert.equal(state.planFlowText, '0 MB');
});

test('monthly fee + consumeLimit >= 150 and monthly fee + balance >= 150 shows infinite remaining even before cap reached', () => {
  // 30元240GB套餐, 限额 120元 (>=150-30), 余额 130元 (>=150-30), 已用 290 GB (超额50GB, 未到150封顶)
  const state = computeTrafficGaugeState({
    packageName: '教师30元套餐',
    usedFlow: '290 GB',
    remainingFlow: '-1 MB',
    balance: '130 元',
    consumeLimit: '120 元',
    currentCycleSpend: '16.384 元',
  });
  assert.equal(state.planExhausted, true);
  assert.equal(state.outerUnlimited, true);
  assert.equal(state.outerCapped, false);
  assert.equal(state.totalFlowText, '无限');
  const capOverageMb = (150 - 30) / OVERAGE_RATE_YUAN_PER_MB;
  const expectedOuter = (50 * 1024) / capOverageMb;
  assert.ok(Math.abs(state.outerProgress - expectedOuter) < 1e-4);
});

test('150 yuan unlimited package uses unlimited inner ring and zero outer overage', () => {
  const state = computeTrafficGaugeState({
    packageName: '本科生150元套餐',
    packageDetail: '每月150元不限量',
    usedFlow: '420 GB',
    remainingFlow: '无限',
    balance: '20 元',
  });
  assert.equal(state.innerUnlimited, true);
  assert.equal(state.innerProgress, 1);
  assert.equal(state.outerProgress, 0);
  assert.equal(state.planFlowText, '无限');
  assert.equal(state.totalFlowText, '无限');
  assert.equal(state.defaultFlowCardMode, 'plan');
});
