/// <reference lib="webworker" />
import { clientsClaim } from "workbox-core";
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { CacheFirst, NetworkFirst, StaleWhileRevalidate } from "workbox-strategies";
import { ExpirationPlugin } from "workbox-expiration";

cleanupOutdatedCaches();
self.skipWaiting();
clientsClaim();

// Precache app shell and built static assets injected by vite-plugin-pwa
precacheAndRoute(self.__WB_MANIFEST);

// SPA navigation: ALWAYS try network first (with no-store) so opening the installed
// PWA immediately loads the latest deployed version without needing to open the browser.
// Falls back to the precached app shell when offline or if the network times out.
const precachedShellFallback = createHandlerBoundToURL("/index.html");
const navigationNetworkFirst = new NetworkFirst({
  cacheName: "nova-app-shell",
  networkTimeoutSeconds: 1.5,
  fetchOptions: { cache: "no-store" },
  plugins: [
    new ExpirationPlugin({
      maxEntries: 5,
      maxAgeSeconds: 60 * 60 * 24,
    }),
  ],
});

const navigationHandler = async (params) => {
  try {
    const response = await navigationNetworkFirst.handle(params);
    if (response && response.ok) return response;
  } catch {
    // Fall through to precached shell when offline
  }
  return precachedShellFallback(params);
};

registerRoute(
  new NavigationRoute(navigationHandler, {
    denylist: [/^\/api\//, /^\/socket\.io\//],
  }),
);

// Cache Google Fonts stylesheets and font files for fast repeat loads
registerRoute(
  ({ url }) => url.origin === "https://fonts.googleapis.com",
  new StaleWhileRevalidate({
    cacheName: "nova-google-fonts-stylesheets",
  }),
);

registerRoute(
  ({ url }) => url.origin === "https://fonts.gstatic.com",
  new CacheFirst({
    cacheName: "nova-google-fonts-webfonts",
    plugins: [
      new ExpirationPlugin({
        maxEntries: 20,
        maxAgeSeconds: 60 * 60 * 24 * 365,
        purgeOnQuotaError: true,
      }),
    ],
  }),
);

// Cache feed/profile images from Cloudinary (never cache videos or API JSON)
registerRoute(
  ({ request, url }) =>
    url.hostname === "res.cloudinary.com" && request.destination === "image",
  new StaleWhileRevalidate({
    cacheName: "nova-media-images",
    plugins: [
      new ExpirationPlugin({
        maxEntries: 200,
        maxAgeSeconds: 60 * 60 * 24 * 30,
        purgeOnQuotaError: true,
      }),
    ],
  }),
);

// Support explicit update activation from the in-app Update Toast
self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

// Handle incoming Web Push notifications
self.addEventListener("push", (event) => {
  let payload = {
    title: "Nova",
    body: "You have a new notification",
    icon: "/pwa-192x192.png",
    badge: "/pwa-192x192.png",
    tag: "nova-general",
    data: { url: "/notifications" },
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  const isTest = payload.data?.type === "test";

  event.waitUntil(
    (async () => {
      // Avoid duplicate OS banners when the user is actively viewing Nova
      if (!isTest) {
        const windowClients = await self.clients.matchAll({
          type: "window",
          includeUncontrolled: true,
        });
        const hasFocusedClient = windowClients.some(
          (client) => client.focused && client.visibilityState === "visible",
        );
        if (hasFocusedClient) return;
      }

      await self.registration.showNotification(payload.title, {
        body: payload.body,
        icon: payload.icon || "/pwa-192x192.png",
        badge: payload.badge || "/pwa-192x192.png",
        tag: payload.tag || "nova-notification",
        renotify: Boolean(payload.renotify),
        vibrate: [120, 60, 120],
        data: payload.data || { url: "/notifications" },
      });
    })(),
  );
});

// Open or focus Nova on notification click
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetPath = event.notification.data?.url || "/";
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          await client.focus();
          if ("navigate" in client) {
            await client.navigate(targetUrl).catch(() => {});
          }
          return;
        }
      }

      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })(),
  );
});
