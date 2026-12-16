import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';
import { ADMIN_STATUSES } from '@/lib/auth/constants';
import { isIitpEmail } from '@/lib/auth/permissions';

// Global in-memory cache to track POST requests by client IP
const ipRequests = new Map();
const RATE_LIMIT_LIMIT = 5; // Max 5 POST requests
const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute (60,000 ms)

function isSafeAdminNextPath(pathname) {
  return (
    typeof pathname === 'string' &&
    pathname.startsWith('/admin') &&
    !pathname.startsWith('//') &&
    pathname !== '/admin/login'
  );
}

function redirectWithCookies(url, supabaseResponse) {
  const redirectResponse = NextResponse.redirect(url);
  supabaseResponse.cookies.getAll().forEach((cookie) => {
    redirectResponse.cookies.set(cookie);
  });
  return redirectResponse;
}

function isMissingAdminStatusColumn(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return code === '42703' || code === 'PGRST204' || msg.includes('admin_status');
}

export async function updateSession(request) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder_anon_key',
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Do not write code between createServerClient and supabase.auth.getUser().
  // A simple mistake can write a session token back to the client that is not yours.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');
  const isAdminLoginRoute = pathname === '/admin/login';
  const isAdminPendingRoute = pathname === '/admin/pending';
  const isAdminResetRoute = pathname === '/admin/reset-password';
  const isAuthCallbackRoute = pathname === '/auth/callback';

  // Exempt authenticated /admin Server Actions (excluding /admin/login) from the
  // 5-POSTs/minute public form rate limiter so normal admin workflows are never throttled.
  const isAuthenticatedAdminAction =
    request.method === 'POST' &&
    isAdminRoute &&
    !isAdminLoginRoute &&
    Boolean(user) &&
    isIitpEmail(user.email);

  // --- IN-MEMORY RATE LIMITING FOR PUBLIC POST REQUESTS (FORM SUBMISSIONS) ---
  if (request.method === 'POST' && !isAuthenticatedAdminAction) {
    const ip =
      request.ip ||
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      '127.0.0.1';
    const now = Date.now();
    const windowStart = now - RATE_LIMIT_WINDOW;

    if (!ipRequests.has(ip)) {
      ipRequests.set(ip, []);
    }

    let timestamps = ipRequests.get(ip);
    timestamps = timestamps.filter((t) => t > windowStart);

    if (timestamps.length >= RATE_LIMIT_LIMIT) {
      return new NextResponse(
        JSON.stringify({
          error: 'Too many requests. Please slow down and try again later.',
        }),
        {
          status: 429,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }

    timestamps.push(now);
    ipRequests.set(ip, timestamps);

    // Memory Pruning: Clean up expired keys when map size is large to prevent memory leaks
    if (ipRequests.size > 1000) {
      for (const [key, tList] of ipRequests.entries()) {
        const validTList = tList.filter((t) => t > now - RATE_LIMIT_WINDOW);
        if (validTList.length === 0) {
          ipRequests.delete(key);
        } else {
          ipRequests.set(key, validTList);
        }
      }
    }
  }

  // --- ADMIN ROUTE PROTECTION (/admin/* excluding /admin/login and /auth/callback) ---
  if (isAdminRoute && !isAdminLoginRoute && !isAuthCallbackRoute) {
    if (!user) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/admin/login';
      loginUrl.search = '';
      if (isSafeAdminNextPath(pathname)) {
        loginUrl.searchParams.set('next', pathname);
      }
      return redirectWithCookies(loginUrl, supabaseResponse);
    }

    if (!isIitpEmail(user.email)) {
      const rejectUrl = request.nextUrl.clone();
      rejectUrl.pathname = '/admin/login';
      rejectUrl.search = '';
      rejectUrl.searchParams.set('error', 'iitp_only');
      return redirectWithCookies(rejectUrl, supabaseResponse);
    }

    // Verify admin_status from public.profiles when checking /admin/* routes.
    // Ignore Server Action POSTs here so actions return structured errors instead of HTML redirects.
    if (request.method === 'GET' || request.method === 'HEAD') {
      let adminStatus = ADMIN_STATUSES.PENDING;

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('admin_status')
        .eq('id', user.id)
        .maybeSingle();

      if (!profileError && profile?.admin_status) {
        adminStatus = profile.admin_status;
      } else if (profileError && !isMissingAdminStatusColumn(profileError)) {
        adminStatus = ADMIN_STATUSES.PENDING;
      }

      if (
        adminStatus !== ADMIN_STATUSES.APPROVED &&
        !isAdminPendingRoute &&
        !isAdminResetRoute
      ) {
        const pendingUrl = request.nextUrl.clone();
        pendingUrl.pathname = '/admin/pending';
        pendingUrl.search = '';
        return redirectWithCookies(pendingUrl, supabaseResponse);
      }

      if (adminStatus === ADMIN_STATUSES.APPROVED && isAdminPendingRoute) {
        const adminUrl = request.nextUrl.clone();
        adminUrl.pathname = '/admin';
        adminUrl.search = '';
        return redirectWithCookies(adminUrl, supabaseResponse);
      }
    }
  }

  return supabaseResponse;
}
