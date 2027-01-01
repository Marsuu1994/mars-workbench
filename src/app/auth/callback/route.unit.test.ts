// Spec: design/specs/auth.md
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {NextRequest} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {GET} from './route';

vi.mock('@/lib/supabase/server', () => ({createClient: vi.fn()}));

/** Makes Supabase answer the code exchange with this error, or none. */
const mockExchange = (error: Error | null) => {
  vi.mocked(createClient).mockResolvedValue({
    auth: {exchangeCodeForSession: vi.fn(async () => ({error}))},
  } as unknown as Awaited<ReturnType<typeof createClient>>);
};

/** Google's way back, from a sign-in that started on the Dump page. */
const returnFromGoogle = (query: string) =>
  GET(
    new NextRequest(`http://localhost:3000/auth/callback?${query}`, {
      headers: {cookie: 'mw-auth-next=%2Fkanban%2Fdump'},
    }),
  );

const FAILED_URL =
  'http://localhost:3000/auth/login?signInFailed=1&next=%2Fkanban%2Fdump';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /auth/callback', () => {
  it('auth:R2 auth:R2-1 goes to the page the sign-in started from, and logs nothing', async () => {
    mockExchange(null);

    const response = await returnFromGoogle('code=abc');

    expect(response.headers.get('location')).toBe(
      'http://localhost:3000/kanban/dump',
    );
    expect(console.error).not.toHaveBeenCalled();
  });

  it('auth:ST-2 logs why the exchange failed, and has the login page say so', async () => {
    const error = new Error('HTTP 520');
    mockExchange(error);

    const response = await returnFromGoogle('code=abc');

    expect(response.headers.get('location')).toBe(FAILED_URL);
    expect(console.error).toHaveBeenCalledWith(expect.any(String), error);
  });

  it("auth:ST-2 logs Supabase's reason when it sends no code, and has the login page say so", async () => {
    const response = await returnFromGoogle(
      'error=server_error&error_code=unexpected_failure&error_description=Oops',
    );

    expect(response.headers.get('location')).toBe(FAILED_URL);
    expect(console.error).toHaveBeenCalledWith(expect.any(String), {
      error: 'server_error',
      errorCode: 'unexpected_failure',
      description: 'Oops',
    });
  });
});
