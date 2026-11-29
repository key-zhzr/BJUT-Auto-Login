import type { AppLogEntry } from './models.ts';
import { logLevelFilter, recognizedLogLevel, type LogLevelFilter } from './log-level.ts';

export type { AppLogEntry };

export type LogLevelType = AppLogEntry['type'];
export type LogSessionFilter = 'all' | 'current';
export type { LogLevelFilter };
export type LogSourceMode = 'local' | 'router';

export const SESSION_START_MARKER = '=== SESSION START ===';
export const DEFAULT_MAX_LOG_ENTRIES = 5000;
export const DEFAULT_SEARCH_DEBOUNCE_MS = 120;
export const DEFAULT_VIRTUAL_OVERSCAN = 12;
export const DEFAULT_PIN_THRESHOLD_PX = 48;
export const DEFAULT_SCROLL_FAB_THRESHOLD_PX = 64;

const MIN_ROW_HEIGHT_PX = 20;
const MIN_SCRUBBER_THUMB_PX = 36;
const DEFAULT_CONTENT_WIDTH_PX = 680;
const RING_COMPACT_THRESHOLD = 2048;

export interface IndexedLogEntry extends AppLogEntry {
  readonly id: number;
  readonly searchText: string;
  readonly moduleLower: string;
  readonly isSessionStart: boolean;
  readonly displayMessage: string;
}

export interface VirtualRange {
  startIndex: number;
  endIndex: number;
  firstVisible: number;
  lastVisible: number;
  topOffset: number;
  bottomOffset: number;
  totalHeight: number;
}

export interface VirtualLogsStateSummary {
  totalCount: number;
  filteredCount: number;
  hasActiveFilter: boolean;
  hasActiveSearch: boolean;
  activeQuery: string;
  activeSession: LogSessionFilter;
  activeLevel: LogLevelFilter;
  activeModule: string;
  pinnedToBottom: boolean;
  distanceFromBottom: number;
  sourceMode?: LogSourceMode;
}

export interface SelectControlLike {
  value: string;
  addEventListener: (
    event: 'change',
    callback: (event: { target?: { value?: string } } | Event) => void,
  ) => void;
  removeEventListener?: (
    event: 'change',
    callback: (event: { target?: { value?: string } } | Event) => void,
  ) => void;
}

export interface VirtualLogsModelOptions {
  maxEntries?: number;
  shouldAcceptEntry?: (entry: AppLogEntry) => boolean;
}

export interface VirtualLogsSetupOptions extends VirtualLogsModelOptions {
  logsContent?: HTMLElement | null;
  scroller?: HTMLElement | null;
  scrollButton?: HTMLElement | null;
  scrubberTrack?: HTMLElement | null;
  scrubberThumb?: HTMLElement | null;
  scrubberTooltip?: HTMLElement | null;
  searchInput?: HTMLInputElement | null;
  sessionFilter?: SelectControlLike | HTMLSelectElement | null;
  levelFilter?: SelectControlLike | HTMLSelectElement | null;
  filterCountElement?: HTMLElement | null;
  loadHistory?: () => Promise<readonly AppLogEntry[]>;
  searchDebounceMs?: number;
  overscan?: number;
  pinThresholdPx?: number;
  showScrollButtonThresholdPx?: number;
  onStateChange?: (summary: VirtualLogsStateSummary) => void;
  onModuleFilter?: (module: string) => void;
  onSourceChange?: (source: LogSourceMode) => void;
  isAnimationBusy?: () => boolean;
  whenAnimationIdle?: (callback: () => void) => void;
}

export interface AppendLogInput {
  time?: string;
  module: string;
  message: string;
  type: string;
  outcome?: 'success';
}

interface RowHeightMetrics {
  charWidthPx: number;
  lineHeightPx: number;
  rowPaddingPx: number;
  dividerExtraPx: number;
  horizontalPaddingPx: number;
}

const DEFAULT_ROW_METRICS: RowHeightMetrics = {
  charWidthPx: 7.9,
  lineHeightPx: 20.4,
  rowPaddingPx: 14,
  dividerExtraPx: 12,
  horizontalPaddingPx: 16,
};

function normalizeLogInput(entry: AppendLogInput): AppLogEntry {
  const type = recognizedLogLevel(entry.type) ?? 'info';
  const outcome = type === 'info' && (entry.outcome === 'success' || ['success', 'info:success'].includes(entry.type.trim().toLowerCase()))
    ? 'success' : undefined;
  return {
    time: entry.time || new Date().toLocaleString(),
    module: entry.module,
    message: entry.message,
    type,
    outcome,
  };
}

function indexLogEntry(entry: AppLogEntry, id: number): IndexedLogEntry {
  const isSessionStart = entry.message.includes(SESSION_START_MARKER);
  const displayMessage = isSessionStart
    ? entry.message.replace(SESSION_START_MARKER, '启动会话')
    : entry.message;
  return {
    id,
    time: entry.time,
    module: entry.module,
    message: entry.message,
    type: entry.type,
    outcome: entry.outcome,
    searchText: `${entry.time} ${entry.module} ${entry.message}`.toLowerCase(),
    moduleLower: entry.module.toLowerCase(),
    isSessionStart,
    displayMessage,
  };
}

function entriesBoundaryEqual(a: AppLogEntry, b: AppLogEntry): boolean {
  return a.time === b.time
    && a.module === b.module
    && a.message === b.message
    && a.type === b.type
    && a.outcome === b.outcome;
}

/**
 * Merges a backend snapshot (`initialLogs`) with live entries buffered before or
 * during the snapshot load, deduplicating boundary overlap in O(min(N, P)) time
 * via KMP prefix matching so duplicate identical live entries are never dropped.
 */
export function mergeLogSnapshots(
  initialLogs: readonly AppLogEntry[],
  pendingLiveEntries: readonly AppLogEntry[],
  maxEntries = DEFAULT_MAX_LOG_ENTRIES,
): AppLogEntry[] {
  const cap = Math.max(1, maxEntries);
  if (pendingLiveEntries.length === 0) {
    return initialLogs.length > cap
      ? initialLogs.slice(initialLogs.length - cap)
      : initialLogs.slice();
  }
  if (initialLogs.length === 0) {
    return pendingLiveEntries.length > cap
      ? pendingLiveEntries.slice(pendingLiveEntries.length - cap)
      : pendingLiveEntries.slice();
  }

  const m = pendingLiveEntries.length;
  const pi = new Int32Array(m);
  for (let i = 1; i < m; i += 1) {
    let q = pi[i - 1];
    while (q > 0 && !entriesBoundaryEqual(pendingLiveEntries[q], pendingLiveEntries[i])) {
      q = pi[q - 1];
    }
    if (entriesBoundaryEqual(pendingLiveEntries[q], pendingLiveEntries[i])) {
      q += 1;
    }
    pi[i] = q;
  }

  let matched = 0;
  const scanStart = Math.max(0, initialLogs.length - m);
  for (let i = scanStart; i < initialLogs.length; i += 1) {
    while (
      matched > 0
      && (matched === m || !entriesBoundaryEqual(pendingLiveEntries[matched], initialLogs[i]))
    ) {
      matched = pi[matched - 1];
    }
    if (matched < m && entriesBoundaryEqual(pendingLiveEntries[matched], initialLogs[i])) {
      matched += 1;
    }
  }

  const tailCount = m - matched;
  const total = initialLogs.length + tailCount;
  const skipFromInitial = Math.max(0, total - cap);
  const merged: AppLogEntry[] = [];

  for (let i = skipFromInitial; i < initialLogs.length; i += 1) {
    merged.push(initialLogs[i]);
  }
  const pendingStart = matched + Math.max(0, skipFromInitial - initialLogs.length);
  for (let i = pendingStart; i < pendingLiveEntries.length; i += 1) {
    merged.push(pendingLiveEntries[i]);
  }
  return merged;
}

export function estimateLogEntryHeight(
  entry: Pick<IndexedLogEntry, 'time' | 'module' | 'displayMessage' | 'isSessionStart'>,
  contentWidthPx: number,
  metrics: RowHeightMetrics = DEFAULT_ROW_METRICS,
): number {
  const usableWidth = Math.max(120, contentWidthPx - metrics.horizontalPaddingPx);
  const charsPerLine = Math.max(18, Math.floor(usableWidth / metrics.charWidthPx));
  const prefixChars = entry.time.length + entry.module.length + 6;
  const text = entry.displayMessage;

  let lines = 0;
  let segmentStart = 0;
  let isFirstSegment = true;
  for (let i = 0; i <= text.length; i += 1) {
    if (i === text.length || text.charCodeAt(i) === 10) {
      const segmentLen = (i - segmentStart) + (isFirstSegment ? prefixChars : 0);
      lines += Math.max(1, Math.ceil(segmentLen / charsPerLine));
      segmentStart = i + 1;
      isFirstSegment = false;
    }
  }
  const extra = entry.isSessionStart ? metrics.dividerExtraPx : 0;
  return Math.max(
    MIN_ROW_HEIGHT_PX,
    Math.ceil(metrics.rowPaddingPx + extra + lines * metrics.lineHeightPx),
  );
}

/**
 * Computes the virtualized window `[startIndex .. endIndex]` and spacer offsets
 * from a prefix-sum height array (`length >= totalCount + 1`).
 */
export function computeVirtualRange(
  prefixSums: ArrayLike<number>,
  totalCount: number,
  scrollTop: number,
  viewportHeight: number,
  overscan = DEFAULT_VIRTUAL_OVERSCAN,
): VirtualRange {
  if (totalCount <= 0) {
    return {
      startIndex: 0,
      endIndex: -1,
      firstVisible: 0,
      lastVisible: -1,
      topOffset: 0,
      bottomOffset: 0,
      totalHeight: 0,
    };
  }

  const totalHeight = Math.max(0, prefixSums[totalCount] ?? 0);
  const safeViewport = Math.max(1, viewportHeight);
  const maxScroll = Math.max(0, totalHeight - safeViewport);
  const clampedTop = Math.max(0, Math.min(scrollTop, maxScroll));
  const viewportBottom = clampedTop + safeViewport;

  // Binary search for first entry whose bottom edge extends past clampedTop.
  let low = 0;
  let high = totalCount - 1;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if ((prefixSums[mid + 1] ?? 0) > clampedTop) {
      high = mid;
    } else {
      low = mid + 1;
    }
  }
  const firstVisible = low;

  // Binary search for first entry whose bottom edge reaches viewportBottom.
  let bLow = firstVisible;
  let bHigh = totalCount - 1;
  while (bLow < bHigh) {
    const mid = (bLow + bHigh) >>> 1;
    if ((prefixSums[mid + 1] ?? 0) >= viewportBottom) {
      bHigh = mid;
    } else {
      bLow = mid + 1;
    }
  }
  const lastVisible = bLow;

  const safeOverscan = Math.max(0, overscan);
  const startIndex = Math.max(0, firstVisible - safeOverscan);
  const endIndex = Math.min(totalCount - 1, lastVisible + safeOverscan);
  const topOffset = Math.max(0, prefixSums[startIndex] ?? 0);
  const bottomEdge = prefixSums[endIndex + 1] ?? totalHeight;
  const bottomOffset = Math.max(0, totalHeight - bottomEdge);

  return {
    startIndex,
    endIndex,
    firstVisible,
    lastVisible,
    topOffset,
    bottomOffset,
    totalHeight,
  };
}

/**
 * Pure DOM-free state, pre-indexed cache, race-free history merger, and height prefix-sum store.
 * Exported directly so Node unit & performance tests can exercise every invariant without a DOM.
 */
export class VirtualLogModel {
  readonly maxEntries: number;
  private readonly shouldAcceptEntry?: (entry: AppLogEntry) => boolean;

  private ring: IndexedLogEntry[] = [];
  private head = 0;
  private nextEntryId = 1;
  private lastSessionStartId: number | null = null;
  private lastSessionStartIndex = -1;

  private sessionFilter: LogSessionFilter = 'all';
  private levelFilter: LogLevelFilter = 'all';
  private query = '';
  private queryLower = '';
  private moduleFilter = '';

  private filteredEntries: IndexedLogEntry[] = [];
  private pendingLiveEntries: AppLogEntry[] = [];
  private historyState: 'idle' | 'loading' | 'loaded' = 'idle';
  private clearedEpoch = 0;
  private inFlightLoad: Promise<boolean> | null = null;

  private measuredHeights = new Map<number, number>();
  private prefixSums = new Float64Array(1);
  private prefixWidth = DEFAULT_CONTENT_WIDTH_PX;
  private prefixDirtyFrom = 0;
  private rowMetrics: RowHeightMetrics = { ...DEFAULT_ROW_METRICS };

  constructor(options: VirtualLogsModelOptions = {}) {
    this.maxEntries = Math.max(1, options.maxEntries ?? DEFAULT_MAX_LOG_ENTRIES);
    this.shouldAcceptEntry = options.shouldAcceptEntry;
  }

  get totalCount(): number {
    return this.ring.length - this.head;
  }

  get filteredCount(): number {
    return this.filteredEntries.length;
  }

  getLastSessionStartIndex(): number {
    return this.lastSessionStartIndex;
  }

  getClearedEpoch(): number {
    return this.clearedEpoch;
  }

  getHistoryState(): 'idle' | 'loading' | 'loaded' {
    return this.historyState;
  }

  setRowMetrics(metrics: Partial<RowHeightMetrics>): void {
    this.rowMetrics = { ...this.rowMetrics, ...metrics };
    this.prefixDirtyFrom = 0;
  }

  private compactRingIfNeeded(): void {
    if (this.head >= RING_COMPACT_THRESHOLD || this.head >= this.maxEntries) {
      this.ring = this.ring.slice(this.head);
      this.head = 0;
    }
  }

  private matchesFilters(entry: IndexedLogEntry, logicalIndex?: number): boolean {
    if (
      this.sessionFilter === 'current'
      && this.lastSessionStartIndex >= 0
      && logicalIndex !== undefined
      && logicalIndex < this.lastSessionStartIndex
    ) {
      return false;
    }
    if (this.levelFilter !== 'all' && entry.type !== this.levelFilter) {
      return false;
    }
    if (this.moduleFilter && entry.module !== this.moduleFilter) {
      return false;
    }
    if (this.queryLower && !entry.searchText.includes(this.queryLower)) {
      return false;
    }
    return true;
  }

  private rebuildFilteredEntries(): void {
    const total = this.totalCount;
    const startLogical = this.sessionFilter === 'current' && this.lastSessionStartIndex >= 0
      ? this.lastSessionStartIndex
      : 0;

    if (
      this.levelFilter === 'all'
      && !this.moduleFilter
      && !this.queryLower
    ) {
      this.filteredEntries = startLogical === 0 && this.head === 0
        ? this.ring.slice()
        : this.ring.slice(this.head + startLogical);
    } else {
      const next: IndexedLogEntry[] = [];
      for (let i = startLogical; i < total; i += 1) {
        const entry = this.ring[this.head + i];
        if (this.levelFilter !== 'all' && entry.type !== this.levelFilter) continue;
        if (this.moduleFilter && entry.module !== this.moduleFilter) continue;
        if (this.queryLower && !entry.searchText.includes(this.queryLower)) continue;
        next.push(entry);
      }
      this.filteredEntries = next;
    }
    this.prefixDirtyFrom = 0;
  }

  private replaceRingFromRaw(entries: readonly AppLogEntry[]): void {
    const start = entries.length > this.maxEntries ? entries.length - this.maxEntries : 0;
    const count = entries.length - start;
    const nextRing = new Array<IndexedLogEntry>(count);
    let lastSessionId: number | null = null;
    let lastSessionIdx = -1;

    for (let i = 0; i < count; i += 1) {
      const raw = normalizeLogInput(entries[start + i]);
      const indexed = indexLogEntry(raw, this.nextEntryId++);
      nextRing[i] = indexed;
      if (indexed.isSessionStart) {
        lastSessionId = indexed.id;
        lastSessionIdx = i;
      }
    }

    this.ring = nextRing;
    this.head = 0;
    this.lastSessionStartId = lastSessionId;
    this.lastSessionStartIndex = lastSessionIdx;
    this.measuredHeights.clear();
    this.rebuildFilteredEntries();
  }

  setEntries(entries: readonly AppLogEntry[]): void {
    this.historyState = 'loaded';
    this.pendingLiveEntries = [];
    this.inFlightLoad = null;
    this.replaceRingFromRaw(entries);
  }

  append(input: AppendLogInput): {
    accepted: boolean;
    indexed: IndexedLogEntry | null;
    evicted: IndexedLogEntry | null;
    visibleChanged: boolean;
  } {
    const normalized = normalizeLogInput(input);
    if (this.shouldAcceptEntry && !this.shouldAcceptEntry(normalized)) {
      return { accepted: false, indexed: null, evicted: null, visibleChanged: false };
    }

    if (this.historyState !== 'loaded') {
      this.pendingLiveEntries.push(normalized);
      if (this.pendingLiveEntries.length > this.maxEntries) {
        this.pendingLiveEntries.splice(0, this.pendingLiveEntries.length - this.maxEntries);
      }
    }

    const indexed = indexLogEntry(normalized, this.nextEntryId++);
    const prevLength = this.totalCount;
    this.ring.push(indexed);

    if (indexed.isSessionStart) {
      this.lastSessionStartId = indexed.id;
      this.lastSessionStartIndex = prevLength;
    }

    let evicted: IndexedLogEntry | null = null;
    while (this.totalCount > this.maxEntries) {
      evicted = this.ring[this.head];
      (this.ring[this.head] as unknown) = undefined;
      this.head += 1;
      this.measuredHeights.delete(evicted.id);
      if (evicted.id === this.lastSessionStartId) {
        this.lastSessionStartId = null;
        this.lastSessionStartIndex = -1;
      } else if (this.lastSessionStartIndex > 0) {
        this.lastSessionStartIndex -= 1;
      }
    }
    this.compactRingIfNeeded();

    let visibleChanged = false;
    if (indexed.isSessionStart && this.sessionFilter === 'current') {
      const hadEntries = this.filteredEntries.length > 0;
      this.filteredEntries = this.matchesFilters(indexed) ? [indexed] : [];
      this.prefixDirtyFrom = 0;
      visibleChanged = hadEntries || this.filteredEntries.length > 0;
    } else {
      if (evicted && this.filteredEntries.length > 0 && this.filteredEntries[0].id === evicted.id) {
        this.filteredEntries.shift();
        this.prefixDirtyFrom = 0;
        visibleChanged = true;
      }
      if (this.matchesFilters(indexed)) {
        const prevFilteredLen = this.filteredEntries.length;
        this.filteredEntries.push(indexed);
        this.prefixDirtyFrom = Math.min(this.prefixDirtyFrom, prevFilteredLen);
        visibleChanged = true;
      }
    }

    return { accepted: true, indexed, evicted, visibleChanged };
  }

  /**
   * Race-free single-flight history loader.
   * - If `clear()` was called before loading began, refuses to resurrect stale history.
   * - If `clear()` is called while loading is in flight, discards resolved history cleanly.
   * - Otherwise merges `initialLogs` + `pendingLiveEntries` without losing or duplicating live logs.
   */
  async ensureLoaded(loader: () => Promise<readonly AppLogEntry[]>): Promise<boolean> {
    if (this.clearedEpoch > 0 || this.historyState === 'loaded') {
      return false;
    }
    if (this.inFlightLoad) {
      return this.inFlightLoad;
    }

    const startEpoch = this.clearedEpoch;
    this.historyState = 'loading';

    let task!: Promise<boolean>;
    task = (async (): Promise<boolean> => {
      try {
        const initialLogs = (await loader()).map(normalizeLogInput);
        if (this.clearedEpoch !== startEpoch) {
          return false;
        }
        const acceptedInitial = this.shouldAcceptEntry
          ? initialLogs.filter(this.shouldAcceptEntry)
          : initialLogs;
        const merged = mergeLogSnapshots(
          acceptedInitial,
          this.pendingLiveEntries,
          this.maxEntries,
        );
        this.pendingLiveEntries = [];
        this.historyState = 'loaded';
        this.replaceRingFromRaw(merged);
        return true;
      } catch (error) {
        if (this.clearedEpoch === startEpoch) {
          this.historyState = 'idle';
        }
        throw error;
      } finally {
        if (this.inFlightLoad === task) {
          this.inFlightLoad = null;
        }
      }
    })();

    this.inFlightLoad = task;
    return task;
  }

  clear(): void {
    this.clearedEpoch += 1;
    this.inFlightLoad = null;
    this.historyState = 'loaded';
    this.pendingLiveEntries = [];
    this.ring = [];
    this.head = 0;
    this.lastSessionStartId = null;
    this.lastSessionStartIndex = -1;
    this.filteredEntries = [];
    this.measuredHeights.clear();
    this.prefixSums = new Float64Array(1);
    this.prefixDirtyFrom = 0;
  }

  setQuery(query: string): boolean {
    const normalized = query.trim();
    const lower = normalized.toLowerCase();
    if (normalized === this.query && lower === this.queryLower) {
      return false;
    }
    this.query = normalized;
    this.queryLower = lower;
    this.rebuildFilteredEntries();
    return true;
  }

  setSession(session: LogSessionFilter): boolean {
    if (session === this.sessionFilter) return false;
    this.sessionFilter = session;
    this.rebuildFilteredEntries();
    return true;
  }

  setLevel(level: LogLevelFilter): boolean {
    if (level === this.levelFilter) return false;
    this.levelFilter = level;
    this.rebuildFilteredEntries();
    return true;
  }

  setModuleFilter(module: string): boolean {
    const normalized = module.trim();
    if (normalized === this.moduleFilter) return false;
    this.moduleFilter = normalized;
    this.rebuildFilteredEntries();
    return true;
  }

  getEntries(): readonly IndexedLogEntry[] {
    return this.head === 0 ? this.ring.slice() : this.ring.slice(this.head);
  }

  getFilteredEntries(): readonly IndexedLogEntry[] {
    return this.filteredEntries;
  }

  getFilteredEntry(filteredIndex: number): IndexedLogEntry | null {
    if (filteredIndex < 0 || filteredIndex >= this.filteredEntries.length) {
      return null;
    }
    return this.filteredEntries[filteredIndex];
  }

  formatFilteredLogsText(): string {
    if (this.filteredEntries.length === 0) return '';
    const lines = new Array<string>(this.filteredEntries.length);
    for (let i = 0; i < this.filteredEntries.length; i += 1) {
      const item = this.filteredEntries[i];
      const level = item.outcome === 'success' ? 'info:success' : item.type;
      lines[i] = `[${item.time}] [${level}] [${item.module}] ${item.displayMessage}`;
    }
    return lines.join('\n');
  }

  invalidateMeasuredHeights(): void {
    if (this.measuredHeights.size === 0) return;
    this.measuredHeights.clear();
    this.prefixDirtyFrom = 0;
  }

  setMeasuredHeight(entryId: number, height: number, filteredIndexHint?: number): boolean {
    if (!Number.isFinite(height) || height <= 0) return false;
    const clamped = Math.max(MIN_ROW_HEIGHT_PX, Math.round(height * 10) / 10);
    const prev = this.measuredHeights.get(entryId);
    if (prev !== undefined && Math.abs(prev - clamped) < 0.25) {
      return false;
    }
    this.measuredHeights.set(entryId, clamped);
    if (filteredIndexHint !== undefined && filteredIndexHint >= 0) {
      this.prefixDirtyFrom = Math.min(this.prefixDirtyFrom, filteredIndexHint);
    } else {
      this.prefixDirtyFrom = 0;
    }
    return true;
  }

  getPrefixSums(contentWidthPx: number): Float64Array {
    const safeWidth = Math.max(120, Math.round(contentWidthPx || DEFAULT_CONTENT_WIDTH_PX));
    if (Math.abs(safeWidth - this.prefixWidth) > 1) {
      this.prefixWidth = safeWidth;
      this.measuredHeights.clear();
      this.prefixDirtyFrom = 0;
    }

    const count = this.filteredEntries.length;
    const neededLength = count + 1;
    if (this.prefixSums.length < neededLength) {
      const grown = new Float64Array(neededLength);
      const preserveCount = Math.min(this.prefixSums.length, this.prefixDirtyFrom + 1);
      if (preserveCount > 0) {
        grown.set(this.prefixSums.subarray(0, preserveCount), 0);
      }
      this.prefixSums = grown;
    }

    if (count === 0) {
      this.prefixSums[0] = 0;
      this.prefixDirtyFrom = 0;
      return this.prefixSums;
    }

    const start = Math.max(0, Math.min(this.prefixDirtyFrom, count));
    if (start === 0) {
      this.prefixSums[0] = 0;
    }
    for (let i = start; i < count; i += 1) {
      const entry = this.filteredEntries[i];
      const h = this.measuredHeights.get(entry.id)
        ?? estimateLogEntryHeight(entry, safeWidth, this.rowMetrics);
      this.prefixSums[i + 1] = this.prefixSums[i] + h;
    }
    this.prefixDirtyFrom = count;
    return this.prefixSums;
  }

  computeRange(
    scrollTop: number,
    viewportHeight: number,
    contentWidthPx: number,
    overscan = DEFAULT_VIRTUAL_OVERSCAN,
  ): VirtualRange {
    const count = this.filteredEntries.length;
    const prefix = this.getPrefixSums(contentWidthPx);
    return computeVirtualRange(prefix, count, scrollTop, viewportHeight, overscan);
  }

  getAnchorForScrollTop(
    scrollTop: number,
    contentWidthPx: number,
  ): { index: number; offset: number } | null {
    const count = this.filteredEntries.length;
    if (count === 0) return null;
    const prefix = this.getPrefixSums(contentWidthPx);
    const total = prefix[count];
    const clampedTop = Math.max(0, Math.min(scrollTop, Math.max(0, total - 1)));
    let low = 0;
    let high = count - 1;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (prefix[mid + 1] > clampedTop) {
        high = mid;
      } else {
        low = mid + 1;
      }
    }
    return {
      index: low,
      offset: clampedTop - prefix[low],
    };
  }

  getEntryAtOffset(offsetPx: number, contentWidthPx: number): IndexedLogEntry | null {
    const anchor = this.getAnchorForScrollTop(offsetPx, contentWidthPx);
    return anchor ? (this.filteredEntries[anchor.index] ?? null) : null;
  }

  getScrollTopForAnchor(
    anchor: { index: number; offset: number },
    contentWidthPx: number,
  ): number {
    const count = this.filteredEntries.length;
    if (count === 0) return 0;
    const prefix = this.getPrefixSums(contentWidthPx);
    const idx = Math.max(0, Math.min(anchor.index, count - 1));
    return Math.max(0, prefix[idx] + anchor.offset);
  }

  getSummary(pinnedToBottom = true, distanceFromBottom = 0): VirtualLogsStateSummary {
    return {
      totalCount: this.totalCount,
      filteredCount: this.filteredEntries.length,
      hasActiveFilter:
        this.sessionFilter !== 'all'
        || this.levelFilter !== 'all'
        || this.moduleFilter !== '',
      hasActiveSearch: this.query !== '',
      activeQuery: this.query,
      activeSession: this.sessionFilter,
      activeLevel: this.levelFilter,
      activeModule: this.moduleFilter,
      pinnedToBottom,
      distanceFromBottom,
    };
  }
}

function normalizeSessionValue(value: string | undefined | null): LogSessionFilter {
  return value === 'current' ? 'current' : 'all';
}

export function formatScrubberTimestamp(rawTime: string): string {
  const trimmed = rawTime.trim();
  if (!trimmed) return '--:--:--';
  const normalized = trimmed
    .replace(/^(\d{4})[/.](\d{1,2})[/.](\d{1,2})/, (_, y: string, m: string, d: string) =>
      `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`)
    .replace('T', ' ')
    .replace(/(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/, '');
  const ymdHms = normalized.match(/\d{4}-\d{2}-\d{2}\s+\d{1,2}:\d{2}:\d{2}/);
  if (ymdHms) return ymdHms[0];
  const hms = normalized.match(/\d{1,2}:\d{2}:\d{2}/);
  return hms ? normalized : trimmed;
}

const SYSLOG_MONTHS: Record<string, string> = {
  Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06',
  Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12',
};

function inferRouterLogLevel(line: string, module: string): string {
  const text = `${module} ${line}`.toLowerCase();
  if (/\b(error|err|fail|failed|fatal|crit|alert|emerg|timeout|timed out)\b/.test(text) || /失败|错误|异常|超时/.test(text)) {
    return 'error';
  }
  if (/\b(debug|trace)\b/.test(text)) {
    return 'debug';
  }
  if (/\b(warn|warning)\b/.test(text) || /警告|告警/.test(text)) {
    return 'warning';
  }
  if (/\b(success|connected|online|logged in|authenticated|ready|ok)\b/.test(text) || /成功|已连接|上线|已登录/.test(text)) {
    return 'success';
  }
  return 'info';
}

export function parseRouterLogLines(text: string): AppLogEntry[] {
  const lines = text.split(/\r?\n/);
  const entries: AppLogEntry[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    let time = '';
    let module = '路由器';
    let message = line;

    const bracketIso = line.match(
      /^\[(\d{4}[-/]\d{1,2}[-/]\d{1,2}[T\s]\d{1,2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)\]\s*(?:\[([^\]]+)\]\s*)?(.*)$/,
    );
    if (bracketIso) {
      time = formatScrubberTimestamp(bracketIso[1]);
      module = (bracketIso[2] || '路由器').trim();
      message = (bracketIso[3] || '').trim() || line;
    } else {
      const bareIso = line.match(
        /^(\d{4}[-/]\d{1,2}[-/]\d{1,2}[T\s]\d{1,2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)\s+(?:\[([^\]]+)\]\s*)?(.*)$/,
      );
      if (bareIso) {
        time = formatScrubberTimestamp(bareIso[1]);
        module = (bareIso[2] || '路由器').trim();
        message = (bareIso[3] || '').trim() || line;
      } else {
        const syslogFull = line.match(
          /^(?:[A-Z][a-z]{2}\s+)?([A-Z][a-z]{2})\s+(\d{1,2})\s+(\d{2}:\d{2}:\d{2})(?:\s+(\d{4}))?(?:\s+\S+)?\s+([A-Za-z0-9_.-]+)(?:\[\d+\])?:\s*(.*)$/,
        );
        if (syslogFull) {
          const mon = SYSLOG_MONTHS[syslogFull[1]] || '01';
          const day = syslogFull[2].padStart(2, '0');
          const year = syslogFull[4] || String(new Date().getFullYear());
          time = `${year}-${mon}-${day} ${syslogFull[3]}`;
          module = syslogFull[5];
          message = (syslogFull[6] || '').trim() || line;
        } else {
          const shortBracket = line.match(/^\[([^\]]+)\]\s*(?:\[([^\]]+)\]\s*)?(.*)$/);
          if (shortBracket) {
            time = formatScrubberTimestamp(shortBracket[1]);
            module = (shortBracket[2] || '路由器').trim();
            message = (shortBracket[3] || '').trim() || line;
          }
        }
      }
    }

    const syslogSeverity = line.match(/\b[a-z][a-z0-9]*\.(\w+)\s+(?=[\w.-]+(?:\[\d+\])?:)/i)?.[1];
    const taggedSeverity = message.match(/^\[([a-z:]+)\]\s+/i)?.[1];
    const explicit = recognizedLogLevel(syslogSeverity) ? syslogSeverity : recognizedLogLevel(taggedSeverity) ? taggedSeverity : undefined;
    if (taggedSeverity && recognizedLogLevel(taggedSeverity)) message = message.replace(/^\[[^\]]+\]\s+/, '');
    const inferred = inferRouterLogLevel(message, module);
    const type = explicit ?? inferred;
    entries.push(normalizeLogInput({
      time: time || '--:--:--',
      module,
      message,
      type,
      outcome: inferred === 'success' ? 'success' : undefined,
    }));
  }
  return entries;
}

/**
 * Cross-platform DOM virtual list controller for `#logs`.
 * Works on Desktop (macOS/Windows/Linux) and Android WebView with:
 * - 5,000-entry O(1) ring cache + pre-indexed filtering + 120ms debounced search
 * - Dual local + router log models in one full-screen viewport
 * - Race-free single-flight lazy loading + live event boundary merge + clear() guard
 * - Variable-height virtual DOM spacers + ResizeObserver measurement + zero-jitter anchoring
 * - Padding-aware header/bottom-dock scroll boundaries + interactive timestamp scrubber
 * - Coalesced RAF batch rendering + sticky bottom auto-scroll + floating `#btn-scroll-logs` capsule
 */
export class VirtualLogsController {
  private readonly localModel: VirtualLogModel;
  private readonly routerModel: VirtualLogModel;
  private options: VirtualLogsSetupOptions;
  private sourceMode: LogSourceMode = 'local';
  private sourceScrollState: Record<LogSourceMode, { scrollTop: number; pinnedToBottom: boolean; initialized: boolean }> = {
    local: { scrollTop: 0, pinnedToBottom: true, initialized: false },
    router: { scrollTop: 0, pinnedToBottom: true, initialized: false },
  };

  private logsContent: HTMLElement | null = null;
  private scroller: HTMLElement | null = null;
  private scrollButton: HTMLElement | null = null;
  private scrubberTrack: HTMLElement | null = null;
  private scrubberThumb: HTMLElement | null = null;
  private scrubberTooltip: HTMLElement | null = null;
  private searchInput: HTMLInputElement | null = null;
  private sessionFilter: SelectControlLike | HTMLSelectElement | null = null;
  private levelFilter: SelectControlLike | HTMLSelectElement | null = null;
  private filterCountElement: HTMLElement | null = null;

  private topSpacer: HTMLDivElement | null = null;
  private bottomSpacer: HTMLDivElement | null = null;
  private mountedRows = new Map<number, HTMLDivElement>();
  private recycledPool: HTMLDivElement[] = [];

  private searchDebounceMs: number;
  private overscan: number;
  private pinThresholdPx: number;
  private showScrollButtonThresholdPx: number;

  private active = false;
  private dirty = false;
  private destroyed = false;
  private pinnedToBottom = true;
  private needsInitialBottomSnap = true;
  private lastObservedScrollTop = 0;
  private lastContentWidth = DEFAULT_CONTENT_WIDTH_PX;
  private lastViewportHeight = 520;
  private lastPaddingTop = 0;
  private lastPaddingBottom = 0;
  private lastClearanceKey = '';
  private lastUserScrollIntentAt = 0;
  private programmaticScrollUntil = 0;
  private lastRenderedSignature = '';
  private lastRangeStart = 0;
  private lastRangeEnd = -1;
  private lastTypographyKey = '';
  private navIdleDeferred = false;
  private pendingNavIdleTasks: Array<() => void> = [];

  private isScrubbing = false;
  private scrubberPointerId: number | null = null;
  private scrubberGrabOffset = 0;
  private scrubberThumbTop = 0;
  private scrubberThumbHeight = MIN_SCRUBBER_THUMB_PX;
  private scrollIdleTimer: number | null = null;
  private tooltipHideTimer: number | null = null;

  private renderFrame: number | null = null;
  private scrollSyncFrame: number | null = null;
  private searchTimer: number | null = null;
  private scrollSettleTimer: number | null = null;
  private fabHideTimer: number | null = null;
  private fabVisibleState: boolean | null = null;

  private containerResizeObserver: ResizeObserver | null = null;
  private rowResizeObserver: ResizeObserver | null = null;

  private cleanupCallbacks: (() => void)[] = [];

  constructor(options: VirtualLogsSetupOptions = {}) {
    this.options = { ...options };
    this.localModel = new VirtualLogModel({
      maxEntries: options.maxEntries,
      shouldAcceptEntry: options.shouldAcceptEntry,
    });
    this.routerModel = new VirtualLogModel({
      maxEntries: options.maxEntries,
    });
    this.searchDebounceMs = options.searchDebounceMs ?? DEFAULT_SEARCH_DEBOUNCE_MS;
    this.overscan = options.overscan ?? DEFAULT_VIRTUAL_OVERSCAN;
    this.pinThresholdPx = options.pinThresholdPx ?? DEFAULT_PIN_THRESHOLD_PX;
    this.showScrollButtonThresholdPx = options.showScrollButtonThresholdPx ?? DEFAULT_SCROLL_FAB_THRESHOLD_PX;
  }

  private get model(): VirtualLogModel {
    return this.sourceMode === 'router' ? this.routerModel : this.localModel;
  }

  getSourceMode(): LogSourceMode {
    return this.sourceMode;
  }

  setup(options: VirtualLogsSetupOptions = {}): void {
    this.teardownDomBindings();
    this.destroyed = false;
    this.options = { ...this.options, ...options };
    this.searchDebounceMs = this.options.searchDebounceMs ?? DEFAULT_SEARCH_DEBOUNCE_MS;
    this.overscan = this.options.overscan ?? DEFAULT_VIRTUAL_OVERSCAN;
    this.pinThresholdPx = this.options.pinThresholdPx ?? DEFAULT_PIN_THRESHOLD_PX;
    this.showScrollButtonThresholdPx = this.options.showScrollButtonThresholdPx ?? DEFAULT_SCROLL_FAB_THRESHOLD_PX;

    const doc = typeof document !== 'undefined' ? document : null;
    this.logsContent = this.options.logsContent ?? doc?.getElementById('logs-content') ?? null;
    this.scroller = this.options.scroller
      ?? this.logsContent?.closest<HTMLElement>('.logs-container')
      ?? this.logsContent?.parentElement
      ?? null;
    this.scrollButton = this.options.scrollButton ?? doc?.getElementById('btn-scroll-logs') ?? null;
    this.scrubberTrack = this.options.scrubberTrack ?? doc?.getElementById('logs-scrubber-track') ?? null;
    this.scrubberThumb = this.options.scrubberThumb ?? doc?.getElementById('logs-scrubber-thumb') ?? null;
    this.scrubberTooltip = this.options.scrubberTooltip ?? doc?.getElementById('logs-scrubber-tooltip') ?? null;
    this.searchInput = this.options.searchInput ?? (doc?.getElementById('log-search') as HTMLInputElement | null) ?? null;
    this.sessionFilter = this.options.sessionFilter ?? null;
    this.levelFilter = this.options.levelFilter ?? null;
    this.filterCountElement = this.options.filterCountElement ?? doc?.getElementById('log-filter-count') ?? null;

    if (this.searchInput) {
      const q = this.searchInput.value || '';
      this.localModel.setQuery(q);
      this.routerModel.setQuery(q);
    }
    if (this.sessionFilter) {
      this.localModel.setSession(normalizeSessionValue(this.sessionFilter.value));
    }
    if (this.levelFilter) {
      const lvl = logLevelFilter(this.levelFilter.value);
      this.localModel.setLevel(lvl);
      this.routerModel.setLevel(lvl);
    }

    this.bindEvents();
    this.syncClearanceMetrics();
    this.readRowTypographyMetrics();
    this.updateViewportMetrics();
    this.updateCountBadge();
    this.syncScrollButton(true);
    this.syncScrubber();
    this.notifyStateChange();

    if (this.active) {
      this.dirty = true;
      this.renderNow();
    }
  }

  private now(): number {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  private scheduleRaf(cb: () => void): number {
    if (typeof requestAnimationFrame === 'function') {
      return requestAnimationFrame(cb);
    }
    return setTimeout(cb, 0) as unknown as number;
  }

  private cancelRaf(id: number | null): void {
    if (id === null) return;
    if (typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(id);
    } else {
      clearTimeout(id);
    }
  }

  private setTimeoutSafe(cb: () => void, ms: number): number {
    if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
      return window.setTimeout(cb, ms);
    }
    return setTimeout(cb, ms) as unknown as number;
  }

  private clearTimeoutSafe(id: number | null): void {
    if (id === null) return;
    if (typeof window !== 'undefined' && typeof window.clearTimeout === 'function') {
      window.clearTimeout(id);
    } else {
      clearTimeout(id);
    }
  }

  private getContentPadding(): { top: number; bottom: number } {
    if (!this.logsContent || typeof getComputedStyle !== 'function') {
      return { top: this.lastPaddingTop, bottom: this.lastPaddingBottom };
    }
    const style = getComputedStyle(this.logsContent);
    const top = Math.max(0, Number.parseFloat(style.paddingTop) || 0);
    const bottom = Math.max(0, Number.parseFloat(style.paddingBottom) || 0);
    this.lastPaddingTop = top;
    this.lastPaddingBottom = bottom;
    return { top, bottom };
  }

  private syncClearanceMetrics(): boolean {
    if (!this.logsContent || !this.scroller || typeof document === 'undefined') return false;
    const logsRoot = this.logsContent.closest<HTMLElement>('#logs');
    if (!logsRoot || (!this.active && !logsRoot.classList.contains('active') && !logsRoot.classList.contains('page-prewarm'))) return false;
    const scrollerRect = this.scroller.getBoundingClientRect();
    if (scrollerRect.height <= 0) return false;

    const headerEl = logsRoot.querySelector<HTMLElement>(':scope > .page-header');
    const headerRect = headerEl?.getBoundingClientRect();
    let headerClearance = 0;
    if (headerRect && headerRect.height > 0) {
      headerClearance = Math.ceil(Math.max(48, headerRect.bottom - scrollerRect.top + 8));
    }

    let dockClearance = 20;
    const isDesktop = document.body.classList.contains('is-desktop');
    const keyboardOpen = document.body.classList.contains('keyboard-open')
      || document.documentElement.classList.contains('keyboard-open');
    const navEl = document.getElementById('nav');
    if (!isDesktop && !keyboardOpen && navEl) {
      const navStyle = typeof getComputedStyle === 'function' ? getComputedStyle(navEl) : null;
      const navVisible = navStyle ? navStyle.display !== 'none' && navStyle.visibility !== 'hidden' : true;
      const navRect = navVisible ? navEl.getBoundingClientRect() : null;
      if (navRect && navRect.height > 0 && navRect.top >= scrollerRect.top && navRect.top <= scrollerRect.bottom + 24) {
        dockClearance = Math.ceil(Math.max(20, scrollerRect.bottom - navRect.top + 14));
      }
    }

    const nextKey = `${headerClearance}:${dockClearance}`;
    if (nextKey === this.lastClearanceKey) return false;
    this.lastClearanceKey = nextKey;

    if (headerClearance > 0) {
      logsRoot.style.setProperty('--logs-header-clearance', `${headerClearance}px`);
    }
    logsRoot.style.setProperty('--logs-dock-clearance', `${dockClearance}px`);
    this.getContentPadding();
    return true;
  }

  private readRowTypographyMetrics(): void {
    if (!this.logsContent || typeof getComputedStyle !== 'function') return;
    const style = getComputedStyle(this.logsContent);
    const fontSize = Number.parseFloat(style.fontSize);
    const lineHeightRaw = Number.parseFloat(style.lineHeight);
    if (Number.isFinite(fontSize) && fontSize > 0) {
      const lineHeightPx = Number.isFinite(lineHeightRaw) && lineHeightRaw > 0
        ? lineHeightRaw
        : fontSize * 1.5;
      const paddingLeft = Number.parseFloat(style.paddingLeft) || 0;
      const paddingRight = Number.parseFloat(style.paddingRight) || 0;
      const key = `${fontSize.toFixed(2)}:${lineHeightPx.toFixed(2)}:${paddingLeft.toFixed(1)}:${paddingRight.toFixed(1)}`;
      if (key === this.lastTypographyKey) return;
      this.lastTypographyKey = key;
      const metrics = {
        charWidthPx: Math.max(5.5, fontSize * 0.6),
        lineHeightPx,
        horizontalPaddingPx: Math.max(16, paddingLeft + paddingRight),
      };
      this.localModel.setRowMetrics(metrics);
      this.routerModel.setRowMetrics(metrics);
    }
  }

  private isAndroidNavBusy(): boolean {
    if (typeof document === 'undefined' || !document.body?.classList.contains('is-android')) {
      return false;
    }
    const main = document.getElementById('main-content');
    return Boolean(
      main?.classList.contains('is-page-sliding')
      || main?.classList.contains('is-nav-settling')
      || this.options.isAnimationBusy?.(),
    );
  }

  private deferUntilNavIdle(task: () => void): void {
    this.pendingNavIdleTasks.push(task);
    if (this.navIdleDeferred) return;
    this.navIdleDeferred = true;
    const flush = () => {
      this.navIdleDeferred = false;
      if (this.destroyed) {
        this.pendingNavIdleTasks = [];
        return;
      }
      if (this.isAndroidNavBusy()) {
        const queued = this.pendingNavIdleTasks.splice(0);
        for (const fn of queued) this.pendingNavIdleTasks.push(fn);
        if (this.options.whenAnimationIdle) {
          this.navIdleDeferred = true;
          this.options.whenAnimationIdle(flush);
        }
        return;
      }
      const tasks = this.pendingNavIdleTasks.splice(0, this.pendingNavIdleTasks.length);
      for (const fn of tasks) fn();
    };
    if (this.options.whenAnimationIdle) {
      this.options.whenAnimationIdle(flush);
    } else {
      this.scheduleRaf(flush);
    }
  }

  private updateViewportMetrics(): { widthChanged: boolean; heightChanged: boolean } {
    this.syncClearanceMetrics();
    const pad = this.getContentPadding();
    let horizontalPad = 0;
    if (this.logsContent && typeof getComputedStyle === 'function') {
      const style = getComputedStyle(this.logsContent);
      horizontalPad = (Number.parseFloat(style.paddingLeft) || 0) + (Number.parseFloat(style.paddingRight) || 0);
    }
    const rawContentWidth = this.logsContent?.clientWidth
      || this.scroller?.clientWidth
      || this.lastContentWidth
      || DEFAULT_CONTENT_WIDTH_PX;
    const contentWidth = Math.max(180, rawContentWidth - horizontalPad);
    const viewportHeight = this.scroller?.clientHeight
      || this.lastViewportHeight
      || 520;

    const widthChanged = contentWidth > 0 && Math.abs(contentWidth - this.lastContentWidth) > 1;
    const heightChanged = viewportHeight > 0 && Math.abs(viewportHeight - this.lastViewportHeight) > 1;

    if (widthChanged) {
      this.lastContentWidth = contentWidth;
      this.localModel.invalidateMeasuredHeights();
      this.routerModel.invalidateMeasuredHeights();
    }
    if (viewportHeight > 0) {
      this.lastViewportHeight = viewportHeight;
    }
    void pad;
    return { widthChanged, heightChanged };
  }

  private bindEvents(): void {
    if (this.scroller) {
      const scroller = this.scroller;
      const onScroll = () => {
        if (this.destroyed) return;
        const currentTop = scroller.scrollTop;
        const distance = this.computeDistanceFromBottom();
        const now = this.now();
        const scrolledUp = currentTop < this.lastObservedScrollTop - 1.5;
        const userIntentRecent = this.lastUserScrollIntentAt > 0 && now - this.lastUserScrollIntentAt < 650;

        if (distance <= this.pinThresholdPx) {
          this.pinnedToBottom = true;
        } else if (scrolledUp || (now > this.programmaticScrollUntil && userIntentRecent)) {
          this.pinnedToBottom = false;
        }
        this.lastObservedScrollTop = currentTop;
        this.markScrubberScrolling();

        if (this.scrollSyncFrame === null) {
          this.scrollSyncFrame = this.scheduleRaf(() => {
            this.scrollSyncFrame = null;
            if (this.destroyed) return;
            this.syncScrollButton();
            this.syncScrubber();
            if (this.active) {
              this.renderWindowOnly();
            }
          });
        }
      };

      const markUserIntent = () => {
        this.lastUserScrollIntentAt = this.now();
      };

      const onKeyDown = (event: KeyboardEvent) => {
        if (['ArrowUp', 'PageUp', 'Home', 'ArrowDown', 'PageDown', 'End', ' '].includes(event.key)) {
          markUserIntent();
        }
      };

      scroller.addEventListener('scroll', onScroll, { passive: true });
      scroller.addEventListener('wheel', markUserIntent, { passive: true });
      scroller.addEventListener('touchstart', markUserIntent, { passive: true });
      scroller.addEventListener('pointerdown', markUserIntent, { passive: true });
      scroller.addEventListener('keydown', onKeyDown, { passive: true });

      this.cleanupCallbacks.push(() => {
        scroller.removeEventListener('scroll', onScroll);
        scroller.removeEventListener('wheel', markUserIntent);
        scroller.removeEventListener('touchstart', markUserIntent);
        scroller.removeEventListener('pointerdown', markUserIntent);
        scroller.removeEventListener('keydown', onKeyDown);
      });
    }

    this.bindScrubberEvents();

    if (this.searchInput) {
      const input = this.searchInput;
      const onInput = () => {
        if (this.destroyed) return;
        // User typing or clearing the search box overrides any exact module filter.
        this.localModel.setModuleFilter('');
        this.routerModel.setModuleFilter('');
        this.setQuery(input.value);
      };
      const onKeyDown = (event: KeyboardEvent) => {
        if (this.destroyed) return;
        if (event.key === 'Enter') {
          this.localModel.setModuleFilter('');
          this.routerModel.setModuleFilter('');
          this.setQuery(input.value, { immediate: true });
        }
      };
      const onSearch = () => {
        if (this.destroyed) return;
        if (!input.value) {
          this.localModel.setModuleFilter('');
          this.routerModel.setModuleFilter('');
          this.setQuery('', { immediate: true });
        }
      };
      input.addEventListener('input', onInput);
      input.addEventListener('keydown', onKeyDown);
      input.addEventListener('search', onSearch);
      this.cleanupCallbacks.push(() => {
        input.removeEventListener('input', onInput);
        input.removeEventListener('keydown', onKeyDown);
        input.removeEventListener('search', onSearch);
      });
    }

    if (this.sessionFilter) {
      const ctrl = this.sessionFilter;
      const onChange = (event: { target?: { value?: string } } | Event) => {
        if (this.destroyed) return;
        const target = event && 'target' in event ? (event.target as { value?: string } | null) : null;
        this.setSession(normalizeSessionValue(target?.value ?? ctrl.value));
      };
      ctrl.addEventListener('change', onChange);
      if (ctrl.removeEventListener) {
        this.cleanupCallbacks.push(() => ctrl.removeEventListener?.('change', onChange));
      }
    }

    if (this.levelFilter) {
      const ctrl = this.levelFilter;
      const onChange = (event: { target?: { value?: string } } | Event) => {
        if (this.destroyed) return;
        const target = event && 'target' in event ? (event.target as { value?: string } | null) : null;
        this.setLevel(logLevelFilter(target?.value ?? ctrl.value));
      };
      ctrl.addEventListener('change', onChange);
      if (ctrl.removeEventListener) {
        this.cleanupCallbacks.push(() => ctrl.removeEventListener?.('change', onChange));
      }
    }

    if (this.scrollButton) {
      const button = this.scrollButton;
      const onClick = () => {
        if (this.destroyed) return;
        this.scrollToBottom({ behavior: 'smooth' });
      };
      button.addEventListener('click', onClick);
      this.cleanupCallbacks.push(() => button.removeEventListener('click', onClick));
    }

    if (typeof window !== 'undefined') {
      const onClearanceSync = () => {
        if (this.destroyed || !this.active) return;
        if (this.isAndroidNavBusy()) {
          this.deferUntilNavIdle(onClearanceSync);
          return;
        }
        if (this.syncClearanceMetrics()) {
          this.dirty = true;
          this.scheduleRender();
        } else {
          this.syncScrubber();
        }
      };
      window.addEventListener('bjut-safe-area-change', onClearanceSync);
      window.addEventListener('bjut-page-scroll-sync', onClearanceSync);
      window.addEventListener('resize', onClearanceSync, { passive: true });
      window.visualViewport?.addEventListener('resize', onClearanceSync, { passive: true });
      this.cleanupCallbacks.push(() => {
        window.removeEventListener('bjut-safe-area-change', onClearanceSync);
        window.removeEventListener('bjut-page-scroll-sync', onClearanceSync);
        window.removeEventListener('resize', onClearanceSync);
        window.visualViewport?.removeEventListener('resize', onClearanceSync);
      });
    }

    if (typeof ResizeObserver !== 'undefined') {
      const target = this.scroller ?? this.logsContent;
      if (target) {
        const handleContainerResize = () => {
          if (this.destroyed || !this.active) return;
          if (this.isAndroidNavBusy()) {
            this.deferUntilNavIdle(handleContainerResize);
            return;
          }
          const clearanceChanged = this.syncClearanceMetrics();
          const { widthChanged, heightChanged } = this.updateViewportMetrics();
          if (widthChanged || heightChanged || clearanceChanged) {
            this.dirty = true;
            this.scheduleRender();
          } else {
            this.syncScrubber();
          }
        };
        this.containerResizeObserver = new ResizeObserver(handleContainerResize);
        this.containerResizeObserver.observe(target);
        const logsRoot = this.logsContent?.closest<HTMLElement>('#logs');
        const headerEl = logsRoot?.querySelector<HTMLElement>(':scope > .page-header');
        if (headerEl) this.containerResizeObserver.observe(headerEl);
        const navEl = typeof document !== 'undefined' ? document.getElementById('nav') : null;
        if (navEl) this.containerResizeObserver.observe(navEl);
      }

      this.rowResizeObserver = new ResizeObserver(entries => {
        if (this.destroyed || !this.active) return;
        if (this.isAndroidNavBusy()) {
          this.deferUntilNavIdle(() => {
            if (!this.destroyed && this.active) {
              this.dirty = true;
              this.scheduleRender();
            }
          });
          return;
        }
        const padTop = this.getContentPadding().top;
        let anyChanged = false;
        const anchor = !this.pinnedToBottom && this.scroller && this.scroller.scrollTop >= padTop
          ? this.model.getAnchorForScrollTop(this.scroller.scrollTop - padTop, this.lastContentWidth)
          : null;

        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          if (el.dataset.logSource !== this.sourceMode) continue;
          const logId = Number(el.dataset.logId);
          const logIdx = Number(el.dataset.logIndex);
          if (!Number.isFinite(logId)) continue;
          const h = entry.borderBoxSize?.[0]?.blockSize ?? el.getBoundingClientRect().height;
          if (h > 0 && this.model.setMeasuredHeight(logId, h, Number.isFinite(logIdx) ? logIdx : undefined)) {
            anyChanged = true;
          }
        }
        if (anyChanged) {
          this.reconcileScrollAndSpacersAfterMeasure(anchor);
        }
      });
    }
  }

  private bindScrubberEvents(): void {
    const track = this.scrubberTrack;
    if (!track || !this.scroller) return;
    const scroller = this.scroller;

    const applyPointerScrub = (clientY: number) => {
      if (this.destroyed || !this.scroller) return;
      const trackRect = track.getBoundingClientRect();
      const trackHeight = trackRect.height;
      const thumbH = this.scrubberThumbHeight;
      const travel = Math.max(1, trackHeight - thumbH);
      const localY = clientY - trackRect.top - this.scrubberGrabOffset;
      const nextThumbTop = Math.max(0, Math.min(travel, localY));
      const ratio = travel > 0 ? nextThumbTop / travel : 0;

      const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      const nextScrollTop = ratio * maxScroll;

      this.lastUserScrollIntentAt = this.now();
      this.programmaticScrollUntil = 0;
      this.pinnedToBottom = maxScroll - nextScrollTop <= this.pinThresholdPx;
      scroller.scrollTop = nextScrollTop;
      this.lastObservedScrollTop = scroller.scrollTop;

      this.renderWindowOnly();
      this.syncScrollButton();
      this.updateScrubberGeometry(nextThumbTop);
      this.updateScrubberTooltip(ratio, nextThumbTop);
    };

    const stopScrub = () => {
      if (!this.isScrubbing) return;
      this.isScrubbing = false;
      this.scrubberPointerId = null;
      track.classList.remove('is-dragging');
      this.hideScrubberTooltip();
    };

    const onPointerDown = (event: PointerEvent) => {
      if (this.destroyed || event.button > 0) return;
      const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      if (maxScroll <= 1 || this.model.filteredCount === 0) return;

      event.preventDefault();
      event.stopPropagation();

      this.syncScrubber();
      const trackRect = track.getBoundingClientRect();
      const localY = event.clientY - trackRect.top;
      const insideThumb = localY >= this.scrubberThumbTop - 8
        && localY <= this.scrubberThumbTop + this.scrubberThumbHeight + 8;
      this.scrubberGrabOffset = insideThumb
        ? localY - this.scrubberThumbTop
        : this.scrubberThumbHeight / 2;

      this.isScrubbing = true;
      this.scrubberPointerId = event.pointerId;
      track.classList.add('is-dragging');
      try {
        track.setPointerCapture?.(event.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable (e.g. synthetic test events).
      }
      this.showScrubberTooltip();
      applyPointerScrub(event.clientY);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!this.isScrubbing) return;
      if (this.scrubberPointerId !== null && event.pointerId !== this.scrubberPointerId) return;
      event.preventDefault();
      event.stopPropagation();
      applyPointerScrub(event.clientY);
    };

    const onPointerUp = (event: PointerEvent) => {
      if (!this.isScrubbing) return;
      if (this.scrubberPointerId !== null && event.pointerId !== this.scrubberPointerId) return;
      try {
        if (track.hasPointerCapture?.(event.pointerId)) {
          track.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore capture errors.
      }
      stopScrub();
    };

    track.addEventListener('pointerdown', onPointerDown);
    track.addEventListener('pointermove', onPointerMove);
    track.addEventListener('pointerup', onPointerUp);
    track.addEventListener('pointercancel', onPointerUp);
    track.addEventListener('lostpointercapture', stopScrub);

    this.cleanupCallbacks.push(() => {
      track.removeEventListener('pointerdown', onPointerDown);
      track.removeEventListener('pointermove', onPointerMove);
      track.removeEventListener('pointerup', onPointerUp);
      track.removeEventListener('pointercancel', onPointerUp);
      track.removeEventListener('lostpointercapture', stopScrub);
    });
  }

  private markScrubberScrolling(): void {
    const track = this.scrubberTrack;
    if (!track) return;
    track.classList.add('is-scrolling');
    this.clearTimeoutSafe(this.scrollIdleTimer);
    this.scrollIdleTimer = this.setTimeoutSafe(() => {
      this.scrollIdleTimer = null;
      if (!this.destroyed) track.classList.remove('is-scrolling');
    }, 900);
  }

  private showScrubberTooltip(): void {
    const tooltip = this.scrubberTooltip;
    if (!tooltip) return;
    this.clearTimeoutSafe(this.tooltipHideTimer);
    this.tooltipHideTimer = null;
    tooltip.hidden = false;
    tooltip.classList.add('is-visible');
  }

  private hideScrubberTooltip(): void {
    const tooltip = this.scrubberTooltip;
    if (!tooltip) return;
    this.clearTimeoutSafe(this.tooltipHideTimer);
    tooltip.classList.remove('is-visible');
    const reducedMotion = typeof window !== 'undefined'
      && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      tooltip.hidden = true;
      return;
    }
    this.tooltipHideTimer = this.setTimeoutSafe(() => {
      this.tooltipHideTimer = null;
      if (!this.destroyed && !this.isScrubbing && this.scrubberTooltip) {
        this.scrubberTooltip.hidden = true;
      }
    }, 170);
  }

  private updateScrubberTooltip(progressRatio: number, thumbTop: number): void {
    const tooltip = this.scrubberTooltip;
    const scroller = this.scroller;
    const track = this.scrubberTrack;
    if (!tooltip || !scroller || !track) return;

    const pad = this.getContentPadding();
    const viewportHeight = Math.max(120, scroller.clientHeight || this.lastViewportHeight);
    const total = this.model.filteredCount;
    const totalEst = total > 0 ? this.model.getPrefixSums(this.lastContentWidth)[total] : 0;
    const alignedOffset = Math.max(
      0,
      Math.min(
        Math.max(0, totalEst - 1),
        scroller.scrollTop + Math.max(0, viewportHeight - pad.top - pad.bottom) * progressRatio,
      ),
    );
    const entry = this.model.getEntryAtOffset(alignedOffset, this.lastContentWidth)
      ?? this.model.getFilteredEntry(total - 1);
    const timeLabel = entry ? formatScrubberTimestamp(entry.time) : '--:--:--';
    if (tooltip.textContent !== timeLabel) {
      tooltip.textContent = timeLabel;
    }
    const trackH = track.clientHeight || viewportHeight;
    const centerY = Math.max(20, Math.min(Math.max(20, trackH - 20), thumbTop + this.scrubberThumbHeight / 2));
    tooltip.style.top = `${centerY.toFixed(1)}px`;
  }

  private updateScrubberGeometry(overrideThumbTop?: number): void {
    const track = this.scrubberTrack;
    const thumb = this.scrubberThumb;
    const scroller = this.scroller;
    if (!track || !thumb || !scroller) return;

    const totalCount = this.model.filteredCount;
    const scrollHeight = scroller.scrollHeight;
    const clientHeight = scroller.clientHeight;
    const maxScroll = Math.max(0, scrollHeight - clientHeight);
    if (totalCount === 0 || maxScroll <= 2 || clientHeight <= 0) {
      track.hidden = true;
      if (this.isScrubbing) {
        this.isScrubbing = false;
        track.classList.remove('is-dragging');
        this.hideScrubberTooltip();
      }
      return;
    }

    track.hidden = false;
    const trackHeight = track.clientHeight || Math.max(80, clientHeight - 120);
    const ratio = Math.min(1, clientHeight / Math.max(1, scrollHeight));
    const thumbHeight = Math.max(
      MIN_SCRUBBER_THUMB_PX,
      Math.min(Math.round(trackHeight * 0.56), Math.round(trackHeight * ratio)),
    );
    const travel = Math.max(0, trackHeight - thumbHeight);
    const progress = maxScroll > 0 ? Math.max(0, Math.min(1, scroller.scrollTop / maxScroll)) : 0;
    const thumbTop = overrideThumbTop !== undefined
      ? Math.max(0, Math.min(travel, overrideThumbTop))
      : Math.round(progress * travel);

    this.scrubberThumbHeight = thumbHeight;
    this.scrubberThumbTop = thumbTop;
    thumb.style.height = `${thumbHeight}px`;
    thumb.style.transform = `translate3d(0, ${thumbTop}px, 0)`;

    if (this.isScrubbing) {
      this.updateScrubberTooltip(travel > 0 ? thumbTop / travel : 0, thumbTop);
    }
  }

  syncScrubber(): void {
    this.updateScrubberGeometry();
  }

  getEntryAtScrollTop(scrollTop: number): IndexedLogEntry | null {
    const padTop = this.getContentPadding().top;
    return this.model.getEntryAtOffset(Math.max(0, scrollTop - padTop), this.lastContentWidth);
  }

  private teardownDomBindings(): void {
    this.cancelRaf(this.renderFrame);
    this.renderFrame = null;
    this.cancelRaf(this.scrollSyncFrame);
    this.scrollSyncFrame = null;
    this.clearTimeoutSafe(this.searchTimer);
    this.searchTimer = null;
    this.clearTimeoutSafe(this.scrollSettleTimer);
    this.scrollSettleTimer = null;
    this.clearTimeoutSafe(this.fabHideTimer);
    this.fabHideTimer = null;
    this.clearTimeoutSafe(this.scrollIdleTimer);
    this.scrollIdleTimer = null;
    this.clearTimeoutSafe(this.tooltipHideTimer);
    this.tooltipHideTimer = null;
    this.isScrubbing = false;
    this.scrubberPointerId = null;
    this.navIdleDeferred = false;
    this.pendingNavIdleTasks = [];
    this.lastTypographyKey = '';

    this.containerResizeObserver?.disconnect();
    this.containerResizeObserver = null;
    this.rowResizeObserver?.disconnect();
    this.rowResizeObserver = null;

    for (const cleanup of this.cleanupCallbacks) {
      cleanup();
    }
    this.cleanupCallbacks = [];
    this.mountedRows.clear();
  }

  destroy(): void {
    this.destroyed = true;
    this.teardownDomBindings();
    this.recycledPool = [];
    this.topSpacer = null;
    this.bottomSpacer = null;
  }

  async prewarm(options: { mountRows?: boolean } = {}): Promise<void> {
    if (this.destroyed || this.active || this.isAndroidNavBusy()) return;
    const state = this.localModel.getHistoryState();
    if (
      this.options.loadHistory
      && (state === 'idle' || state === 'loading')
      && this.localModel.getClearedEpoch() === 0
    ) {
      try {
        const loaded = await this.localModel.ensureLoaded(this.options.loadHistory);
        if (loaded && !this.destroyed) {
          this.dirty = true;
          this.lastRenderedSignature = '';
        }
      } catch {
        return;
      }
    }
    if (
      options.mountRows
      && !this.destroyed
      && !this.active
      && !this.isAndroidNavBusy()
      && this.logsContent
      && this.mountedRows.size === 0
    ) {
      this.readRowTypographyMetrics();
      this.updateViewportMetrics();
      this.renderWindowOnly(true);
      this.dirty = this.mountedRows.size === 0;
    }
  }

  setActive(active: boolean): void {
    if (this.active === active) {
      if (active && this.dirty) {
        this.scheduleRender();
      }
      return;
    }
    this.active = active;
    if (!active) {
      this.cancelRaf(this.renderFrame);
      this.renderFrame = null;
      return;
    }
    const runActivation = () => {
      if (this.destroyed || !this.active) return;
      const clearanceChanged = this.syncClearanceMetrics();
      this.readRowTypographyMetrics();
      const { widthChanged, heightChanged } = this.updateViewportMetrics();
      if (this.options.loadHistory && this.localModel.getHistoryState() !== 'loaded' && this.localModel.getClearedEpoch() === 0) {
        void this.ensureLoaded().catch(error => {
          console.error('Failed to lazily load log history:', error);
        });
      }
      if (
        this.dirty
        || this.needsInitialBottomSnap
        || this.mountedRows.size === 0
        || clearanceChanged
        || widthChanged
        || heightChanged
      ) {
        this.renderNow();
      } else {
        this.updateCountBadge();
        this.syncScrollButton();
        this.syncScrubber();
      }
    };
    if (this.isAndroidNavBusy()) {
      this.dirty = true;
      this.deferUntilNavIdle(runActivation);
      return;
    }
    runActivation();
  }

  setSourceMode(source: LogSourceMode): void {
    if (this.sourceMode === source) return;
    if (this.scroller) {
      this.sourceScrollState[this.sourceMode] = {
        scrollTop: this.scroller.scrollTop,
        pinnedToBottom: this.pinnedToBottom,
        initialized: true,
      };
    }
    this.sourceMode = source;
    const saved = this.sourceScrollState[source];
    this.pinnedToBottom = saved.pinnedToBottom;
    this.needsInitialBottomSnap = !saved.initialized || saved.pinnedToBottom;
    this.dirty = true;
    this.lastRenderedSignature = '';
    this.clearMountedDom();
    this.updateCountBadge();
    this.notifyStateChange();
    this.options.onSourceChange?.(source);

    if (this.active) {
      this.renderNow();
      if (this.scroller && saved.initialized && !saved.pinnedToBottom) {
        const maxScroll = Math.max(0, this.scroller.scrollHeight - this.scroller.clientHeight);
        const target = Math.max(0, Math.min(maxScroll, saved.scrollTop));
        this.programmaticScrollUntil = this.now() + 140;
        this.scroller.scrollTop = target;
        this.lastObservedScrollTop = target;
        this.renderWindowOnly();
        this.syncScrollButton(true);
        this.syncScrubber();
      }
    } else {
      this.syncScrollButton(true);
      this.syncScrubber();
    }
    if (typeof window !== 'undefined' && typeof Event !== 'undefined') {
      window.dispatchEvent(new Event('bjut-page-scroll-sync'));
    }
  }

  setRouterEntries(entries: readonly AppLogEntry[]): void {
    this.routerModel.setEntries(entries);
    if (this.sourceMode !== 'router') return;
    this.dirty = true;
    this.lastRenderedSignature = '';
    this.updateCountBadge();
    this.notifyStateChange();
    if (this.active) {
      this.scheduleRender();
    } else {
      this.syncScrollButton();
      this.syncScrubber();
    }
  }

  async ensureLoaded(): Promise<void> {
    const loader = this.options.loadHistory;
    if (!loader) return;
    const loaded = await this.localModel.ensureLoaded(loader);
    if (!loaded || this.destroyed) return;
    if (this.sourceMode !== 'local') return;
    this.dirty = true;
    this.lastRenderedSignature = '';
    if (this.active) {
      if (this.isAndroidNavBusy()) {
        this.deferUntilNavIdle(() => {
          if (!this.destroyed && this.active && this.sourceMode === 'local') {
            this.renderNow();
            this.notifyStateChange();
          }
        });
      } else {
        this.renderNow();
        this.notifyStateChange();
      }
    }
  }

  ensureHistoryLoaded(): Promise<void> {
    return this.ensureLoaded();
  }

  setEntries(entries: readonly AppLogEntry[]): void {
    const filtered = this.options.shouldAcceptEntry
      ? entries.filter(this.options.shouldAcceptEntry)
      : entries;
    this.localModel.setEntries(filtered);
    if (this.sourceMode !== 'local') return;
    this.dirty = true;
    this.lastRenderedSignature = '';
    this.updateCountBadge();
    this.notifyStateChange();
    if (this.active) {
      this.scheduleRender();
    } else {
      this.syncScrollButton();
      this.syncScrubber();
    }
  }

  append(entry: AppendLogInput): void {
    const result = this.localModel.append(entry);
    if (!result.accepted || this.sourceMode !== 'local') return;

    this.updateCountBadge();
    this.notifyStateChange();
    if (!result.visibleChanged) return;

    this.dirty = true;
    if (this.active && (this.pinnedToBottom || this.mountedRows.size < 80)) {
      this.scheduleRender();
    } else if (!this.active) {
      this.lastRenderedSignature = '';
    }
  }

  clear(): void {
    this.clearTimeoutSafe(this.searchTimer);
    this.searchTimer = null;
    this.clearTimeoutSafe(this.scrollSettleTimer);
    this.scrollSettleTimer = null;
    this.cancelRaf(this.renderFrame);
    this.renderFrame = null;

    this.localModel.clear();
    this.sourceScrollState.local = { scrollTop: 0, pinnedToBottom: true, initialized: false };
    if (this.sourceMode !== 'local') return;

    this.pinnedToBottom = true;
    this.needsInitialBottomSnap = true;
    this.lastObservedScrollTop = 0;
    this.lastRenderedSignature = '';
    this.dirty = false;

    this.clearMountedDom();
    if (this.scroller) {
      this.programmaticScrollUntil = this.now() + 80;
      this.scroller.scrollTop = 0;
    }
    this.updateCountBadge();
    this.syncScrollButton(true);
    this.syncScrubber();
    this.notifyStateChange();
  }

  setQuery(query: string, options: { immediate?: boolean } = {}): void {
    this.clearTimeoutSafe(this.searchTimer);
    this.searchTimer = null;

    const apply = () => {
      this.searchTimer = null;
      if (this.destroyed) return;
      const localChanged = this.localModel.setQuery(query);
      const routerChanged = this.routerModel.setQuery(query);
      const changed = this.sourceMode === 'router' ? routerChanged : localChanged;
      if (!changed) return;
      this.onFilterMutated();
    };

    if (options.immediate || this.searchDebounceMs <= 0) {
      apply();
      return;
    }

    this.searchTimer = this.setTimeoutSafe(apply, this.searchDebounceMs);
  }

  setSession(session: LogSessionFilter): void {
    if (!this.localModel.setSession(session)) return;
    if (this.sourceMode === 'local') {
      this.onFilterMutated();
    }
  }

  setLevel(level: LogLevelFilter): void {
    const localChanged = this.localModel.setLevel(level);
    const routerChanged = this.routerModel.setLevel(level);
    if (this.sourceMode === 'router' ? !routerChanged : !localChanged) return;
    this.onFilterMutated();
  }

  filterByModule(module: string): void {
    this.clearTimeoutSafe(this.searchTimer);
    this.searchTimer = null;
    const trimmed = module.trim();
    if (this.searchInput) {
      this.searchInput.value = trimmed;
    }
    const localQueryChanged = this.localModel.setQuery('');
    const routerQueryChanged = this.routerModel.setQuery('');
    const localModChanged = this.localModel.setModuleFilter(trimmed);
    const routerModChanged = this.routerModel.setModuleFilter(trimmed);
    const queryChanged = this.sourceMode === 'router' ? routerQueryChanged : localQueryChanged;
    const moduleChanged = this.sourceMode === 'router' ? routerModChanged : localModChanged;

    this.options.onModuleFilter?.(trimmed);
    if (typeof CustomEvent !== 'undefined' && this.logsContent) {
      this.logsContent.dispatchEvent(new CustomEvent('virtual-logs:module-filter', {
        bubbles: true,
        detail: { module: trimmed },
      }));
    }
    if (queryChanged || moduleChanged || this.dirty) {
      this.onFilterMutated();
    } else {
      this.updateCountBadge();
      this.notifyStateChange();
    }
  }

  private onFilterMutated(): void {
    this.dirty = true;
    this.lastRenderedSignature = '';
    this.needsInitialBottomSnap = this.pinnedToBottom;
    this.updateCountBadge();
    this.notifyStateChange();
    if (this.active) {
      this.renderNow();
    } else {
      this.syncScrollButton();
      this.syncScrubber();
    }
  }

  scrollToBottom(options: { behavior?: ScrollBehavior } = {}): void {
    this.pinnedToBottom = true;
    this.needsInitialBottomSnap = false;
    this.clearTimeoutSafe(this.scrollSettleTimer);
    this.scrollSettleTimer = null;

    if (!this.scroller) {
      this.syncScrollButton(true);
      this.syncScrubber();
      return;
    }
    if (this.dirty) {
      this.renderNow();
    }

    const scroller = this.scroller;
    const behavior = options.behavior ?? 'smooth';
    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    const distance = maxScroll - scroller.scrollTop;
    this.programmaticScrollUntil = this.now() + 900;

    if (behavior === 'smooth' && distance > Math.max(320, this.lastViewportHeight * 1.5)) {
      const preJumpTop = Math.max(0, maxScroll - Math.min(240, this.lastViewportHeight * 0.55));
      scroller.scrollTop = preJumpTop;
      this.lastObservedScrollTop = scroller.scrollTop;
      this.renderWindowOnly();
    }

    const finalTarget = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    if (typeof scroller.scrollTo === 'function') {
      scroller.scrollTo({ top: finalTarget, behavior });
    } else {
      scroller.scrollTop = finalTarget;
    }
    this.lastObservedScrollTop = scroller.scrollTop;

    if (behavior === 'auto' || behavior === 'instant') {
      this.syncScrollButton(true);
      this.syncScrubber();
      return;
    }

    const settle = () => {
      this.scrollSettleTimer = null;
      if (this.destroyed || !this.pinnedToBottom || !this.scroller) return;
      this.renderWindowOnly();
      const target = Math.max(0, this.scroller.scrollHeight - this.scroller.clientHeight);
      if (Math.abs(this.scroller.scrollTop - target) > 1.5) {
        this.programmaticScrollUntil = this.now() + 180;
        this.scroller.scrollTop = target;
        this.lastObservedScrollTop = this.scroller.scrollTop;
      }
      this.syncScrollButton();
      this.syncScrubber();
    };
    this.scrollSettleTimer = this.setTimeoutSafe(settle, 240);
  }

  getFilteredEntries(): readonly IndexedLogEntry[] {
    return this.model.getFilteredEntries();
  }

  getEntryByIndex(filteredIndex: number): IndexedLogEntry | null {
    return this.model.getFilteredEntry(filteredIndex);
  }

  getFilteredEntry(filteredIndex: number): IndexedLogEntry | null {
    return this.model.getFilteredEntry(filteredIndex);
  }

  formatFilteredLogsText(): string {
    return this.model.formatFilteredLogsText();
  }

  getStateSummary(): VirtualLogsStateSummary {
    return {
      ...this.model.getSummary(this.pinnedToBottom, this.computeDistanceFromBottom()),
      sourceMode: this.sourceMode,
    };
  }

  getCountBadgeText(): string {
    const summary = this.getStateSummary();
    if (!summary.hasActiveFilter && !summary.hasActiveSearch && summary.filteredCount === summary.totalCount) {
      return `${summary.totalCount} 条`;
    }
    return `${summary.filteredCount} / ${summary.totalCount} 条`;
  }

  private computeDistanceFromBottom(): number {
    if (!this.scroller) return 0;
    const maxScroll = Math.max(0, this.scroller.scrollHeight - this.scroller.clientHeight);
    return Math.max(0, maxScroll - this.scroller.scrollTop);
  }

  private updateCountBadge(): void {
    if (!this.filterCountElement) return;
    const nextText = this.getCountBadgeText();
    if (this.filterCountElement.textContent !== nextText) {
      this.filterCountElement.textContent = nextText;
    }
  }

  private notifyStateChange(): void {
    this.options.onStateChange?.(this.getStateSummary());
  }

  syncScrollButton(immediate = false): void {
    const button = this.scrollButton;
    if (!button) return;

    const filteredCount = this.model.filteredCount;
    const distance = this.computeDistanceFromBottom();
    const shouldShow = filteredCount > 0
      && !this.pinnedToBottom
      && distance > this.showScrollButtonThresholdPx;

    if (this.fabVisibleState === shouldShow && (!immediate || shouldShow === !button.hidden)) {
      return;
    }
    this.fabVisibleState = shouldShow;
    this.clearTimeoutSafe(this.fabHideTimer);
    this.fabHideTimer = null;

    if (shouldShow) {
      button.hidden = false;
      button.setAttribute('aria-hidden', 'false');
      if (immediate) {
        button.classList.add('is-visible');
      } else {
        this.scheduleRaf(() => {
          if (!this.destroyed && this.fabVisibleState === true) {
            button.classList.add('is-visible');
          }
        });
      }
      return;
    }

    button.classList.remove('is-visible');
    button.setAttribute('aria-hidden', 'true');
    const reducedMotion = typeof window !== 'undefined'
      && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (immediate || reducedMotion) {
      button.hidden = true;
    } else {
      this.fabHideTimer = this.setTimeoutSafe(() => {
        this.fabHideTimer = null;
        if (!this.destroyed && this.fabVisibleState === false && this.scrollButton) {
          this.scrollButton.hidden = true;
        }
      }, 190);
    }
  }

  private scheduleRender(): void {
    if (this.renderFrame !== null) return;
    this.renderFrame = this.scheduleRaf(() => {
      this.renderFrame = null;
      if (this.destroyed || !this.active) return;
      this.renderNow();
    });
  }

  private renderNow(): void {
    this.cancelRaf(this.renderFrame);
    this.renderFrame = null;
    this.dirty = false;
    if (!this.logsContent) return;
    this.updateViewportMetrics();
    this.renderWindowOnly(true);
    this.updateCountBadge();
    this.syncScrollButton();
    this.syncScrubber();
  }

  private clearMountedDom(): void {
    for (const el of this.mountedRows.values()) {
      this.rowResizeObserver?.unobserve(el);
      if (this.recycledPool.length < 80) {
        this.recycledPool.push(el);
      }
    }
    this.mountedRows.clear();
    this.lastRangeStart = 0;
    this.lastRangeEnd = -1;
    if (this.logsContent && this.logsContent.childElementCount > 0) {
      this.logsContent.replaceChildren();
    }
  }

  private ensureSpacers(): { topSpacer: HTMLDivElement; bottomSpacer: HTMLDivElement } {
    const doc = this.logsContent!.ownerDocument;
    if (!this.topSpacer) {
      this.topSpacer = doc.createElement('div');
      this.topSpacer.className = 'virtual-logs-spacer virtual-logs-spacer-top';
      this.topSpacer.setAttribute('aria-hidden', 'true');
    }
    if (!this.bottomSpacer) {
      this.bottomSpacer = doc.createElement('div');
      this.bottomSpacer.className = 'virtual-logs-spacer virtual-logs-spacer-bottom';
      this.bottomSpacer.setAttribute('aria-hidden', 'true');
    }
    return { topSpacer: this.topSpacer, bottomSpacer: this.bottomSpacer };
  }

  private acquireRowElement(item: IndexedLogEntry, filteredIndex: number): HTMLDivElement {
    const existing = this.mountedRows.get(item.id);
    if (existing && existing.dataset.logSource === this.sourceMode) {
      const idxStr = String(filteredIndex);
      if (existing.dataset.logIndex !== idxStr) {
        existing.dataset.logIndex = idxStr;
      }
      return existing;
    }

    const doc = this.logsContent!.ownerDocument;
    let el = this.recycledPool.pop();
    let timeEl: HTMLSpanElement;
    let msgEl: HTMLSpanElement;

    if (el && el.firstElementChild && el.lastElementChild && el.firstElementChild !== el.lastElementChild) {
      timeEl = el.firstElementChild as HTMLSpanElement;
      msgEl = el.lastElementChild as HTMLSpanElement;
    } else {
      el = doc.createElement('div');
      timeEl = doc.createElement('span');
      timeEl.className = 'log-time';
      msgEl = doc.createElement('span');
      el.append(timeEl, msgEl);
    }

    el.className = item.isSessionStart ? 'log-entry log-session-divider' : 'log-entry';
    el.dataset.logId = String(item.id);
    el.dataset.logIndex = String(filteredIndex);
    el.dataset.logModule = item.module;
    el.dataset.logSource = this.sourceMode;
    timeEl.textContent = `[${item.time}]`;
    msgEl.className = `log-${item.outcome ?? item.type}`;
    msgEl.textContent = `[${item.module}] ${item.outcome === 'success' ? '✓ ' : ''}${item.displayMessage}`;
    msgEl.title = item.outcome === 'success' ? '信息 · 成功' : '';

    this.mountedRows.set(item.id, el);
    this.rowResizeObserver?.observe(el);
    return el;
  }

  private renderWindowOnly(forceReconcile = false): void {
    const logsContent = this.logsContent;
    if (!logsContent) return;

    const filtered = this.model.getFilteredEntries();
    const total = filtered.length;
    if (total === 0) {
      this.clearMountedDom();
      this.lastRenderedSignature = 'empty';
      this.needsInitialBottomSnap = false;
      this.syncScrollButton(true);
      this.syncScrubber();
      return;
    }

    const scroller = this.scroller;
    const pad = this.getContentPadding();
    const viewportHeight = Math.max(120, scroller?.clientHeight || this.lastViewportHeight);
    const width = this.lastContentWidth;
    const prefix = this.model.getPrefixSums(width);
    const totalEstHeight = prefix[total];

    const modelScrollTop = (this.pinnedToBottom || this.needsInitialBottomSnap)
      ? Math.max(0, totalEstHeight + pad.bottom - viewportHeight)
      : Math.max(0, (scroller?.scrollTop ?? 0) - pad.top);

    const range = computeVirtualRange(prefix, total, modelScrollTop, viewportHeight, this.overscan);
    const signature = `${this.sourceMode}:${total}:${range.startIndex}:${range.endIndex}:${Math.round(range.topOffset)}:${Math.round(range.bottomOffset)}`;
    if (
      !forceReconcile
      && signature === this.lastRenderedSignature
      && range.startIndex === this.lastRangeStart
      && range.endIndex === this.lastRangeEnd
    ) {
      return;
    }

    const anchor = !this.pinnedToBottom && !this.needsInitialBottomSnap && scroller && scroller.scrollTop >= pad.top
      ? this.model.getAnchorForScrollTop(scroller.scrollTop - pad.top, width)
      : null;

    const { topSpacer, bottomSpacer } = this.ensureSpacers();
    topSpacer.style.height = `${range.topOffset}px`;
    bottomSpacer.style.height = `${range.bottomOffset}px`;

    const keepIds = new Set<number>();
    for (let i = range.startIndex; i <= range.endIndex; i += 1) {
      keepIds.add(filtered[i].id);
    }

    for (const [id, el] of this.mountedRows.entries()) {
      if (!keepIds.has(id) || el.dataset.logSource !== this.sourceMode) {
        this.rowResizeObserver?.unobserve(el);
        el.remove();
        this.mountedRows.delete(id);
        if (this.recycledPool.length < 80) {
          this.recycledPool.push(el);
        }
      }
    }

    if (topSpacer.parentElement !== logsContent || logsContent.firstElementChild !== topSpacer) {
      logsContent.prepend(topSpacer);
    }
    if (bottomSpacer.parentElement !== logsContent || logsContent.lastElementChild !== bottomSpacer) {
      logsContent.append(bottomSpacer);
    }

    let cursor: Element | null = topSpacer.nextElementSibling;
    for (let i = range.startIndex; i <= range.endIndex; i += 1) {
      const rowEl = this.acquireRowElement(filtered[i], i);
      if (cursor === rowEl) {
        cursor = cursor.nextElementSibling;
      } else {
        logsContent.insertBefore(rowEl, cursor ?? bottomSpacer);
      }
    }

    while (cursor && cursor !== bottomSpacer) {
      const next = cursor.nextElementSibling;
      cursor.remove();
      cursor = next;
    }

    this.lastRangeStart = range.startIndex;
    this.lastRangeEnd = range.endIndex;
    this.lastRenderedSignature = signature;

    // Measure newly mounted rows and adjust spacers/scrollTop synchronously to avoid visual jumps.
    let measuredChanged = false;
    for (let i = range.startIndex; i <= range.endIndex; i += 1) {
      const item = filtered[i];
      const rowEl = this.mountedRows.get(item.id);
      if (!rowEl) continue;
      const height = rowEl.getBoundingClientRect().height || rowEl.offsetHeight;
      if (height > 0 && this.model.setMeasuredHeight(item.id, height, i)) {
        measuredChanged = true;
      }
    }

    if (measuredChanged) {
      this.reconcileScrollAndSpacersAfterMeasure(anchor);
    } else if ((this.pinnedToBottom || this.needsInitialBottomSnap) && scroller) {
      const target = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      if (Math.abs(scroller.scrollTop - target) > 1) {
        this.programmaticScrollUntil = this.now() + 140;
        scroller.scrollTop = target;
        this.lastObservedScrollTop = scroller.scrollTop;
      }
    }
    this.needsInitialBottomSnap = false;
    this.syncScrollButton();
    this.syncScrubber();
  }

  private reconcileScrollAndSpacersAfterMeasure(
    anchor: { index: number; offset: number } | null,
  ): void {
    const scroller = this.scroller;
    const filtered = this.model.getFilteredEntries();
    const total = filtered.length;
    if (total === 0 || !this.topSpacer || !this.bottomSpacer) return;

    const width = this.lastContentWidth;
    const pad = this.getContentPadding();
    const viewportHeight = Math.max(120, scroller?.clientHeight || this.lastViewportHeight);
    const prefix = this.model.getPrefixSums(width);
    const totalHeight = prefix[total];

    const start = Math.max(0, Math.min(this.lastRangeStart, total - 1));
    const end = Math.max(start, Math.min(this.lastRangeEnd, total - 1));
    const topOffset = Math.max(0, prefix[start] ?? 0);
    const bottomOffset = Math.max(0, totalHeight - (prefix[end + 1] ?? totalHeight));

    this.topSpacer.style.height = `${topOffset}px`;
    this.bottomSpacer.style.height = `${bottomOffset}px`;
    this.lastRenderedSignature = `${this.sourceMode}:${total}:${start}:${end}:${Math.round(topOffset)}:${Math.round(bottomOffset)}`;

    if (!scroller) return;
    if (this.pinnedToBottom || this.needsInitialBottomSnap) {
      const bottomTarget = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      if (Math.abs(scroller.scrollTop - bottomTarget) > 1) {
        this.programmaticScrollUntil = this.now() + 140;
        scroller.scrollTop = bottomTarget;
        this.lastObservedScrollTop = scroller.scrollTop;
      }
    } else if (anchor) {
      const targetTop = Math.min(
        Math.max(0, scroller.scrollHeight - scroller.clientHeight),
        pad.top + this.model.getScrollTopForAnchor(anchor, width),
      );
      if (Math.abs(scroller.scrollTop - targetTop) >= 0.5) {
        this.programmaticScrollUntil = this.now() + 140;
        scroller.scrollTop = targetTop;
        this.lastObservedScrollTop = scroller.scrollTop;
      }
    }
    // Check if the updated spacers still keep the visible viewport covered.
    const nextRange = computeVirtualRange(
      prefix,
      total,
      Math.max(0, scroller.scrollTop - pad.top),
      viewportHeight,
      this.overscan,
    );
    if (nextRange.startIndex < this.lastRangeStart || nextRange.endIndex > this.lastRangeEnd) {
      this.scheduleRender();
    }
    this.syncScrollButton();
    this.syncScrubber();
  }
}
