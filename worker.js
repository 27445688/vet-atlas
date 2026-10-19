// Static assets ignore Range headers, but Safari/iOS only play <video> when the server answers byte ranges
// with 206. This Worker runs only for /video/* (see run_worker_first) and slices the asset itself.
const VIDEO_CACHE = 'public, max-age=604800';

export default {
  async fetch(request, env) {
    const res = await env.ASSETS.fetch(new Request(request.url, { method: request.method, headers: { Accept: request.headers.get('Accept') || '*/*' } }));
    if (!res.ok) return res;
    const headers = new Headers(res.headers);
    headers.set('Accept-Ranges', 'bytes');
    headers.set('Cache-Control', VIDEO_CACHE);

    const range = request.headers.get('Range');
    const m = range && /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!m || (m[1] === '' && m[2] === '') || request.method !== 'GET') return new Response(res.body, { status: res.status, headers });

    const buf = await res.arrayBuffer();
    const size = buf.byteLength;
    let start, end;
    if (m[1] === '') { start = Math.max(0, size - Number(m[2])); end = size - 1; } // suffix range: last N bytes
    else { start = Number(m[1]); end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1); }
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });

    headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
    headers.set('Content-Length', String(end - start + 1));
    return new Response(buf.slice(start, end + 1), { status: 206, headers });
  },
};
