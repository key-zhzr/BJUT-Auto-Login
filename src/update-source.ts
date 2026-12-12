import type {
  GitHubRelease,
  GitHubReleaseAsset,
  OfficialUpdateManifest,
  UpdateTarget,
} from './models.ts';
import { buildExpectedUpdateAssetName, compareVersions, isBuildTimestamp, selectUpdateAsset } from './update-utils.ts';

const RELEASES_API = 'https://api.github.com/repos/key-zhzr/BJUT-Auto-Login/releases';
const RELEASES_CACHE_KEY = 'bjut_github_releases_cache_v1';
const RELEASES_CACHE_TTL_MS = 30 * 60 * 1000;

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

interface ReleaseCache {
  fetchedAt: number;
  releases: GitHubRelease[];
}

export interface ReleaseLoadResult {
  releases: GitHubRelease[];
  source: 'api' | 'cache' | 'stale-cache';
  warning?: string;
}

export class UpdateCheckCancelledError extends Error {
  constructor(message = '已取消检查更新') {
    super(message);
    this.name = 'UpdateCheckCancelledError';
  }
}

export function isUpdateCheckCancelledError(error: unknown): boolean {
  if (error instanceof UpdateCheckCancelledError) return true;
  if (error && typeof error === 'object' && (error as { name?: string }).name === 'AbortError') return true;
  const text = String(error ?? '');
  return text.includes('UPDATE_CHECK_CANCELLED') || text.includes('已取消检查更新');
}

function throwIfUpdateCheckCancelled(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new UpdateCheckCancelledError();
  }
}

async function awaitWithCancel<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  throwIfUpdateCheckCancelled(signal);
  if (!signal) return promise;
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(new UpdateCheckCancelledError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      value => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      err => {
        signal.removeEventListener('abort', onAbort);
        reject(isUpdateCheckCancelledError(err) ? new UpdateCheckCancelledError() : err);
      },
    );
  });
}

function isReleaseAsset(value: unknown): value is GitHubReleaseAsset {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<GitHubReleaseAsset>;
  return typeof candidate.name === 'string'
    && typeof candidate.browser_download_url === 'string'
    && typeof candidate.size === 'number';
}

function isRelease(value: unknown): value is GitHubRelease {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<GitHubRelease>;
  return typeof candidate.tag_name === 'string'
    && (typeof candidate.name === 'string' || candidate.name === null)
    && (typeof candidate.body === 'string' || candidate.body === null)
    && typeof candidate.html_url === 'string'
    && typeof candidate.prerelease === 'boolean'
    && typeof candidate.draft === 'boolean'
    && Array.isArray(candidate.assets)
    && candidate.assets.every(isReleaseAsset);
}

function readCache(storage: StorageLike | null): ReleaseCache | null {
  if (!storage) return null;
  try {
    const parsed = JSON.parse(storage.getItem(RELEASES_CACHE_KEY) ?? 'null') as Partial<ReleaseCache> | null;
    if (!parsed || typeof parsed.fetchedAt !== 'number' || !Array.isArray(parsed.releases)) return null;
    const releases = parsed.releases.filter(isRelease);
    return releases.length > 0 ? { fetchedAt: parsed.fetchedAt, releases } : null;
  } catch {
    return null;
  }
}

function writeCache(storage: StorageLike | null, cache: ReleaseCache): void {
  if (!storage) return;
  try {
    storage.setItem(RELEASES_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Update checks remain available when WebView storage is unavailable.
  }
}

function defaultStorage(): StorageLike | null {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

function rateLimitMessage(response: Response): string {
  const remaining = response.headers.get('x-ratelimit-remaining');
  const resetSeconds = Number(response.headers.get('x-ratelimit-reset'));
  const reset = Number.isFinite(resetSeconds) && resetSeconds > 0
    ? new Date(resetSeconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '';
  if ((response.status === 403 || response.status === 429) && remaining === '0') {
    return `GitHub 公共 API 访问额度已用完（HTTP ${response.status}${reset ? `，约 ${reset} 恢复` : ''}）`;
  }
  return `GitHub API 返回 HTTP ${response.status}`;
}

export async function loadGitHubReleases(
  limit: number,
  options: {
    fetchImpl?: typeof fetch;
    storage?: StorageLike | null;
    now?: number;
    signal?: AbortSignal;
    timeoutMs?: number;
  } = {},
): Promise<ReleaseLoadResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const now = options.now ?? Date.now();
  throwIfUpdateCheckCancelled(options.signal);
  const cache = readCache(storage);
  if (cache && now - cache.fetchedAt <= RELEASES_CACHE_TTL_MS) {
    return { releases: cache.releases.slice(0, limit), source: 'cache' };
  }

  let failure = '';
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timedOut = false;
  const timeoutMs = options.timeoutMs ?? 15000;
  const onParentAbort = () => {
    controller?.abort(new UpdateCheckCancelledError());
  };
  options.signal?.addEventListener('abort', onParentAbort, { once: true });
  const timeoutId = controller && timeoutMs > 0
    ? setTimeout(() => {
      timedOut = true;
      controller.abort(new Error(`GitHub Release 请求超时 (${timeoutMs}ms)`));
    }, timeoutMs)
    : null;
  try {
    const init: RequestInit = {
      // Keep the public fallback a simple GET without a CORS preflight.
      headers: { Accept: 'application/vnd.github+json' },
      credentials: 'omit',
    };
    if (controller) init.signal = controller.signal;
    const response = await awaitWithCancel(
      fetchImpl(`${RELEASES_API}?per_page=${Math.min(Math.max(limit, 1), 100)}`, init),
      options.signal,
    );
    throwIfUpdateCheckCancelled(options.signal);
    if (!response.ok) {
      failure = rateLimitMessage(response);
    } else {
      const parsed = await awaitWithCancel(response.json() as Promise<unknown>, options.signal);
      throwIfUpdateCheckCancelled(options.signal);
      const releases = Array.isArray(parsed) ? parsed.filter(isRelease) : [];
      if (releases.length === 0) throw new Error('GitHub Release 列表格式异常');
      writeCache(storage, { fetchedAt: now, releases });
      return { releases: releases.slice(0, limit), source: 'api' };
    }
  } catch (error) {
    if (options.signal?.aborted || (!timedOut && isUpdateCheckCancelledError(error))) {
      throw new UpdateCheckCancelledError();
    }
    failure ||= timedOut ? '连接 GitHub 超时' : String(error);
  } finally {
    if (timeoutId !== null) clearTimeout(timeoutId);
    options.signal?.removeEventListener('abort', onParentAbort);
  }

  throwIfUpdateCheckCancelled(options.signal);
  if (cache) {
    return {
      releases: cache.releases.slice(0, limit),
      source: 'stale-cache',
      warning: `${failure}，已使用上次成功读取的发布信息`,
    };
  }
  throw new Error(failure || '无法读取 GitHub Release 列表');
}

function normalizeManifestVersion(version: string): string {
  const normalized = version.trim().replace(/^v/i, '');
  if (normalized.length > 64
    || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.test(normalized)) {
    throw new Error('官方更新清单中的版本号无效');
  }
  return normalized;
}

const RELEASE_ROOT = 'https://github.com/key-zhzr/BJUT-Auto-Login/releases';
const PREVIEW_BUILD_SUFFIX = /[-.]pre\.[1-9]\d*\.[1-9]\d*$/;

export function officialReleaseManifestUrl(tag?: string): string {
  return tag ? `${RELEASE_ROOT}/download/v${encodeURIComponent(normalizeManifestVersion(tag))}/latest.json`
    : `${RELEASE_ROOT}/latest/download/latest.json`;
}

function manifestReleaseIdentity(manifest: OfficialUpdateManifest) {
  const version = normalizeManifestVersion(manifest.version);
  const tagVersion = normalizeManifestVersion(manifest.release_tag ?? version);
  const prerelease = manifest.prerelease ?? version.includes('-');
  if (tagVersion !== version && (!prerelease
    || !PREVIEW_BUILD_SUFFIX.test(tagVersion) || tagVersion.replace(PREVIEW_BUILD_SUFFIX, '') !== version)) {
    throw new Error('官方更新清单的 App 版本与发布标签不一致');
  }
  return { version, tagName: `v${tagVersion}`, prerelease };
}

export function releaseFromOfficialManifest(
  manifest: OfficialUpdateManifest,
  target: UpdateTarget,
): GitHubRelease {
  const { tagName, prerelease } = manifestReleaseIdentity(manifest);
  const assetName = buildExpectedUpdateAssetName(tagName, target);
  if (!assetName) throw new Error('当前平台没有可用的完整安装包格式');
  const releaseBase = `${RELEASE_ROOT}/download/${encodeURIComponent(tagName)}`;
  const downloadUrl = `${releaseBase}/${encodeURIComponent(assetName)}`;
  const publishedAsset = manifest.assets?.find(item => item.name === assetName
    && item.browser_download_url === downloadUrl
    && Number.isSafeInteger(item.size) && item.size > 0);
  return {
    tag_name: tagName,
    name: `BJUT-Auto-Login ${tagName}`,
    body: manifest.notes || '完整更新说明请查看本次 GitHub Release。',
    html_url: `${RELEASE_ROOT}/tag/${encodeURIComponent(tagName)}`,
    prerelease,
    draft: false,
    assets: [
      ...(publishedAsset ? [publishedAsset] : !manifest.release_tag && !manifest.assets ? [{
        name: assetName,
        browser_download_url: downloadUrl,
        size: 0,
      }] : []),
      {
        name: 'latest.json',
        browser_download_url: `${releaseBase}/latest.json`,
        size: 0,
      },
    ],
  };
}

export async function getReleaseUpdate(
  release: GitHubRelease,
  target: UpdateTarget,
  readManifest: (url: string) => Promise<OfficialUpdateManifest>,
  manifest?: OfficialUpdateManifest,
): Promise<{ sameVersion: boolean; buildTimestamp?: number } | null> {
  const tagOrder = compareVersions(target.currentVersion, release.tag_name);
  if (tagOrder === null) return null;
  const installed = target.currentBuildTimestamp;
  const separateBuild = release.prerelease && PREVIEW_BUILD_SUFFIX.test(release.tag_name);
  if (!manifest && (separateBuild || (tagOrder === 0 && isBuildTimestamp(installed)))) {
    const manifestAsset = release.assets.find(asset => asset.name === 'latest.json');
    if (!manifestAsset) return null;
    // Read the current manifest even when the release catalogue was cached.
    manifest = await readManifest(manifestAsset.browser_download_url);
  }

  let version = release.tag_name;
  if (manifest) {
    const identity = manifestReleaseIdentity(manifest);
    if (identity.tagName !== `v${normalizeManifestVersion(release.tag_name)}`
      || (manifest.release_tag && identity.prerelease !== release.prerelease)) {
      throw new Error('官方更新清单的版本与发布标签不一致');
    }
    version = identity.version;
    if (manifest.release_tag && !selectUpdateAsset(releaseFromOfficialManifest(manifest, target).assets, target)) {
      return null;
    }
  }
  const order = compareVersions(target.currentVersion, version);
  if (order === null || order > 0) return null;
  const sameVersion = order === 0;
  const timestamp = manifest?.build_timestamp;
  const buildTimestamp = isBuildTimestamp(timestamp) ? timestamp : undefined;
  if (sameVersion && !(isBuildTimestamp(installed) && buildTimestamp !== undefined && buildTimestamp > installed)) {
    return null;
  }
  return { sameVersion, buildTimestamp };
}

export async function selectCompatibleUpdate(
  releases: readonly GitHubRelease[],
  target: UpdateTarget,
  includePrereleases: boolean,
  readManifest: (url: string) => Promise<OfficialUpdateManifest>,
  signal?: AbortSignal,
) {
  let firstFailure: unknown;
  for (const release of releases) {
    throwIfUpdateCheckCancelled(signal);
    if (release.draft || (!includePrereleases && release.prerelease)) continue;
    const asset = selectUpdateAsset(release.assets, target);
    if (!asset) continue;
    try {
      const update = await awaitWithCancel(getReleaseUpdate(release, target, readManifest), signal);
      if (update) return { release, asset, update };
    } catch (error) {
      if (isUpdateCheckCancelledError(error) || signal?.aborted) throw new UpdateCheckCancelledError();
      firstFailure ??= error;
    }
  }
  if (firstFailure !== undefined) throw firstFailure;
  return null;
}

export async function selectOfficialUpdate(
  tags: readonly string[],
  target: UpdateTarget,
  includePrereleases: boolean,
  readManifest: (url: string) => Promise<OfficialUpdateManifest>,
  signal?: AbortSignal,
) {
  const candidates = [...new Set(tags)].slice(0, 10)
    .filter(tag => includePrereleases || !tag.includes('-'))
    .filter(tag => compareVersions(target.currentVersion, tag.replace(PREVIEW_BUILD_SUFFIX, '')) !== 1)
    .map(tag => ({ tag, url: officialReleaseManifestUrl(tag) }));
  // Latest also covers a stable release pushed off the first page by previews.
  const urls = [...candidates];
  if (!candidates.some(({ tag }) => !tag.includes('-'))) {
    urls.push({ tag: '', url: officialReleaseManifestUrl() });
  }
  let readAny = false;
  let firstFailure: unknown;
  for (let index = 0; index < urls.length; index += 3) {
    throwIfUpdateCheckCancelled(signal);
    const batch = await Promise.allSettled(urls.slice(index, index + 3).map(async candidate => {
      throwIfUpdateCheckCancelled(signal);
      const manifest = await awaitWithCancel(readManifest(candidate.url), signal);
      throwIfUpdateCheckCancelled(signal);
      const release = releaseFromOfficialManifest(manifest, target);
      if (candidate.tag && release.tag_name !== candidate.tag) {
        throw new Error('官方更新清单的版本与发布标签不一致');
      }
      if (!includePrereleases && release.prerelease) return null;
      readAny = true;
      const asset = selectUpdateAsset(release.assets, target);
      if (!asset) return null;
      const update = await awaitWithCancel(getReleaseUpdate(release, target, readManifest, manifest), signal);
      return update ? { release, asset, update } : null;
    }));
    for (const result of batch) {
      if (result.status === 'fulfilled' && result.value) return result.value;
      if (result.status === 'rejected') {
        if (isUpdateCheckCancelledError(result.reason) || signal?.aborted) {
          throw new UpdateCheckCancelledError();
        }
        firstFailure ??= result.reason;
      }
    }
  }
  throwIfUpdateCheckCancelled(signal);
  if (!readAny && firstFailure !== undefined) throw firstFailure;
  return null;
}

type ManifestReader = (url: string) => Promise<OfficialUpdateManifest>;

export async function findReinstallPackage(
  target: UpdateTarget,
  loadTags: () => Promise<readonly string[]>,
  readManifest: ManifestReader,
  signal?: AbortSignal,
) {
  const current = normalizeManifestVersion(target.currentVersion);
  const matchingVersion = (tag: string) => tag === 'v' + current
    || tag.replace(PREVIEW_BUILD_SUFFIX, '') === 'v' + current;
  const tried = new Set<string>();
  let failure: unknown;
  let foundVersion = false;
  async function read(tag: string) {
    throwIfUpdateCheckCancelled(signal);
    if (tried.has(tag) || !matchingVersion(tag)) return null;
    tried.add(tag);
    try {
      const manifest = await awaitWithCancel(readManifest(officialReleaseManifestUrl(tag)), signal);
      throwIfUpdateCheckCancelled(signal);
      const release = releaseFromOfficialManifest(manifest, target);
      if (release.tag_name !== tag || normalizeManifestVersion(manifest.version) !== current) {
        throw new Error('清单与已安装版本或发布标签不符');
      }
      foundVersion = true;
      const asset = selectUpdateAsset(release.assets, target);
      if (asset) return { release, asset, manifest };
    } catch (error) {
      if (signal?.aborted || isUpdateCheckCancelledError(error)) throw new UpdateCheckCancelledError();
      if (!/HTTP 404\b/.test(String(error))) failure ??= error;
    }
    return null;
  }

  // New builds contain their precise GitHub tag. Older builds only know
  // the App version and build time, which can span several partial releases.
  if (target.currentReleaseTag) {
    const exact = await read(target.currentReleaseTag);
    if (exact) return exact;
  }
  let tags: readonly string[] = [];
  try {
    tags = await awaitWithCancel(loadTags(), signal);
  } catch (error) {
    if (signal?.aborted || isUpdateCheckCancelledError(error)) throw new UpdateCheckCancelledError();
    failure ??= error;
  }
  const eligible = [...new Set(tags)].filter(matchingVersion).slice(0, 20);
  if (!eligible.length) eligible.push('v' + current);
  let fallback = null;
  for (let index = 0; index < eligible.length; index += 3) {
    const results = await Promise.all(eligible.slice(index, index + 3).map(read));
    throwIfUpdateCheckCancelled(signal);
    for (const result of results) {
      if (!result) continue;
      if (isBuildTimestamp(target.currentBuildTimestamp)
        && target.currentBuildTimestamp === result.manifest.build_timestamp) return result;
      if (!fallback || (fallback.release.prerelease && !result.release.prerelease)) fallback = result;
    }
  }
  if (fallback) return fallback;
  if (failure) throw failure;
  throw new Error(foundVersion
    ? 'v' + current + ' 暂无 ' + target.platform + '/' + target.arch + ' 完整包'
    : '未找到 v' + current + ' 的公开安装包，请检查更新。');
}
