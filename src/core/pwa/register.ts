import { SW_SCOPE, SW_URL } from '../deploy';

export interface UpdateControls {
  /** Activates the waiting version and reloads once it controls the page. */
  applyUpdate: () => void;
}

export interface RegisterOptions {
  /** Called when a new version is installed and waiting. */
  onUpdateReady: (controls: UpdateControls) => void;
}

/** Registers the service worker (production only; the caller decides) and reports updates. */
export function registerServiceWorker({ onUpdateReady }: RegisterOptions): void {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  let reloading = false;

  const offer = (waiting: ServiceWorker) =>
    onUpdateReady({
      applyUpdate: () => {
        sw.addEventListener('controllerchange', () => {
          if (reloading) return;
          reloading = true;
          window.location.reload();
        });
        waiting.postMessage({ type: 'SKIP_WAITING' });
      },
    });

  sw.register(SW_URL, { scope: SW_SCOPE })
    .then((registration) => {
      // Only a page that already has a controller is being updated; on the very first
      // install the new worker just takes over and nothing is offered.
      if (registration.waiting && sw.controller) offer(registration.waiting);
      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        installing?.addEventListener('statechange', () => {
          if (installing.state === 'installed' && sw.controller) offer(installing);
        });
      });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void registration.update().catch(() => {});
      });
    })
    .catch(() => {
      // Registration can fail (private mode, unsupported context); the app still works online.
    });
}
