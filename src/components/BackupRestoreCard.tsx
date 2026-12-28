import { useRef, useState } from 'react';
import { Check, Copy, Download, FileUp, FolderSync } from 'lucide-react';
import {
  createBackupJson,
  getBackupFilename,
  parseBackupJson,
} from '../logic/backup';
import { LauncherState } from '../types/launcher';

interface BackupRestoreCardProps {
  state: LauncherState;
  onImportState: (nextState: LauncherState) => void;
  onFeedback?: (message: string) => void;
}

export function BackupRestoreCard({
  state,
  onImportState,
  onFeedback,
}: BackupRestoreCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const reportSuccess = (msg: string) => {
    setErrorMessage(null);
    setStatusMessage(msg);
    onFeedback?.(msg);
  };

  const reportError = (msg: string) => {
    setStatusMessage(null);
    setErrorMessage(msg);
  };

  const handleDownload = () => {
    try {
      const json = createBackupJson(state);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = getBackupFilename();
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      reportSuccess('Záloha bola uložená ako JSON súbor.');
    } catch {
      reportError('Nepodarilo sa vytvoriť súbor zálohy. Skúste ju skopírovať.');
    }
  };

  const handleCopy = async () => {
    const json = createBackupJson(state);
    try {
      await navigator.clipboard.writeText(json);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
      reportSuccess('Záloha bola skopírovaná do schránky.');
    } catch {
      setPasteOpen(true);
      setPasteText(json);
      reportSuccess('JSON záloha je pripravená nižšie na ručné skopírovanie.');
    }
  };

  const applyImportJson = (raw: string) => {
    const res = parseBackupJson(raw);
    if (!res.ok) {
      reportError(res.error);
      return;
    }
    onImportState(res.state);
    setPasteOpen(false);
    setPasteText('');
    reportSuccess(
      `Obnovené: ${res.summary.favoriteCount} TV obľúbených · ${res.summary.phoneFavoriteCount} mobilných · ${res.summary.hiddenCount} skrytých · ${res.summary.widgetCount} widgetov.`
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      applyImportJson(text);
    } catch {
      reportError('Súbor sa nepodarilo prečítať.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="marse-surface relative overflow-hidden p-6 rounded-[24px] space-y-4">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent"
      />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <FolderSync className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
          <h2 className="font-display text-xl font-medium tracking-[-0.015em] text-white">
            Záloha a obnova rozloženia
          </h2>
        </div>
        <p className="text-xs text-zinc-400 tabular-nums">
          {state.favoriteAppIds.length} TV · {state.phoneFavoriteAppIds.length} mobil · {state.hiddenAppIds?.length ?? 0} skrytých
        </p>
      </div>

      <p className="text-sm text-zinc-300 leading-relaxed">
        Exportujte si všetky pripnuté aplikácie, widgety, pozadie, skryté položky aj poznámky do
        jedného súboru a jednoducho ich obnovte alebo preneste na ďalšie zariadenie.
      </p>

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          data-tv-id="backup-download-btn"
          onClick={handleDownload}
          className="tv-focusable inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-full bg-white text-zinc-950 hover:bg-zinc-200 text-xs font-semibold whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Exportovať zálohu</span>
        </button>

        <button
          type="button"
          data-tv-id="backup-copy-btn"
          onClick={handleCopy}
          className="tv-focusable inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.14] text-white text-xs font-medium whitespace-nowrap"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
          ) : (
            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>{copied ? 'Skopírované' : 'Kopírovať JSON'}</span>
        </button>

        <button
          type="button"
          data-tv-id="backup-import-file-btn"
          onClick={() => fileInputRef.current?.click()}
          className="tv-focusable inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.14] text-white text-xs font-medium whitespace-nowrap"
        >
          <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Obnoviť zo súboru</span>
        </button>

        <button
          type="button"
          data-tv-id="backup-paste-toggle-btn"
          onClick={() => setPasteOpen((v) => !v)}
          className="tv-focusable inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-full bg-white/[0.04] hover:bg-white/[0.10] border border-white/[0.10] text-zinc-200 text-xs font-medium whitespace-nowrap"
        >
          <span>{pasteOpen ? 'Skryť JSON editor' : 'Vložiť JSON'}</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={handleFileChange}
          className="hidden"
          aria-hidden="true"
        />
      </div>

      {pasteOpen && (
        <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
          <textarea
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            rows={5}
            aria-label="JSON dáta zálohy Marse OS"
            placeholder='{"format": "marse-os-backup", ...}'
            className="w-full p-3 rounded-2xl bg-black/40 border border-white/[0.12] font-mono text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-white/35"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-tv-id="backup-apply-paste-btn"
              onClick={() => applyImportJson(pasteText)}
              className="tv-focusable px-4 py-2 min-h-[40px] rounded-full bg-white text-zinc-950 text-xs font-semibold"
            >
              Obnoviť z vloženého JSON
            </button>
            <button
              type="button"
              onClick={() => {
                setPasteOpen(false);
                setPasteText('');
              }}
              className="tv-focusable px-4 py-2 min-h-[40px] rounded-full bg-white/[0.06] text-zinc-300 text-xs font-medium"
            >
              Zrušiť
            </button>
          </div>
        </div>
      )}

      {statusMessage && (
        <p role="status" className="text-xs text-emerald-300">
          {statusMessage}
        </p>
      )}
      {errorMessage && (
        <p role="alert" className="text-xs text-rose-300">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
