export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

/**
 * Checks whether Notina is already running as an installed full-screen / standalone PWA.
 */
export function isRunningAsInstalledPwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: standalone)').matches
  );
}

export function isIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) && !('MSStream' in window);
}

export function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
  };
  return Boolean(el.requestFullscreen || el.webkitRequestFullscreen);
}

export function isInFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  return Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
}

export async function toggleBrowserFullscreen(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const doc = document as Document & {
    webkitExitFullscreen?: () => Promise<void> | void;
    webkitFullscreenElement?: Element | null;
  };
  const el = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
  };

  try {
    if (document.fullscreenElement || doc.webkitFullscreenElement) {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      return false;
    } else {
      if (el.requestFullscreen) {
        await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      }
      // Best-effort portrait lock while in fullscreen on Android Chrome
      try {
        const orient = screen.orientation as ScreenOrientation & {
          lock?: (o: string) => Promise<void>;
        };
        await orient?.lock?.('portrait');
      } catch {
        // Ignore if unsupported
      }
      return true;
    }
  } catch {
    return isInFullscreen();
  }
}

/**
 * Keeps the phone screen awake while a child plays with Notina (Wake Lock API).
 */
export class ScreenWakeLockController {
  private sentinel: WakeLockSentinelLike | null = null;
  private active = false;

  public async enable(): Promise<void> {
    this.active = true;
    await this.requestLock();
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private async requestLock(): Promise<void> {
    if (!this.active || typeof navigator === 'undefined') return;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock) return;
    try {
      this.sentinel = await nav.wakeLock.request('screen');
    } catch {
      // Ignore if denied or unsupported (e.g. non-HTTPS)
    }
  }

  private onVisibilityChange = (): void => {
    if (document.visibilityState === 'visible' && this.active) {
      void this.requestLock();
    }
  };

  public dispose(): void {
    this.active = false;
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    void this.sentinel?.release().catch(() => {});
    this.sentinel = null;
  }
}
