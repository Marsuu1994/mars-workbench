/**
 * Signing in, connecting a client and Settings, at either width
 * (design/specs/auth.md). Google and Claude are other sites, which a test never
 * reaches: these stand in for both. Supabase Auth, between them and the app, is
 * the real one.
 */
import {createHash, randomBytes, randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import type {Page} from '@playwright/test';
import {prisma} from '@/lib/prisma';
import {createOAuthClient} from '../../scripts/localAuth';
import {expect, openPage} from '../fixtures';

const AUTH_URL = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1`;

/**
 * Has Google sign this user in when the page goes there. Supabase sends the
 * browser to Google and, on the way back, gives the app a one-time code for
 * the user: this writes the code as Supabase stores it, and goes straight to
 * the app with it. The app trades the code for a session as it always does.
 */
export const signInThroughGoogleAs = (page: Page, userId: string) =>
  page.route(`${AUTH_URL}/authorize?**`, async route => {
    const {searchParams} = new URL(route.request().url());
    expect(searchParams.get('provider')).toBe('google');
    const code = randomUUID();
    await prisma.$executeRaw`
      INSERT INTO auth.flow_state
        (id, user_id, auth_code, code_challenge_method, code_challenge,
         provider_type, authentication_method, created_at, updated_at,
         auth_code_issued_at, provider_access_token, provider_refresh_token)
      VALUES
        (${randomUUID()}::uuid, ${userId}::uuid, ${code}, 's256',
         ${searchParams.get('code_challenge')}, 'google', 'oauth',
         now(), now(), now(), '', '')`;
    const callbackUrl = new URL(searchParams.get('redirect_to')!);
    callbackUrl.searchParams.set('code', code);
    await route.fulfill({
      status: 302,
      headers: {location: callbackUrl.href},
    });
  });

/** A site on this machine where the browser comes back to Claude. */
const openClaudeSite = async (page: Page) => {
  const server = createServer((_request, response) => {
    response.setHeader('content-type', 'text/html');
    response.end('<h1>Back at Claude</h1>');
  });
  await new Promise<void>(resolve => server.listen(0, resolve));
  page.context().once('close', () => server.close());
  return `localhost:${(server.address() as AddressInfo).port}`;
};

/** Claude as a client nobody has allowed yet. */
export const registerClaude = async (page: Page) => {
  const host = await openClaudeSite(page);
  const callbackUrl = `http://${host}/callback`;
  const clientId = await createOAuthClient('Claude', callbackUrl);
  const verifier = randomBytes(32).toString('base64url');
  const authorizeUrl = `${AUTH_URL}/oauth/authorize?${new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: callbackUrl,
    scope: 'openid email',
    state: 'claude-state',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
  })}`;

  /** The answer Claude reads off the address the browser came back with. */
  const readAnswer = async () => {
    await page.waitForURL(url => url.host === host);
    return new URL(page.url()).searchParams;
  };

  /** Claude trades the code it was given for its token. */
  const getToken = async (code: string) => {
    const response = await page.request.post(`${AUTH_URL}/oauth/token`, {
      form: {
        grant_type: 'authorization_code',
        client_id: clientId,
        redirect_uri: callbackUrl,
        code,
        code_verifier: verifier,
      },
    });
    expect(response.status()).toBe(200);
    const {access_token: token} = await response.json();
    return token as string;
  };

  return {host, authorizeUrl, readAnswer, getToken};
};

/** The MCP endpoint's status for a call with this token, or with none. */
export const callMcp = async (page: Page, token: string) => {
  const response = await page.request.post('/api/mcp', {
    headers: {
      accept: 'application/json, text/event-stream',
      authorization: `Bearer ${token}`,
    },
    data: {jsonrpc: '2.0', id: 1, method: 'tools/list', params: {}},
  });
  return response.status();
};

/** Settings, once open: the dialog itself. */
export const findSettings = (page: Page) =>
  page.getByRole('dialog').filter({hasText: 'Theme'});

/** Opens the board, then Settings: the user's row on desktop, the tab bar's
    Settings on mobile. */
export const openSettings = async (
  page: Page,
  isMobile: boolean,
  email: string,
) => {
  await openPage(page, '/kanban');
  await page.getByRole('button', {name: isMobile ? 'Settings' : email}).click();
  await expect(findSettings(page)).toBeVisible();
};
