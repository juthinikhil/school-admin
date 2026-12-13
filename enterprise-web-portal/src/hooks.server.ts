import type { Handle } from '@sveltejs/kit/hooks';

const PROXY_MAP: [string, string][] = [
  ['/api/auth', 'http://identity-access-service:4000'],
  ['/api/academic', 'http://academics-curriculum-service:4001'],
  ['/api/attendance', 'http://attendance-campus-service:4002'],
  ['/api/billing', 'http://finance-billing-service:4003'],
  ['/api/comms', 'http://communications-portal-service:4004'],
  ['/api/ai', 'http://ai-copilot-gateway:5002'],
  ['/api/hr', 'http://hr-payroll-service:4005'],
  ['/api/admissions', 'http://admissions-crm-service:4006'],
  ['/api/notify', 'http://alerts-notification-service:4007']
];

function applySecurityHeaders(headers: Headers) {
  headers.set('X-Frame-Options', 'DENY');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
}

export const handle: Handle = async ({ event, resolve }) => {
  const { pathname } = event.url;

  if (pathname === '/index.html') {
    return new Response(null, { status: 307, headers: { Location: `/${event.url.search}` } });
  }
  if (pathname.endsWith('.html')) {
    const clean = pathname.slice(0, -5) || '/';
    return new Response(null, { status: 307, headers: { Location: `${clean}${event.url.search}` } });
  }

  if (pathname.startsWith('/api/auth/internal')) {
    return new Response(JSON.stringify({ error: 'Forbidden' }), {
      status: 403,
      headers: { 'content-type': 'application/json' }
    });
  }

  for (const [prefix, target] of PROXY_MAP) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      const rest = pathname.slice(prefix.length) || '/';
      const upstreamUrl = `${target}${rest}${event.url.search}`;
      const fwdHeaders = new Headers();
      const auth = event.request.headers.get('authorization');
      const ct = event.request.headers.get('content-type');
      const tid = event.request.headers.get('x-tenant-id');
      if (auth) fwdHeaders.set('authorization', auth);
      if (ct) fwdHeaders.set('content-type', ct);
      if (tid) fwdHeaders.set('x-tenant-id', tid);

      const hasBody = event.request.method !== 'GET' && event.request.method !== 'HEAD';
      const body = hasBody ? await event.request.arrayBuffer() : undefined;

      try {
        const upstreamRes = await fetch(upstreamUrl, {
          method: event.request.method,
          headers: fwdHeaders,
          body
        });
        const outHeaders = new Headers();
        upstreamRes.headers.forEach((v, k) => {
          if (!['content-encoding', 'content-length', 'transfer-encoding', 'connection'].includes(k.toLowerCase())) {
            outHeaders.set(k, v);
          }
        });
        applySecurityHeaders(outHeaders);
        return new Response(upstreamRes.body, {
          status: upstreamRes.status,
          headers: outHeaders
        });
      } catch (err: any) {
        return new Response(JSON.stringify({ error: 'Upstream service unavailable', details: err?.message || '' }), {
          status: 502,
          headers: { 'content-type': 'application/json' }
        });
      }
    }
  }

  const response = await resolve(event);
  applySecurityHeaders(response.headers);
  return response;
};
