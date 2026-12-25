import {NextResponse, type NextRequest} from 'next/server';
import {updateSession} from '@/lib/supabase/middleware';
import {DESIGN_CONSOLE_PATH} from '@/utils/authRedirect';

/** True for the Design Console and its scenario pages. */
const isDesignConsolePath = (pathname: string) =>
  pathname === DESIGN_CONSOLE_PATH ||
  pathname.startsWith(`${DESIGN_CONSOLE_PATH}/`);

export const proxy = async (request: NextRequest) => {
  // The Design Console is public: it renders fixtures only and never reads a
  // user's data, so anyone can open it without signing in, in every build.
  if (isDesignConsolePath(request.nextUrl.pathname)) {
    return NextResponse.next();
  }
  return await updateSession(request);
};

export const config = {
  matcher: [
    /*
     * Match all paths except:
     * - _next/static (static files)
     * - _next/image (image optimization)
     * - favicon.ico (browser favicon)
     * - api/mcp (MCP endpoint: clients carry no session cookie and must get
     *   the endpoint's own response, never a redirect to the login page)
     * - .well-known (OAuth discovery metadata, fetched without a session)
     * - sw.js, manifest.json and manifest-dump.json (PWA files: a service
     *   worker script may not arrive through a redirect, and browsers fetch
     *   a manifest without the session cookie, so a protected one would
     *   redirect to the login page and parse as HTML)
     * - Public assets: images and videos (svg, png, jpg, etc., and mp4 for
     *   the Design Console's demos, which load signed out)
     */
    '/((?!_next/static|_next/image|favicon.ico|api/mcp|\\.well-known|sw\\.js$|manifest(?:-dump)?\\.json$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp4)$).*)',
  ],
};
