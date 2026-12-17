// Retire the legacy service worker for /bir-al-umm/.
// The new app and its service worker live at the site root.
self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Delete only the cache owned by the legacy app; leave all other
    // origin caches (including the new root app cache) untouched.
    await caches.delete('bir-v1');
    await self.registration.unregister();

    const clientsList = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    });

    await Promise.all(clientsList
      .filter(client => new URL(client.url).pathname.startsWith('/bir-al-umm/'))
      .map(client => client.navigate('https://hrhr9682-eng.github.io/')));
  })());
});
