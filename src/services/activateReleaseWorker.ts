// Older clients cannot ask an installed worker to activate. Make the request
// from inside the install event so they can also receive this release. Workbox
// still has to finish its own precache before the worker can become active.
const worker = self as typeof self & {skipWaiting():Promise<void>};
worker.addEventListener('install', event => {
  (event as Event & {waitUntil(task:Promise<void>):void}).waitUntil(worker.skipWaiting());
});
