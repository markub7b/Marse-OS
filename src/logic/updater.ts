export interface ReleaseInfo {
  version: string;
  tagName: string;
  publishedAt: string;
  notes: string;
  apkUrl: string | null;
  apkName: string | null;
  releaseUrl: string;
}

export function normalizeRepoSlug(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Accept full GitHub URLs like https://github.com/user/repo(.git)
  const cleaned = trimmed
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');

  const parts = cleaned.split('/');
  if (parts.length !== 2) return null;
  const [owner, repo] = parts;
  if (!/^[a-zA-Z0-9_.-]+$/.test(owner) || !/^[a-zA-Z0-9_.-]+$/.test(repo)) {
    return null;
  }
  return `${owner}/${repo}`;
}

export function parseVersionTuple(version: string): number[] {
  const clean = version.trim().replace(/^v/i, '').split('-')[0];
  return clean
    .split('.')
    .map((part) => {
      const n = Number.parseInt(part, 10);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    });
}

export function isNewerVersion(candidate: string, current: string): boolean {
  const a = parseVersionTuple(candidate);
  const b = parseVersionTuple(current);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av > bv) return true;
    if (av < bv) return false;
  }
  return false;
}

interface RawGithubAsset {
  name?: string;
  browser_download_url?: string;
}

interface RawGithubRelease {
  tag_name?: string;
  name?: string;
  body?: string;
  published_at?: string;
  html_url?: string;
  assets?: RawGithubAsset[];
}

export function parseLatestRelease(raw: unknown): ReleaseInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as RawGithubRelease;
  const tagName = typeof data.tag_name === 'string' ? data.tag_name.trim() : '';
  if (!tagName) return null;

  const assets = Array.isArray(data.assets) ? data.assets : [];
  const apkAsset = assets.find(
    (a) =>
      typeof a?.name === 'string' &&
      a.name.toLowerCase().endsWith('.apk') &&
      typeof a.browser_download_url === 'string'
  );

  return {
    version: tagName.replace(/^v/i, ''),
    tagName,
    publishedAt: typeof data.published_at === 'string' ? data.published_at : '',
    notes: typeof data.body === 'string' ? data.body.trim() : '',
    apkUrl: apkAsset?.browser_download_url ?? null,
    apkName: apkAsset?.name ?? null,
    releaseUrl: typeof data.html_url === 'string' ? data.html_url : '',
  };
}

export function parseReleaseFromManifest(raw: unknown): ReleaseInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<ReleaseInfo>;
  const version = typeof data.version === 'string' ? data.version.trim() : '';
  const tagName =
    typeof data.tagName === 'string' && data.tagName.trim()
      ? data.tagName.trim()
      : version
        ? `v${version.replace(/^v/i, '')}`
        : '';
  if (!version && !tagName) return null;

  return {
    version: (version || tagName).replace(/^v/i, ''),
    tagName,
    publishedAt: typeof data.publishedAt === 'string' ? data.publishedAt : '',
    notes: typeof data.notes === 'string' ? data.notes.trim() : '',
    apkUrl: typeof data.apkUrl === 'string' && data.apkUrl.startsWith('https://') ? data.apkUrl : null,
    apkName: typeof data.apkName === 'string' && data.apkName.trim() ? data.apkName.trim() : null,
    releaseUrl: typeof data.releaseUrl === 'string' ? data.releaseUrl : '',
  };
}

interface NativeUpdateCheckDetail {
  requestId?: string;
  ok?: boolean;
  error?: string;
  release?: unknown;
}

function checkViaNativeBridge(
  repoSlug: string
): Promise<{ ok: true; release: ReleaseInfo } | { ok: false; error: string }> | null {
  if (typeof window === 'undefined') return null;
  const checker = window.MarseAndroidBridge?.checkLatestRelease;
  if (typeof checker !== 'function') return null;

  return new Promise((resolve) => {
    const requestId = `upd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    let settled = false;

    const cleanup = () => {
      window.removeEventListener('marse-update-check', onResult);
      window.clearTimeout(timer);
    };

    const finish = (
      result: { ok: true; release: ReleaseInfo } | { ok: false; error: string }
    ) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    const onResult = (event: Event) => {
      const detail = (event as CustomEvent<NativeUpdateCheckDetail>).detail;
      if (!detail || detail.requestId !== requestId) return;
      if (detail.ok) {
        const release = parseReleaseFromManifest(detail.release);
        if (release) {
          finish({ ok: true, release });
          return;
        }
        finish({
          ok: false,
          error: 'Odpoveď z GitHubu neobsahuje platné informácie o verzii.',
        });
        return;
      }
      finish({
        ok: false,
        error:
          typeof detail.error === 'string' && detail.error.trim()
            ? detail.error.trim()
            : 'Nepodarilo sa overiť aktualizácie.',
      });
    };

    const timer = window.setTimeout(() => {
      finish({
        ok: false,
        error: 'Overovanie aktualizácie vypršalo. Skontrolujte internetové pripojenie.',
      });
    }, 20000);

    window.addEventListener('marse-update-check', onResult);
    try {
      checker.call(window.MarseAndroidBridge, repoSlug, requestId);
    } catch {
      finish({
        ok: false,
        error: 'Nepodarilo sa spustiť natívne overenie aktualizácií.',
      });
    }
  });
}

export async function fetchLatestGithubRelease(
  repoSlug: string
): Promise<{ ok: true; release: ReleaseInfo } | { ok: false; error: string }> {
  const normalized = normalizeRepoSlug(repoSlug);
  if (!normalized) {
    return {
      ok: false,
      error: 'Zadajte platný GitHub repozitár v tvare meno/repozitár.',
    };
  }

  // Prefer native Android bridge (reads github.com/releases/latest redirect — zero API rate limit, never 403)
  const nativePromise = checkViaNativeBridge(normalized);
  if (nativePromise) {
    return nativePromise;
  }

  try {
    const response = await fetch(
      `https://api.github.com/repos/${normalized}/releases/latest`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
        },
      }
    );

    if (response.status === 404) {
      return {
        ok: false,
        error:
          'V repozitári zatiaľ nie je publikované žiadne vydanie (Release). Po prvom zosynchronizovaní počkajte ~2 minúty na dokončenie GitHub Actions buildu.',
      };
    }

    if (response.status === 403) {
      return {
        ok: false,
        error:
          'GitHub dočasne obmedzil API požiadavky z tejto siete (limit 403). Skúste prepnúť na Wi‑Fi alebo to zopakujte o pár minút.',
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        error: `Nepodarilo sa overiť aktualizácie (stav ${response.status}).`,
      };
    }

    const json = await response.json();
    const release = parseLatestRelease(json);
    if (!release) {
      return {
        ok: false,
        error: 'Odpoveď z GitHubu neobsahuje platné informácie o verzii.',
      };
    }

    return { ok: true, release };
  } catch {
    return {
      ok: false,
      error: 'Nepodarilo sa pripojiť k GitHubu. Skontrolujte internetové pripojenie.',
    };
  }
}
