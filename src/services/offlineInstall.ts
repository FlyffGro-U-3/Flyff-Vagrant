// Workbox keys immutable assets by URL, and mutable files by URL plus revision.
export type OfflineEntry = [string,string|null];
export function precacheKey([path,revision]: OfflineEntry, scope: string) {
  const url = new URL(path,scope);
  if (revision) url.searchParams.set('__WB_REVISION__',revision);
  return url.href;
}

async function precache(registration: ServiceWorkerRegistration) {
  if (!('caches' in window)) return;
  const name = (await caches.keys()).find(key=>key.startsWith('workbox-precache-') && key.endsWith(registration.scope));
  if (name) return caches.open(name);
}

export async function offlineFilesPending(entries: OfflineEntry[], registration: ServiceWorkerRegistration) {
  const cache = await precache(registration);
  const keys = new Set((await cache?.keys())?.map(request=>request.url));
  return entries.filter(entry=>!keys.has(precacheKey(entry,registration.scope))).length;
}

// The active controller serves its own index. An older index can still be in
// the shared cache while a different worker is installing.
export async function offlineInstallReady(expectedVersion?: string): Promise<boolean> {
  if (!('serviceWorker' in navigator) || !('caches' in window)) return false;
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration?.active || !navigator.serviceWorker.controller) return false;
  const cache = await precache(registration);
  if (!cache) return false;
  const index = new URL('offline-files.json',registration.scope);
  for (const request of await cache.keys()) {
    const url = new URL(request.url);
    if (url.origin !== index.origin || url.pathname !== index.pathname) continue;
    const response = await cache.match(request);
    const entries = await response?.json() as OfflineEntry[] | undefined;
    if (!entries?.length) continue;
    if (expectedVersion) {
      const entry = entries.find(([path])=>path==='ota-manifest.json');
      if (!entry) continue;
      const marker = await cache.match(precacheKey(entry,registration.scope));
      if (!marker || (await marker.json()).version !== expectedVersion) continue;
    }
    if (await offlineFilesPending(entries,registration)===0) return true;
  }
  return false;
}
