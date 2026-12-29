// Offline support: network first for the page, cache first for hashed assets.
const CACHE = 'armmaker-v1';

async function cachePage(cache, res) {
  const html = await res.clone().text();
  await cache.put('./', res);
  const assets = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((m) => m[1]);
  const missing = [];
  for (const a of assets) if (!(await cache.match(a))) missing.push(a);
  await cache.addAll(missing);
  // The font is named only in the styles. Without it the page still works, so a failure here changes nothing.
  for (const css of assets.filter((x) => x.endsWith('.css'))) {
    const base = new URL(css, self.registration.scope), text = await (await cache.match(css)).text();
    const fonts = [...text.matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g)].map((m) => new URL(m[1], base).href).filter((f) => !f.includes('vietnamese'));
    for (const f of fonts) if (!(await cache.match(f))) await cache.add(f).catch(() => {});
    assets.push(...fonts);
  }
  // The version before stays too: a page opened from an older copy still finds its files.
  const now = assets.map((a) => new URL(a, self.registration.scope).href), seen = await cache.match('./versions'), last = seen ? await seen.json() : [];
  const same = last[0] && now.every((a) => last[0].includes(a)), versions = same ? last : [now, ...last].slice(0, 3);
  await cache.put('./versions', new Response(JSON.stringify(versions)));
  const keep = new Set([...['./', './versions'].map((a) => new URL(a, self.registration.scope).href), ...versions.flat()]);
  for (const req of await cache.keys()) if (!keep.has(req.url)) await cache.delete(req);
}

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(async (c) => cachePage(c, await fetch(`./?fresh=${Date.now()}`, { cache: 'no-store' }))));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        // GitHub Pages lets browsers and its own servers keep a page for 10 minutes; an old page asks for files that are gone.
        const res = await fetch(`./?fresh=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
        if (res.ok) e.waitUntil(cachePage(cache, res.clone()).catch(() => {}));
        return res;
      } catch {
        return (await cache.match('./')) ?? Response.error();
      }
    })());
  } else {
    e.respondWith(caches.match(e.request, { ignoreVary: true }).then((hit) => hit ?? fetch(e.request)));
  }
});
