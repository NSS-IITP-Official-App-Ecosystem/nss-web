import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { resolveOAuthCallback } from '@/lib/auth/oauth';

function getRequestOrigin(request) {
  const url = new URL(request.url);
  const forwardedHost = request.headers.get('x-forwarded-host');
  const forwardedProto = request.headers.get('x-forwarded-proto') || 'https';
  if (forwardedHost && process.env.NODE_ENV !== 'development') {
    return `${forwardedProto}://${forwardedHost}`;
  }
  return url.origin;
}

export async function GET(request) {
  const requestUrl = new URL(request.url);
  const origin = getRequestOrigin(request);
  const supabase = await createClient();

  const result = await resolveOAuthCallback({
    supabase,
    code: requestUrl.searchParams.get('code'),
    oauthError: requestUrl.searchParams.get('error'),
    nextParam: requestUrl.searchParams.get('next'),
  });

  return NextResponse.redirect(`${origin}${result.redirectPath}`);
}
