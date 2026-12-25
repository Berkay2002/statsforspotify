import { APP_NAME, BACKGROUND } from "@/lib/constants";

export const dynamic = "force-static";

const { light, dark } = BACKGROUND;
// The colours, the band with a gap and the button are those of globals.css and Notice. Nothing in it is fetched, because nothing could be.
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, viewport-fit=cover"><title>No connection, ${APP_NAME}</title><style>
:root { color-scheme: light dark; background: light-dark(${light}, ${dark}); color: light-dark(#35091a, #ffe9e4); font: 1.125rem/1.4 system-ui, sans-serif; }
body { margin: 0; padding: max(3rem, env(safe-area-inset-top)) 0 2rem; }
h1, a { font-family: "Special Gothic Condensed One", "Arial Narrow", "Helvetica Neue Condensed", system-ui, sans-serif; font-weight: 400; }
h1 { margin: 0; padding: 0 1rem 1.25rem; font-size: clamp(3rem, 14vw, 7rem); line-height: 0.94; }
i { display: block; height: clamp(4.5rem, 10vw, 7rem); background: linear-gradient(90deg, light-dark(#f3a9b9, #54182a) 58%, transparent 58% 72%, light-dark(#f3a9b9, #54182a) 72%); }
p { margin: 0; padding: 1.25rem 1rem; }
a { display: inline-flex; align-items: center; min-height: 4rem; margin-left: 1rem; padding: 0 1.25rem; background: light-dark(#d42a12, #ff5a36); color: light-dark(#fff3ee, #2a0510); font-size: 1.625rem; text-decoration: none; }
a:focus-visible { outline: 3px solid; outline-color: light-dark(#35091a, #ffe9e4); outline-offset: 3px; }
@media (min-width: 768px) { h1, p { padding-inline: 2.5rem; } a { margin-left: 2.5rem; } }
</style></head><body><main><h1>No connection</h1><i></i><p>${APP_NAME} opens again when you are online.</p><a href="">Try again</a></main></body></html>`;

/**
 * The service worker. It keeps nothing: a page is always fetched, and only when that fails for want of a connection it answers with PAGE.
 * Everything else, such as pictures, data and forms, goes past it. components/offline-page.tsx has the switch.
 */
const WORKER = `const PAGE = ${JSON.stringify(PAGE)};
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.registration.navigationPreload?.enable()));
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate" || event.request.method !== "GET") return;
  event.respondWith((async () => {
    try { return (await event.preloadResponse) || (await fetch(event.request)); }
    catch { return new Response(PAGE, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }); }
  })());
});
`;

export const GET = () => new Response(WORKER, { headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" } });
