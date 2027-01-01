// Spec: design/specs/auth.md
import {afterEach, describe, expect, it, vi} from 'vitest';
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import {ConsentDecision} from '@/utils/oauthConsent';
import {
  getConsentRequestAction,
  submitConsentDecisionAction,
} from './oauthActions';

vi.mock('@/lib/supabase/server', () => ({createClient: vi.fn()}));
vi.mock('next/cache', () => ({revalidatePath: vi.fn()}));
vi.mock('next/navigation', () => ({redirect: vi.fn()}));

const REQUEST_ID = 'request1';
const REFUSED = {data: null, error: new Error('authorization not found')};

/** Supabase's answer about a request the user hasn't decided yet. */
const WAITING_REQUEST = {
  authorization_id: REQUEST_ID,
  client: {name: 'Claude', logo_uri: 'https://claude.ai/logo.png'},
  redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
  scope: 'openid email',
  user: {id: 'user', email: 'liang@example.com'},
};

/** Makes Supabase answer every call about a request with this. */
const mockSupabaseAnswer = (answer: object) => {
  const oauth = {
    getAuthorizationDetails: vi.fn(async () => answer),
    approveAuthorization: vi.fn(async () => answer),
    denyAuthorization: vi.fn(async () => answer),
  };
  vi.mocked(createClient).mockResolvedValue({
    auth: {oauth},
  } as unknown as Awaited<ReturnType<typeof createClient>>);
  return oauth;
};

afterEach(() => {
  vi.clearAllMocks();
});

describe('getConsentRequestAction', () => {
  it('auth:ST-4 auth:CONS-4 sends the client, the site it goes back to, its scopes and the email of a request waiting for a decision', async () => {
    mockSupabaseAnswer({data: WAITING_REQUEST, error: null});

    expect(await getConsentRequestAction(REQUEST_ID)).toEqual({
      authorizationId: REQUEST_ID,
      clientName: 'Claude',
      clientLogoUrl: 'https://claude.ai/logo.png',
      returnHost: 'claude.ai',
      scopes: ['openid', 'email'],
      userEmail: 'liang@example.com',
    });
  });

  for (const logoUrl of [
    '',
    'http://claude.ai/logo.png',
    'javascript:alert(1)',
  ]) {
    it(`auth:CONS-2 sends no logo for "${logoUrl}", which isn't an https address`, async () => {
      mockSupabaseAnswer({
        data: {...WAITING_REQUEST, client: {name: 'X', logo_uri: logoUrl}},
        error: null,
      });
      expect(await getConsentRequestAction(REQUEST_ID)).toMatchObject({
        clientLogoUrl: null,
      });
    });
  }

  it('auth:ST-5 sends only the address to go back to when the user allowed the client before', async () => {
    const redirectUrl = 'https://claude.ai/api/mcp/auth_callback?code=abc';
    mockSupabaseAnswer({data: {redirect_url: redirectUrl}, error: null});
    expect(await getConsentRequestAction(REQUEST_ID)).toEqual({redirectUrl});
  });

  it('auth:ST-6 sends nothing for a request Supabase no longer takes', async () => {
    mockSupabaseAnswer(REFUSED);
    expect(await getConsentRequestAction(REQUEST_ID)).toBeNull();
  });
});

describe('submitConsentDecisionAction', () => {
  const REDIRECT_URL = 'https://claude.ai/api/mcp/auth_callback?state=abc';

  it('auth:A2 approves the request, then goes back to the client', async () => {
    const {approveAuthorization, denyAuthorization} = mockSupabaseAnswer({
      data: {redirect_url: REDIRECT_URL},
      error: null,
    });
    await submitConsentDecisionAction(REQUEST_ID, ConsentDecision.APPROVE);
    expect(approveAuthorization).toHaveBeenCalledExactlyOnceWith(REQUEST_ID);
    expect(denyAuthorization).not.toHaveBeenCalled();
    expect(redirect).toHaveBeenCalledExactlyOnceWith(REDIRECT_URL);
  });

  it('auth:A3 denies the request, then goes back to the client', async () => {
    const {approveAuthorization, denyAuthorization} = mockSupabaseAnswer({
      data: {redirect_url: REDIRECT_URL},
      error: null,
    });
    await submitConsentDecisionAction(REQUEST_ID, ConsentDecision.DENY);
    expect(denyAuthorization).toHaveBeenCalledExactlyOnceWith(REQUEST_ID);
    expect(approveAuthorization).not.toHaveBeenCalled();
    expect(redirect).toHaveBeenCalledExactlyOnceWith(REDIRECT_URL);
  });

  it('auth:R8 a request that has ended goes nowhere, and has the page read it again', async () => {
    mockSupabaseAnswer(REFUSED);
    await submitConsentDecisionAction(REQUEST_ID, ConsentDecision.APPROVE);
    expect(redirect).not.toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledExactlyOnceWith('/oauth/consent');
  });
});
