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
  } = {},
): Promise<ReleaseLoadResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const now = options.now ?? Date.now();
  const cache = readCache(storage);
  if (cache && now - cache.fetchedAt <= RELEASES_CACHE_TTL_MS) {
    return { releases: cache.releases.slice(0, limit), source: 'cache' };
  }

  let failure = '';
  try {
    const response = await fetchImpl(`${RELEASES_API}?per_page=${Math.min(Math.max(limit, 1), 100)}`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });
    if (!response.ok) {
      failure = rateLimitMessage(response);
    } else {
      const parsed = await response.json() as unknown;
      const releases = Array.isArray(parsed) ? parsed.filter(isRelease) : [];
      if (releases.length === 0) throw new Error('GitHub Release 列表格式异常');
      writeCache(storage, { fetchedAt: now, releases });
      return { releases: releases.slice(0, limit), source: 'api' };
    }
  } catch (error) {
    failure ||= String(error);
  }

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
    body: manifest.notes || 'GitHub API 暂不可用，已通过官方签名更新清单完成版本检查。',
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
) {
  let firstFailure: unknown;
  for (const release of releases) {
    if (release.draft || (!includePrereleases && release.prerelease)) continue;
    const asset = selectUpdateAsset(release.assets, target);
    if (!asset) continue;
    try {
      const update = await getReleaseUpdate(release, target, readManifest);
      if (update) return { release, asset, update };
    } catch (error) {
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
) {
  const candidates = [...new Set(tags)].slice(0, 10).map(tag => ({ tag, url: officialReleaseManifestUrl(tag) }));
  const urls = [...candidates, { tag: '', url: officialReleaseManifestUrl() }];
  let readAny = false;
  let firstFailure: unknown;
  for (let index = 0; index < urls.length; index += 3) {
    const batch = await Promise.allSettled(urls.slice(index, index + 3).map(async candidate => {
      const manifest = await readManifest(candidate.url);
      const release = releaseFromOfficialManifest(manifest, target);
      if (candidate.tag && release.tag_name !== candidate.tag) {
        throw new Error('官方更新清单的版本与发布标签不一致');
      }
      readAny = true;
      if (!includePrereleases && release.prerelease) return null;
      const asset = selectUpdateAsset(release.assets, target);
      if (!asset) return null;
      const update = await getReleaseUpdate(release, target, readManifest, manifest);
      return update ? { release, asset, update } : null;
    }));
    for (const result of batch) {
      if (result.status === 'fulfilled' && result.value) return result.value;
      if (result.status === 'rejected') firstFailure ??= result.reason;
    }
  }
  if (!readAny && firstFailure !== undefined) throw firstFailure;
  return null;
}
