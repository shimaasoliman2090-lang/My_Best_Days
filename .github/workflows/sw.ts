/// <reference lib="webworker" />

import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

const RECEIPT_CACHE = 'my-best-60-push-receipts';
const RECEIPT_KEY = '/__push_receipt__';

self.skipWaiting();
clientsClaim();

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

const navNetworkFirst = new NetworkFirst({
  cacheName: 'my-best-60-pages',
  networkTimeoutSeconds: 3,
});

// Offline-resilient page navigation with precached index.html fallback
registerRoute(
  ({ request, url }) =>
    request.mode === 'navigate' &&
    !url.pathname.startsWith('/downloads/') &&
    !url.pathname.startsWith('/api/'),
  async (options) => {
    try {
      const response = await navNetworkFirst.handle(options);
      if (response) return response;
    } catch {
      // Offline: fall through to precached app shell
    }
    const fallback = await matchPrecache('/index.html');
    return fallback || Response.error();
  }
);

// Cache Google Fonts stylesheets & font files
registerRoute(
  ({ url }) => url.origin === 'https://fonts.googleapis.com',
  new StaleWhileRevalidate({
    cacheName: 'google-fonts-stylesheets',
  })
);

registerRoute(
  ({ url }) => url.origin === 'https://fonts.gstatic.com',
  new CacheFirst({
    cacheName: 'google-fonts-webfonts',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 20,
        maxAgeSeconds: 60 * 60 * 24 * 365,
      }),
    ],
  })
);

// Cache images & icons
registerRoute(
  ({ request }) => request.destination === 'image',
  new CacheFirst({
    cacheName: 'my-best-60-images',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 40,
        maxAgeSeconds: 60 * 60 * 24 * 90,
      }),
    ],
  })
);

interface PushPayload {
  title?: string;
  body?: string;
  url?: string;
  tag?: string;
  testId?: string;
  sentAt?: string;
}

self.addEventListener('push', (event: PushEvent) => {
  let payload: PushPayload = {
    title: 'أنا.. نسخة أجمل',
    body: 'تذكير لطيف بمهامكِ اليومية في رحلة الستين يوماً.',
    url: '/',
    tag: 'my-best-60-reminder',
  };

  if (event.data) {
    try {
      const parsed = event.data.json() as PushPayload;
      payload = { ...payload, ...parsed };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  const receipt = {
    title: payload.title || 'أنا.. نسخة أجمل',
    body: payload.body || '',
    tag: payload.tag || 'my-best-60-reminder',
    testId: payload.testId || null,
    sentAt: payload.sentAt || null,
    receivedAt: new Date().toISOString(),
  };

  const notifyPromise = self.registration.showNotification(
    receipt.title,
    {
      body: receipt.body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      dir: 'rtl',
      lang: 'ar',
      tag: receipt.tag,
      data: { url: payload.url || '/' },
    }
  );

  const persistReceiptPromise = caches
    .open(RECEIPT_CACHE)
    .then((cache) =>
      cache.put(
        RECEIPT_KEY,
        new Response(JSON.stringify(receipt), {
          headers: { 'Content-Type': 'application/json' },
        })
      )
    )
    .catch(() => undefined);

  const broadcastPromise = (async () => {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('my-best-60-push');
        channel.postMessage({ type: 'PUSH_RECEIVED', receipt });
        channel.close();
      }
      const clients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      for (const client of clients) {
        client.postMessage({ type: 'PUSH_RECEIVED', receipt });
      }
    } catch {
      // Ignore broadcast errors when no clients are open
    }
  })();

  event.waitUntil(
    Promise.all([notifyPromise, persistReceiptPromise, broadcastPromise])
  );
});

self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data as { url?: string } | undefined)?.url || '/';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            return client.focus();
          }
        }
        return self.clients.openWindow(targetUrl);
      })
  );
});
