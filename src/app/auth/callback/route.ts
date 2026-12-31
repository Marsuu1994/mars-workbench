import {NextRequest, NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {
  AUTH_CALLBACK_PATH,
  AUTH_NEXT_COOKIE,
  buildSignInFailedPath,
  getSafeNextPath,
} from '@/utils/authRedirect';

/**
 * Trades the sign-in round trip's code for a session cookie; false on
 * failure. A failure is logged here, the only place that knows its reason.
 */
const isCodeExchangedForSession = async (searchParams: URLSearchParams) => {
  const code = searchParams.get('code');
  if (!code) {
    // Supabase sends its reason in place of a code
    console.error('Sign-in failed: the callback got no code', {
      error: searchParams.get('error'),
      errorCode: searchParams.get('error_code'),
      description: searchParams.get('error_description'),
    });
    return false;
  }
  const supabase = await createClient();
  const {error} = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    console.error('Sign-in failed: the code was not exchanged', error);
    return false;
  }
  return true;
};

export const GET = async (request: NextRequest) => {
  const {searchParams, origin} = request.nextUrl;
  // Set by the login page right before the Google round trip.
  const nextPath = getSafeNextPath(
    request.cookies.get(AUTH_NEXT_COOKIE)?.value,
  );

  const isSignedIn = await isCodeExchangedForSession(searchParams);
  const redirectPath = isSignedIn ? nextPath : buildSignInFailedPath(nextPath);

  const response = NextResponse.redirect(new URL(redirectPath, origin));
  response.cookies.delete({name: AUTH_NEXT_COOKIE, path: AUTH_CALLBACK_PATH});
  return response;
};
