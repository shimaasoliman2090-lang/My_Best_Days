import { precacheAndRoute, matchPrecache } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

// Cache the app files during installation
precacheAndRoute(self.__WB_MANIFEST);

// Open the app offline, including pages with query parameters
registerRoute(
  new NavigationRoute(
    async () => {
      const cached = await matchPrecache('/index.html');
      return cached ?? fetch('/index.html');
    },
    {
      denylist: [/^\/downloads\//],
    }
  )
);
