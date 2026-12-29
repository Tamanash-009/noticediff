import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Download, Monitor, Smartphone, WifiOff, X } from 'lucide-react';
import { BrandMark } from './BrandMark';
import type { SwStatus } from '../hooks/usePWAInstall';

interface InstallAppDialogProps {
  open: boolean;
  onClose: () => void;
  defaultTab: 'android' | 'ios' | 'desktop';
  isInstallable: boolean;
  isInstalled: boolean;
  swStatus: SwStatus;
  onTriggerNativeInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
}

const SW_STATUS_COPY: Record<SwStatus, { label: string; detail: string; tone: string }> = {
  'offline-ready': {
    label: 'App shell cached',
    detail: 'Static shell and local PDF worker are registered for offline loading in this browser.',
    tone: 'text-emerald-ink',
  },
  registering: {
    label: 'Setting up offline cache',
    detail: 'Service worker is registering in the background. Keep this page open for a moment.',
    tone: 'text-ink-muted',
  },
  'update-available': {
    label: 'Update ready',
    detail: 'A newer version of the app shell is available on reload.',
    tone: 'text-indigo-accent',
  },
  unsupported: {
    label: 'Offline caching unavailable',
    detail: 'This browser or embedded preview context does not expose service workers.',
    tone: 'text-ochre',
  },
  error: {
    label: 'Service worker blocked',
    detail: 'Offline caching could not register (common in private windows or sandboxed previews).',
    tone: 'text-ochre',
  },
};

export function InstallAppDialog({
  open,
  onClose,
  defaultTab,
  isInstallable,
  isInstalled,
  swStatus,
  onTriggerNativeInstall,
}: InstallAppDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<'android' | 'ios' | 'desktop'>(defaultTab);
  const [installFeedback, setInstallFeedback] = useState<string | null>(null);

  useEffect(() => {
    setTab(defaultTab);
    setInstallFeedback(null);
  }, [defaultTab, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const priorFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.querySelector<HTMLElement>('button')?.focus();
    return () => { priorFocus?.focus(); };
  }, [open]);

  if (!open) return null;

  const swInfo = SW_STATUS_COPY[swStatus];

  const handleInstallClick = async () => {
    const outcome = await onTriggerNativeInstall();
    if (outcome === 'accepted') {
      setInstallFeedback('Installation accepted. You can launch NoticeDiff from your home screen or app menu.');
    } else if (outcome === 'dismissed') {
      setInstallFeedback('Install prompt dismissed. You can install any time from the menu below.');
    } else {
      setInstallFeedback('This browser did not fire a direct install prompt here — follow the manual steps below.');
    }
  };

  return createPortal(
    <div
      ref={dialogRef}
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Tab') return;
        const controls = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex="0"]') ?? []);
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }}
    >
      <div className="nd-reveal w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl border border-rule-strong bg-paper shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-rule bg-ivory/70 px-5 py-4">
          <div className="flex items-center gap-3">
            <BrandMark className="h-9 w-9 shrink-0" />
            <div>
              <h2 id="install-dialog-title" className="text-lg font-semibold leading-tight text-ink">
                Install NoticeDiff
              </h2>
              <p className="mt-0.5 text-xs text-ink-soft">
                Local-only app · Works offline after first load
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-stone-warm hover:text-ink cursor-pointer"
            aria-label="Close install dialog"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5">
          {/* Installed banner */}
          {isInstalled && (
            <div className="mb-4 flex items-start gap-2.5 rounded-md border border-emerald-border bg-emerald-tint p-3 text-xs leading-relaxed text-emerald-ink">
              <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>NoticeDiff is already running in standalone app mode on this device.</span>
            </div>
          )}

          {/* Genuine native Chromium prompt button when available */}
          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={handleInstallClick}
              className="mb-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-indigo-accent px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-hover cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Install NoticeDiff now
            </button>
          )}

          {installFeedback && (
            <p role="status" className="mb-4 rounded-md border border-rule bg-stone-warm/70 px-3 py-2 text-xs text-ink">
              {installFeedback}
            </p>
          )}

          {/* Platform tabs */}
          <div
            role="tablist"
            aria-label="Installation instructions by platform"
            className="grid grid-cols-3 gap-1 rounded-md border border-rule bg-stone-warm p-1"
          >
            {(
              [
                { id: 'android', label: 'Android', icon: Smartphone },
                { id: 'ios', label: 'iPhone / iPad', icon: Smartphone },
                { id: 'desktop', label: 'Desktop', icon: Monitor },
              ] as const
            ).map(({ id, label, icon: TabIcon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setTab(id)}
                  className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded px-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active ? 'bg-paper text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <TabIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Platform steps */}
          <div className="mt-4 min-h-[118px] text-sm leading-relaxed text-ink-muted">
            {tab === 'android' && (
              <ol className="space-y-2">
                <li>1. Open NoticeDiff directly in <strong>Chrome</strong> or <strong>Edge</strong> (not inside an embedded preview frame).</li>
                <li>2. Tap the browser menu (<span className="font-mono">⋮</span>) in the top-right corner.</li>
                <li>3. Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
              </ol>
            )}
            {tab === 'ios' && (
              <ol className="space-y-2">
                <li>1. Open NoticeDiff in <strong>Safari</strong> on iPhone or iPad.</li>
                <li>2. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.</li>
                <li>3. Scroll down and select <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</li>
              </ol>
            )}
            {tab === 'desktop' && (
              <ol className="space-y-2">
                <li>1. Open the standalone NoticeDiff URL in <strong>Chrome</strong> or <strong>Edge</strong>.</li>
                <li>2. Click the install icon at the right edge of the address bar, or open menu (<span className="font-mono">⋮</span>) → <strong>Save and share</strong> → <strong>Install NoticeDiff</strong>.</li>
                <li>3. Confirm <strong>Install</strong> to run NoticeDiff in its own app window.</li>
              </ol>
            )}
          </div>

          {/* Honest offline / service worker status */}
          <div className="mt-5 border-t border-rule pt-4 text-xs">
            <div className="flex items-start gap-2.5">
              <WifiOff className={`mt-0.5 h-4 w-4 shrink-0 ${swInfo.tone}`} aria-hidden="true" />
              <div>
                <p className={`font-semibold ${swInfo.tone}`}>{swInfo.label}</p>
                <p className="mt-0.5 leading-relaxed text-ink-soft">
                  {swInfo.detail} Uploaded notice files and pasted text are never stored in cache.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
