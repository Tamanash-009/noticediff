import { useEffect, useState } from 'react';

export type SwStatus =
  | 'unsupported'
  | 'registering'
  | 'offline-ready'
  | 'update-available'
  | 'error';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

// Lightweight module-level pub/sub so main.tsx registerSW callbacks update React state cleanly
let currentSwStatus: SwStatus =
  typeof navigator !== 'undefined' && 'serviceWorker' in navigator
    ? 'registering'
    : 'unsupported';

const swListeners = new Set<(status: SwStatus) => void>();

export function publishSwStatus(next: SwStatus): void {
  currentSwStatus = next;
  for (const listener of swListeners) {
    listener(next);
  }
}

export function getPlatformHint(): 'ios' | 'android' | 'desktop' {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  if (/android/.test(ua)) return 'android';
  return 'desktop';
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [platform, setPlatform] = useState<'ios' | 'android' | 'desktop'>('desktop');
  const [swStatus, setSwStatus] = useState<SwStatus>(currentSwStatus);
  const [updateReadyFn, setUpdateReadyFn] = useState<(() => void) | null>(null);

  useEffect(() => {
    const checkStandalone = () =>
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    setIsInstalled(checkStandalone());
    setPlatform(getPlatformHint());

    const media = window.matchMedia('(display-mode: standalone)');
    const onMediaChange = (e: MediaQueryListEvent) => setIsInstalled(e.matches);
    media.addEventListener?.('change', onMediaChange);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    // Subscribe to real service worker lifecycle events
    const listener = (status: SwStatus) => setSwStatus(status);
    swListeners.add(listener);

    // Reflect existing active controller immediately on repeat loads
    if ('serviceWorker' in navigator) {
      if (navigator.serviceWorker.controller) {
        publishSwStatus('offline-ready');
      } else {
        navigator.serviceWorker.ready
          .then((reg) => {
            if (reg.active && currentSwStatus === 'registering') {
              publishSwStatus('offline-ready');
            }
          })
          .catch(() => {
            publishSwStatus('error');
          });
      }
    } else {
      publishSwStatus('unsupported');
    }

    return () => {
      media.removeEventListener?.('change', onMediaChange);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      swListeners.delete(listener);
    };
  }, []);

  const install = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    // The native event is one-shot. Clear it even if the prompt throws or is dismissed.
    const prompt = deferredPrompt;
    setDeferredPrompt(null);
    try {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        return 'accepted';
      }
      return 'dismissed';
    } catch {
      return 'unavailable';
    }
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    platform,
    isIOS: platform === 'ios',
    isAndroid: platform === 'android',
    swStatus,
    install,
    updateReadyFn,
    setUpdateReadyFn,
  };
}
