export const LOG_LEVELS = [
  { value: 'debug', text: '调试' },
  { value: 'info', text: '信息' },
  { value: 'warning', text: '警告' },
  { value: 'error', text: '错误' },
] as const;

export type LogLevel = typeof LOG_LEVELS[number]['value'];
export type LogLevelFilter = 'all' | LogLevel;

const LOG_ALIASES: Readonly<Record<string, LogLevel>> = {
  trace: 'debug',
  notice: 'info',
  success: 'info',
  'info:success': 'info',
  warn: 'warning',
  err: 'error',
  fatal: 'error',
  crit: 'error',
  alert: 'error',
  emerg: 'error',
};

export function recognizedLogLevel(value: string | null | undefined): LogLevel | undefined {
  const key = value?.trim().toLowerCase() || '';
  return LOG_LEVELS.find(level => level.value === key)?.value
    ?? (Object.prototype.hasOwnProperty.call(LOG_ALIASES, key) ? LOG_ALIASES[key] : undefined);
}

export function logLevelFilter(value: string | null | undefined): LogLevelFilter {
  return recognizedLogLevel(value) ?? 'all';
}

export function logLevelLabel(value: string): string {
  return LOG_LEVELS.find(level => level.value === value)?.text ?? '全部级别';
}

export function logLevelAllows(threshold: string | null, level: string): boolean {
  return LOG_LEVELS.findIndex(option => option.value === (recognizedLogLevel(level) ?? 'info'))
    >= LOG_LEVELS.findIndex(option => option.value === (recognizedLogLevel(threshold) ?? 'info'));
}
