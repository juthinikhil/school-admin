import type { Handle } from '@sveltejs/kit/hooks';

const env: Record<string, string | undefined> = (globalThis as any).process?.env ?? {};

const PROXY_MAP: [string, string][] = [
  ['/api/auth', env.IDENTITY_URL || 'http://identity-access-service:4000'],
  ['/api/academic', env.ACADEMIC_URL || 'http://academics-curriculum-service:4001'],
  ['/api/attendance', env.ATTENDANCE_URL || 'http://attendance-campus-service:4002'],
  ['/api/billing', env.BILLING_URL || 'http://finance-billing-service:4003'],
  ['/api/comms', env.COMMS_URL || 'http://communications-portal-service:4004'],
  ['/api/ai', env.AI_URL || 'http://ai-copilot-gateway:5002'],
  ['/api/hr', env.HR_URL || 'http://hr-payroll-service:4005'],
  ['/api/admissions', env.ADMISSIONS_URL || 'http://admissions-crm-service:4006'],
  ['/api/notify', env.NOTIFY_URL || 'http://alerts-notification-service:4007'],
  ['/api/hostel', env.HOSTEL_URL || 'http://hostel-mess-service:4008'],
  ['/api/whatsapp', env.WHATSAPP_BRIDGE_URL || 'http://whatsapp-bridge-service:4009']
];

const FORWARD_HEADERS = [
  'authorization',
  'content-type',
  'cookie',
  'accept',
  'last-event-id',
  'user-agent',
  'x-tenant-id',
  'x-request-id',
  'x-webhook-signature',
  'x-real-ip',
  'x-forwarded-for',
  'x-forwarded-proto'
];

function applySecurityHeaders(headers: Headers) {
  headers.set('X-Frame-Options', 'DENY');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
}

function normalizePath(raw: string): string {
  try {
    return decodeURIComponent(raw).replace(/\/{2,}/g, '/');
  } catch {
    return raw.replace(/\/{2,}/g, '/');
  }
}

export const handle: Handle = async ({ event, resolve }) => {
  const { pathname } = event.url;
  const safePath = normalizePath(pathname);

  if (pathname === '/index.html') {
    return new Response(null, { status: 307, headers: { Location: `/${event.url.search}` } });
  }
  if (safePath.endsWith('.html') && safePath.startsWith('/') && !safePath.startsWith('//')) {
    const clean = safePath.slice(0, -5) || '/';
    return new Response(null, { status: 307, headers: { Location: `${clean}${event.url.search}` } });
  }

  if (/^\/api\/[^/]+\/internal(\/|$)/.test(safePath)) {
    const headers = new Headers({ 'content-type': 'application/json' });
    applySecurityHeaders(headers);
    return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers });
  }

  for (const [prefix, target] of PROXY_MAP) {
    if (safePath === prefix || safePath.startsWith(`${prefix}/`)) {
      const rest = safePath.slice(prefix.length) || '/';
      const upstreamUrl = `${target}${rest}${event.url.search}`;
      const fwdHeaders = new Headers();
      for (const name of FORWARD_HEADERS) {
        const val = event.request.headers.get(name);
        if (val) fwdHeaders.set(name, val);
      }
      if (!fwdHeaders.has('x-forwarded-for')) {
        try {
          const clientIp = event.getClientAddress();
          if (clientIp) fwdHeaders.set('x-forwarded-for', clientIp);
        } catch {
          // Prerender or socket without remote address
        }
      }

      const hasBody = event.request.method !== 'GET' && event.request.method !== 'HEAD';
      const body = hasBody ? await event.request.arrayBuffer() : undefined;

      try {
        const upstreamRes = await fetch(upstreamUrl, {
          method: event.request.method,
          headers: fwdHeaders,
          body,
          signal: event.request.signal
        });
        const outHeaders = new Headers();
        upstreamRes.headers.forEach((v, k) => {
          const lower = k.toLowerCase();
          if (!['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'set-cookie'].includes(lower)) {
            outHeaders.set(k, v);
          }
        });
        const cookies = typeof upstreamRes.headers.getSetCookie === 'function' ? upstreamRes.headers.getSetCookie() : [];
        for (const c of cookies) outHeaders.append('set-cookie', c);
        if (safePath.endsWith('/events/stream')) {
          outHeaders.set('X-Accel-Buffering', 'no');
        }
        applySecurityHeaders(outHeaders);
        return new Response(upstreamRes.body, {
          status: upstreamRes.status,
          headers: outHeaders
        });
      } catch {
        const headers = new Headers({ 'content-type': 'application/json' });
        applySecurityHeaders(headers);
        return new Response(JSON.stringify({ error: 'Upstream service unavailable' }), { status: 502, headers });
      }
    }
  }

  const response = await resolve(event);
  applySecurityHeaders(response.headers);
  return response;
};
