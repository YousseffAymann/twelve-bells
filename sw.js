/* The partner's own songs and films, asked for as if they were files on this site (own/...). Nothing is stored here or
 * on any server: each piece is fetched by the page, down the line between the two players. Everything else goes by untouched. */
const TYPES = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', flac: 'audio/flac' };
const HOME = new URL('./own/', self.registration.scope).pathname;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('message', (e) => { if (e.data === 'claim') e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (u.origin === self.location.origin && u.pathname.startsWith(HOME)) e.respondWith(piece(e, u.pathname.slice(HOME.length)));
});
function ask(client, path, from) {
  return new Promise((res) => {
    const c = new MessageChannel(), t = setTimeout(() => res(null), 90000);
    c.port1.onmessage = (m) => { clearTimeout(t); res(m.data); };
    client.postMessage({ own: path, from }, [c.port2]);
  });
}
async function piece(e, path) {
  const client = await self.clients.get(e.clientId);
  if (!client) return new Response(null, { status: 404 });
  const type = TYPES[path.split('.').pop().toLowerCase()] || 'application/octet-stream', range = /bytes=(\d+)-(\d*)/.exec(e.request.headers.get('range') || '');
  if (range) {
    /* one piece of what was asked for: the player comes back for the next, so no request is ever left hanging open */
    const from = Number(range[1]), r = await ask(client, path, from);
    if (!r) return new Response(null, { status: 504 });
    if (from >= r.size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${r.size}` } });
    const to = Math.min(from + r.buf.byteLength, range[2] ? Number(range[2]) + 1 : r.size, r.size), buf = r.buf.byteLength > to - from ? r.buf.slice(0, to - from) : r.buf;
    return new Response(buf, { status: 206, headers: { 'Content-Type': type, 'Content-Length': String(to - from), 'Content-Range': `bytes ${from}-${to - 1}/${r.size}`, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' } });
  }
  /* the whole of a small one (subtitles) */
  const parts = []; let at = 0, size = 1;
  while (at < size) { const r = await ask(client, path, at); if (!r || !r.buf.byteLength || r.size > 2e7) return new Response(null, { status: 504 }); parts.push(r.buf); at += r.buf.byteLength; size = r.size; }
  return new Response(new Blob(parts), { status: 200, headers: { 'Content-Type': type, 'Cache-Control': 'no-store' } });
}
