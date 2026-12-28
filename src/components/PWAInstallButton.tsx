import { useState } from 'react';
import { Check, Download, WifiOff } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { InstallAppDialog } from './InstallAppDialog';

interface PWAInstallButtonProps {
  variant?: 'header' | 'inline' | 'mobile-menu' | 'panel';
  onActionComplete?: () => void;
}

export function PWAInstallButton({
  variant = 'inline',
  onActionComplete,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, platform, swStatus, install } = usePWAInstall();
  const [dialogOpen, setDialogOpen] = useState(false);

  const handleClick = async () => {
    if (isInstallable && !isInstalled) {
      const outcome = await install();
      if (outcome === 'unavailable') {
        setDialogOpen(true);
      } else {
        onActionComplete?.();
      }
      return;
    }
    setDialogOpen(true);
  };

  if (isInstalled && variant !== 'panel') {
    return null;
  }

  const dialog = (
    <InstallAppDialog
      open={dialogOpen}
      onClose={() => setDialogOpen(false)}
      defaultTab={platform}
      isInstallable={isInstallable}
      isInstalled={isInstalled}
      swStatus={swStatus}
      onTriggerNativeInstall={install}
    />
  );

  if (variant === 'header') {
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md border border-rule-strong bg-paper px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-indigo-accent/50 hover:bg-indigo-tint hover:text-indigo-accent whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Install app</span>
        </button>
        {dialog}
      </>
    );
  }

  if (variant === 'mobile-menu') {
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          className="flex min-h-[44px] w-full items-center gap-2 rounded-md border border-rule-strong bg-ivory px-3 text-sm font-medium text-ink transition-colors hover:bg-indigo-tint hover:text-indigo-accent cursor-pointer"
        >
          <Download className="h-4 w-4 shrink-0 text-indigo-accent" aria-hidden="true" />
          <span>{isInstallable ? 'Install NoticeDiff app' : 'Install app & offline guide'}</span>
        </button>
        {dialog}
      </>
    );
  }

  if (variant === 'panel') {
    return (
      <>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            {isInstalled ? (
              <p className="inline-flex items-center gap-2 text-sm font-medium text-emerald-ink">
                <Check className="h-4 w-4" aria-hidden="true" />
                NoticeDiff is installed on this device.
              </p>
            ) : (
              <p className="text-sm font-medium text-ink">
                {isInstallable
                  ? 'Ready to install directly on this device.'
                  : 'Install NoticeDiff for quick standalone access.'}
              </p>
            )}
            <p className="flex items-center gap-1.5 text-xs text-ink-soft">
              <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {swStatus === 'offline-ready'
                  ? 'App shell & local PDF worker cached for offline use.'
                  : swStatus === 'registering'
                    ? 'Offline cache is initializing…'
                    : 'Offline service worker unavailable in this browser context.'}
              </span>
            </p>
          </div>
          {!isInstalled && (
            <button
              type="button"
              onClick={handleClick}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-indigo-accent bg-indigo-tint px-4 py-2 text-sm font-medium text-indigo-accent transition-colors hover:bg-indigo-accent hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {isInstallable ? 'Install app' : 'How to install'}
            </button>
          )}
        </div>
        {dialog}
      </>
    );
  }

  // Default: inline CTA used on Home hero
  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md px-3.5 py-2.5 text-sm font-medium text-indigo-accent transition-colors hover:bg-indigo-tint whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Install app</span>
      </button>
      {dialog}
    </>
  );
}
