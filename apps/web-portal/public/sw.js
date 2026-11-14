// Purpose: Service Worker for GramDrishti PWA offline field data collection.
// Why it exists: Enables zero-connectivity field work by precaching app shell & static assets,
// and providing offline fallback navigation for rural field surveyors.

const STATIC_CACHE = 'gramdrishti-static-v1';
const RUNTIME_CACHE = 'gramdrishti-runtime-v1';

const APP_SHELL_URLS = [
  '/',
  '/app',
  '/signin',
  '/report',
];

const STATIC_ASSETS = [
  '/manifest.json',
  '/brand/logo-mark.png',
  '/brand/logo-full.png',
  '/brand/favicon-32x32.png',
  '/brand/apple-touch-icon.png',
];

const PRECACHE_URLS = [...APP_SHELL_URLS, ...STATIC_ASSETS];

// Install: precache application shell and core brand assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then(async (cache) => {
      // Use allSettled so individual missing assets don't abort SW installation
      const promises = PRECACHE_URLS.map(async (url) => {
        try {
          const response = await fetch(url, { cache: 'no-cache' });
          if (response.ok) {
            await cache.put(url, response);
          }
        } catch {
          // In offline or initial boot environments, some routes may not be reachable
        }
      });
      await Promise.allSettled(promises);
      return self.skipWaiting();
    }),
  );
});

// Activate: clean up outdated GramDrishti caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      const deletions = cacheNames
        .filter((name) => name.startsWith('gramdrishti-') && name !== STATIC_CACHE && name !== RUNTIME_CACHE)
        .map((name) => caches.delete(name));
      return Promise.all(deletions);
    }).then(() => self.clients.claim()),
  );
});

// Fetch: route requests according to strategy
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Only handle HTTP/HTTPS GET requests
  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);

  // Skip unsupported schemes (chrome-extension, etc.)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return;
  }

  // 1. Navigation requests (App Shell fallback)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, clone));
          }
          return networkResponse;
        })
        .catch(async () => {
          // Try matching the requested URL in cache
          const cachedPage = await caches.match(request);
          if (cachedPage) {
            return cachedPage;
          }

          // If requesting /report, fallback to cached /report shell
          if (url.pathname === '/report') {
            const reportShell = await caches.match('/report');
            if (reportShell) {
              return reportShell;
            }
          }

          // Fallback to cached app shell
          const appShell = await caches.match('/app');
          if (appShell) {
            return appShell;
          }

          const rootShell = await caches.match('/');
          if (rootShell) {
            return rootShell;
          }

          // Fallback offline HTML response
          return new Response(
            `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>GramDristi — Offline</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f3f6f7; color: #18231f; margin: 0; padding: 2rem; display: flex; align-items: center; justify-content: center; min-height: 100vh; text-align: center; }
    .card { background: #ffffff; border: 1px solid #d7d9d2; border-radius: 12px; padding: 2.5rem; max-width: 480px; box-shadow: 0 10px 28px rgba(24, 35, 31, 0.055); }
    h1 { color: #205f49; margin-top: 0; }
    p { color: #55625d; line-height: 1.5; }
    .btn { display: inline-block; background: #205f49; color: #ffffff; padding: 0.75rem 1.5rem; border-radius: 8px; text-decoration: none; font-weight: 600; margin-top: 1rem; }
  </style>
</head>
<body>
  <div class="card">
    <h1>GramDristi — Offline Mode</h1>
    <p>Network connectivity is currently unavailable. You can continue collecting surveys and diagnostic evidence offline; records will sync when connection returns.</p>
    <a href="/app" class="btn">Open Field Workspace</a>
  </div>
</body>
</html>`,
            {
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
              status: 200,
            },
          );
        }),
    );
    return;
  }

  // 2. Static Next.js chunks and Brand assets (Cache-first)
  const isStaticAsset =
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/brand/') ||
    url.pathname.startsWith('/images/') ||
    url.pathname === '/manifest.json' ||
    url.pathname === '/favicon.ico';

  if (isStaticAsset) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }

        return fetch(request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, clone));
          }
          return networkResponse;
        });
      }),
    );
    return;
  }

  // 3. API requests: network-first, with graceful offline JSON fallback
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request).catch(() => {
        return new Response(
          JSON.stringify({
            error: 'OFFLINE_UNAVAILABLE',
            message: 'Network is unreachable. Action should be queued locally.',
            offline: true,
          }),
          {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }),
    );
    return;
  }

  // 4. Default: Stale-while-revalidate for other resources
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const fetchPromise = fetch(request).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const clone = networkResponse.clone();
          caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, clone));
        }
        return networkResponse;
      }).catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    }),
  );
});

// Message listener for client coordination
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
