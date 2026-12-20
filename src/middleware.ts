import { NextResponse, type NextRequest } from 'next/server';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // 1. CSRF Cross-Origin Protection on state-changing API endpoints
  // (Exempts /api/webhooks/payment which receives server-to-server bank callbacks verified via secret token)
  if (
    pathname.startsWith('/api/') &&
    pathname !== '/api/webhooks/payment' &&
    STATE_CHANGING_METHODS.has(req.method)
  ) {
    const origin = req.headers.get('origin');
    if (origin) {
      try {
        const originHost = new URL(origin).host;
        const targetHost =
          req.headers.get('x-forwarded-host') || req.headers.get('host') || req.nextUrl.host;
        if (targetHost && originHost !== targetHost) {
          return NextResponse.json(
            { error: 'Yêu cầu chéo trang không hợp lệ (CSRF Protection).' },
            { status: 403 }
          );
        }
      } catch {
        return NextResponse.json(
          { error: 'Origin không hợp lệ.' },
          { status: 403 }
        );
      }
    }
  }

  const res = NextResponse.next();

  // 2. Prevent caching of any PII, session, order, or Admin endpoints on shared browsers/proxies
  const isSensitivePath =
    pathname.startsWith('/api/auth') ||
    pathname.startsWith('/api/orders') ||
    pathname.startsWith('/api/admin') ||
    pathname.startsWith('/api/settings') ||
    pathname.startsWith('/api/webhooks') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/tai-khoan');

  if (isSensitivePath) {
    res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.headers.set('Pragma', 'no-cache');
  }

  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('X-Frame-Options', 'DENY');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');

  return res;
}

export const config = {
  matcher: ['/api/:path*', '/admin/:path*', '/tai-khoan/:path*', '/dang-nhap', '/dang-ky'],
};
