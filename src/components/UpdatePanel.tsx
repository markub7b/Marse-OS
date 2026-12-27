import { useEffect, useState } from 'react';
import { CheckCircle2, Download, RefreshCw } from 'lucide-react';
import { getNativeBridge, getNativeDeviceType } from '../logic/androidBridge';
import {
  fetchLatestGithubRelease,
  isNewerVersion,
  normalizeRepoSlug,
  ReleaseInfo,
} from '../logic/updater';
import { TvTextInput } from './TvTextInput';

interface UpdatePanelProps {
  savedRepo: string;
  onSaveRepo: (repo: string) => void;
  availableRelease: ReleaseInfo | null;
  onReleaseDetected: (release: ReleaseInfo | null) => void;
}

interface NativeDownloadProgress {
  status: 'idle' | 'downloading' | 'installing' | 'permission' | 'error';
  percent: number;
  error: string;
}

export function UpdatePanel({
  savedRepo,
  onSaveRepo,
  availableRelease,
  onReleaseDetected,
}: UpdatePanelProps) {
  const bridge = getNativeBridge();
  const nativeDeviceType = getNativeDeviceType();
  const currentVersion = bridge?.getAppVersionName?.() || '1.0.0';
  const builtInRepo = bridge?.getUpdateRepo?.() || '';
  const initialRepo = savedRepo || builtInRepo;

  const [repoInput, setRepoInput] = useState(initialRepo);
  const [checking, setChecking] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloadState, setDownloadState] = useState<NativeDownloadProgress>({
    status: 'idle',
    percent: 0,
    error: '',
  });

  // Listen for live native APK download progress events from MainActivity.kt
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<NativeDownloadProgress>).detail;
      if (!detail) return;
      setDownloadState({
        status: detail.status ?? 'idle',
        percent: typeof detail.percent === 'number' ? detail.percent : 0,
        error: typeof detail.error === 'string' ? detail.error : '',
      });
    };
    window.addEventListener('marse-update-progress', handler);
    return () => window.removeEventListener('marse-update-progress', handler);
  }, []);

  const handleCheckUpdates = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (checking) return;
    setErrorMessage(null);
    setStatusMessage(null);

    const normalized = normalizeRepoSlug(repoInput);
    if (!normalized) {
      setErrorMessage('Zadajte GitHub repozitár v tvare meno/repozitár (napr. jozef/marse-os).');
      return;
    }

    if (normalized !== savedRepo) {
      onSaveRepo(normalized);
      setRepoInput(normalized);
    }

    setChecking(true);
    const result = await fetchLatestGithubRelease(normalized);
    setChecking(false);

    if (!result.ok) {
      setErrorMessage(result.error);
      onReleaseDetected(null);
      return;
    }

    const { release } = result;
    if (isNewerVersion(release.version, currentVersion)) {
      onReleaseDetected(release);
      setStatusMessage(`Našla sa novšia verzia Marse OS v${release.version}.`);
    } else {
      onReleaseDetected(null);
      setStatusMessage(`Máte nainštalovanú najnovšiu verziu Marse OS (v${currentVersion}).`);
    }
  };

  const handleInstallUpdate = () => {
    if (downloadState.status === 'downloading' || !availableRelease?.apkUrl) return;
    if (bridge?.downloadAndInstallUpdate) {
      setDownloadState({ status: 'downloading', percent: 1, error: '' });
      bridge.downloadAndInstallUpdate(availableRelease.apkUrl);
    }
  };

  return (
    <div
      data-testid="update-panel"
      className="marse-surface p-6 rounded-2xl space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-medium text-white">
            Aktualizácie Marse OS
          </h2>
          <p className="text-xs text-zinc-400 mt-1 tabular-nums">
            Aktuálna verzia: v{currentVersion} ·{' '}
            {bridge
              ? nativeDeviceType === 'phone'
                ? 'Android telefón'
                : 'Android TV aplikácia'
              : 'Webový náhľad'}
          </p>
        </div>

        <button
          type="button"
          data-tv-id="check-updates-btn"
          aria-disabled={checking}
          onClick={() => handleCheckUpdates()}
          className={`tv-focusable inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 whitespace-nowrap shrink-0 ${
            checking ? 'opacity-65' : ''
          }`}
        >
          <RefreshCw
            className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{checking ? 'Overujem...' : 'Skontrolovať aktualizácie'}</span>
        </button>
      </div>

      {/* GitHub Repository source input */}
      <form onSubmit={handleCheckUpdates} className="space-y-2">
        <label
          htmlFor="marse-update-repo"
          className="block text-xs font-medium text-zinc-300"
        >
          GitHub repozitár pre aktualizácie
        </label>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <TvTextInput
            id="marse-update-repo"
            tvId="update-repo-input"
            wrapperClassName="flex-1"
            type="text"
            value={repoInput}
            onChange={(e) => {
              setRepoInput(e.target.value);
              if (errorMessage) setErrorMessage(null);
            }}
            placeholder="napr. vase-meno/marse-os"
            className="tv-focusable w-full px-3.5 pr-20 py-2.5 text-sm font-mono bg-white/[0.05] border border-white/12 rounded-xl text-white placeholder:text-zinc-500"
          />
          <button
            type="submit"
            data-tv-id="save-update-repo-btn"
            className="tv-focusable px-4 py-2.5 text-xs font-medium rounded-xl bg-white/[0.08] text-zinc-100 hover:bg-white/[0.16] border border-white/12 whitespace-nowrap shrink-0"
          >
            Uložiť a overiť
          </button>
        </div>
        <p className="text-xs text-zinc-400">
          Pri každej zmene nahranej na GitHub sa automaticky zostaví nová verzia APK a Marse OS si
          ju dokáže stiahnuť jedným kliknutím priamo do zariadenia.
        </p>
      </form>

      {/* Error feedback */}
      {errorMessage && (
        <p role="alert" className="text-xs text-red-400">
          {errorMessage}
        </p>
      )}

      {/* Up-to-date status */}
      {statusMessage && !availableRelease && (
        <div className="flex items-center gap-2.5 text-sm text-zinc-200 pt-1">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Available Update Banner & Installer */}
      {availableRelease && (
        <div className="p-4 rounded-xl bg-white/[0.06] border border-white/20 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-white">
                Nová verzia Marse OS v{availableRelease.version}
              </p>
              <p className="text-xs text-zinc-400 mt-0.5">
                {availableRelease.apkName || 'MarseOS-AndroidTV.apk'}
              </p>
            </div>

            {availableRelease.apkUrl &&
              (bridge?.downloadAndInstallUpdate ? (
                <button
                  type="button"
                  data-tv-id="install-update-btn"
                  aria-disabled={downloadState.status === 'downloading'}
                  onClick={handleInstallUpdate}
                  className={`tv-focusable inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-white text-zinc-950 hover:bg-zinc-200 whitespace-nowrap shrink-0 ${
                    downloadState.status === 'downloading' ? 'opacity-65' : ''
                  }`}
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {downloadState.status === 'downloading'
                      ? `Sťahujem (${downloadState.percent} %)`
                      : 'Stiahnuť a nainštalovať'}
                  </span>
                </button>
              ) : (
                <a
                  href={availableRelease.apkUrl}
                  download
                  className="tv-focusable inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-white text-zinc-950 hover:bg-zinc-200 whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Stiahnuť APK</span>
                </a>
              ))}
          </div>

          {downloadState.status === 'downloading' && (
            <div className="space-y-1.5">
              <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-150"
                  style={{ width: `${downloadState.percent}%` }}
                />
              </div>
              <p className="text-xs text-zinc-300 tabular-nums">
                Sťahovanie aktualizácie… {downloadState.percent} %
              </p>
            </div>
          )}

          {downloadState.status === 'installing' && (
            <div className="space-y-1">
              <p className="text-xs text-zinc-200">
                Stiahnuté. Potvrďte aktualizáciu v okne Android inštalátora.
              </p>
              <p className="text-[11px] text-zinc-400">
                Ak prechádzate zo staršej testovacej verzie a Android vypíše „Aplikácia nebola
                nainštalovaná“, odinštalujte starú verziu raz a nainštalujte novú — všetky ďalšie
                aktualizácie už prebehnú priamo.
              </p>
            </div>
          )}

          {(downloadState.status === 'error' || downloadState.status === 'permission') &&
            downloadState.error && (
              <p role="alert" className="text-xs text-amber-300">
                {downloadState.error}
              </p>
            )}
        </div>
      )}
    </div>
  );
}
